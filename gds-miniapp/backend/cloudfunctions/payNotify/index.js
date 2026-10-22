/**
 * 微信云函数：支付结果通知（云接入 / HTTP 触发）
 * 微信支付 v3 回调 → 验签 + AES-GCM 解密 → 标记订单已支付。
 *
 * 两级确认机制（2026-10-23 加固）：
 *  ① 首选：完整验签（需要「微信支付公钥」或平台证书）
 *  ② 兜底：验签失败时，解密 resource + 调用微信「查单接口」双重确认后落账
 *
 * 为什么需要兜底：
 *   新商户无平台证书，若未配置 WXPAY_PUB_KEY，验签必然失败 → 回调返回 500 →
 *   微信持续重推，且订单永远停留在 unpaid，造成「钱扣了、订单未支付」。
 *   兜底链路不依赖验签：resource 由 APIv3 密钥做 AES-256-GCM 加密，
 *   伪造方没有 APIv3 密钥则 authTag 校验必然失败；再叠加官方查单接口二次确认，
 *   可保证「只有真实支付成功的订单才会被置为 paid」。
 *
 * 部署要求（生产）：
 *  - 在 CloudBase 把本函数配置为云接入（事件函数，Type=1），拿到公网地址
 *  - 在「微信支付商户平台 → 产品中心 → 开发配置」填该地址为支付通知地址
 *  - 配置云函数环境变量：WXPAY_MCH_ID / WXPAY_APP_ID / WXPAY_SERIAL_NO /
 *    WXPAY_PRIVATE_KEY / WXPAY_API_V3_KEY / WXPAY_NOTIFY_URL
 *  - 推荐补充：WXPAY_PUB_KEY / WXPAY_PUB_KEY_ID（走 ① 号链路）
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const wxpay = require('./_shared/wxpay')

function pickHeaders(event) {
  // 优先 event.headers，其次平铺在 event 顶层
  if (event.headers && typeof event.headers === 'object') return event.headers
  const h = {}
  for (const k of ['wechatpay-signature', 'wechatpay-timestamp', 'wechatpay-nonce', 'wechatpay-serial']) {
    if (event[k] != null) h[k] = event[k]
  }
  return h
}

function pickBody(event) {
  if (typeof event.body === 'string') return event.body
  if (typeof event === 'string') return event
  if (event.body && typeof event.body === 'object') return JSON.stringify(event.body)
  return JSON.stringify(event)
}

/** 写诊断日志，失败不影响主流程 */
async function logDiag(kind, payload) {
  try {
    await db.collection('diag').add({
      data: { kind, at: Date.now(), ...payload },
    })
  } catch (e) {
    console.error('[payNotify] diag 写入失败', e.message)
  }
}

/**
 * 幂等置为已支付，带金额校验（防篡改）
 * @param {string} orderNo 商户订单号
 * @param {string} transactionId 微信支付订单号
 * @param {number} amountFen 官方返回的金额（分），传 0 表示跳过校验
 * @param {string} source 落账来源：verify | query-fallback
 */
async function markPaid({ orderNo, transactionId, amountFen, source }) {
  const res = await db.collection('orders').where({ orderNo }).limit(1).get()
  const order = res && res.data && res.data[0]
  if (!order) return { ok: false, reason: 'order not found' }
  if (order.status === 'paid') return { ok: true, note: 'already paid' }
  if (order.status !== 'unpaid') return { ok: true, note: 'status=' + order.status + ' 跳过' }

  // 金额一致性校验（单位：分）
  const expect = Math.round(Number(order.totalAmount) || 0)
  const got = Math.round(Number(amountFen) || 0)
  if (got > 0 && expect > 0 && got !== expect) {
    await logDiag('amount_mismatch', { orderNo, expect, got, source })
    return { ok: false, reason: '金额不符' }
  }

  await db
    .collection('orders')
    .doc(order._id)
    .update({
      data: {
        status: 'paid',
        paidAt: Date.now(),
        transactionId: transactionId || '',
        paySource: source,
      },
    })
  return { ok: true, note: 'marked paid' }
}

exports.main = async (event) => {
  // 云接入（事件函数）返回 { statusCode, body } 会被包装为 HTTP 响应
  const ok200 = (obj) => ({ statusCode: 200, body: JSON.stringify(obj) })
  const fail500 = (obj) => ({ statusCode: 500, body: JSON.stringify(obj) })

  const cfg = wxpay.getConfig()
  if (!cfg) {
    // 未配置商户号：理论上不会收到真实回调；返回成功避免微信重试风暴
    return ok200({ code: 'SUCCESS', message: '未配置支付，忽略' })
  }

  const headers = pickHeaders(event)
  const rawBody = pickBody(event)

  // ===== ① 首选链路：完整验签 + 解密 =====
  const v = await wxpay.verifyAndDecryptNotify(headers, rawBody, cfg)
  if (v.ok) {
    if (v.tradeState !== 'SUCCESS') {
      return ok200({ code: 'SUCCESS', message: '非支付成功状态：' + v.tradeState })
    }
    try {
      const r = await markPaid({
        orderNo: v.outTradeNo,
        transactionId: v.transactionId,
        amountFen: 0,
        source: 'verify',
      })
      if (!r.ok) {
        await logDiag('verify_mark_fail', { orderNo: v.outTradeNo, reason: r.reason })
        return fail500({ code: 'FAIL', message: r.reason })
      }
      return ok200({ code: 'SUCCESS', message: '成功(验签)' })
    } catch (e) {
      console.error('[payNotify] 数据库异常', e.message)
      await logDiag('verify_db_error', { orderNo: v.outTradeNo, error: e.message })
      return fail500({ code: 'FAIL', message: 'db error' })
    }
  }

  // ===== ② 兜底链路：验签失败 → 解密 + 官方查单二次确认 =====
  console.warn('[payNotify] 验签失败，进入兜底查单：', v.reason)
  const d = wxpay.decryptNotifyResource(rawBody, cfg)
  if (!d.ok || !d.outTradeNo) {
    await logDiag('fallback_decrypt_fail', { verifyReason: v.reason, decryptReason: d.reason })
    return fail500({ code: 'FAIL', message: d.reason || v.reason })
  }

  try {
    const q = await wxpay.queryOrder({ outTradeNo: d.outTradeNo, cfg })
    if (q.trade_state !== 'SUCCESS') {
      await logDiag('fallback_notpaid', { orderNo: d.outTradeNo, tradeState: q.trade_state })
      return ok200({ code: 'SUCCESS', message: '查单未支付：' + q.trade_state })
    }
    const r = await markPaid({
      orderNo: d.outTradeNo,
      transactionId: q.transaction_id || d.transactionId,
      amountFen: q.amount && q.amount.total,
      source: 'query-fallback',
    })
    if (!r.ok) {
      await logDiag('fallback_mark_fail', { orderNo: d.outTradeNo, reason: r.reason })
      return fail500({ code: 'FAIL', message: r.reason })
    }
    await logDiag('fallback_ok', { orderNo: d.outTradeNo, note: r.note })
    return ok200({ code: 'SUCCESS', message: '成功(查单兜底)' })
  } catch (e) {
    console.error('[payNotify] 兜底查单异常', e.message)
    await logDiag('fallback_error', { orderNo: d.outTradeNo, error: e.message })
    return fail500({ code: 'FAIL', message: 'query error: ' + e.message })
  }
}
