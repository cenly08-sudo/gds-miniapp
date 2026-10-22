/**
 * 微信云函数：支付结果通知（HTTP 触发）
 * 微信支付 v3 回调 → 验签 + AES-GCM 解密 → 标记订单已支付。
 *
 * 部署要求（生产）：
 *  - 在 CloudBase 控制台把本函数配置为「HTTP 触发」，拿到公网地址
 *  - 在「微信支付商户平台 → 产品中心 → 开发配置」填该地址为支付通知地址
 *  - 配置云函数环境变量：WXPAY_MCH_ID / WXPAY_APP_ID / WXPAY_SERIAL_NO /
 *    WXPAY_PRIVATE_KEY / WXPAY_API_V3_KEY / WXPAY_NOTIFY_URL
 *
 * CloudBase HTTP 触发 event 形态（兼容多种）：event.body(字符串) + event.headers。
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
  const v = await wxpay.verifyAndDecryptNotify(headers, rawBody, cfg)
  if (!v.ok) {
    console.error('[payNotify] 验签失败', v.reason)
    // 非 2xx 让微信支付按策略重试
    return fail500({ code: 'FAIL', message: v.reason || 'verify failed' })
  }
  if (v.tradeState !== 'SUCCESS') {
    return ok200({ code: 'SUCCESS', message: '非支付成功状态' })
  }

  // 找到订单并标记已支付（幂等：仅 unpaid → paid）
  try {
    const orderRes = await db.collection('orders').where({ orderNo: v.outTradeNo }).limit(1).get()
    const order = orderRes.data && orderRes.data[0]
    if (!order) {
      console.error('[payNotify] 订单未找到', v.outTradeNo)
      return fail500({ code: 'FAIL', message: 'order not found' })
    }
    if (order.status === 'unpaid') {
      await db
        .collection('orders')
        .doc(order._id)
        .update({ data: { status: 'paid', paidAt: Date.now(), transactionId: v.transactionId || '' } })
    }
    return ok200({ code: 'SUCCESS', message: '成功' })
  } catch (e) {
    console.error('[payNotify] 数据库异常', e.message)
    return fail500({ code: 'FAIL', message: 'db error' })
  }
}
