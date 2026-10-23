/**
 * 微信云函数：发起支付（健康食材订单）
 * 入参：{ orderId }
 * 行为：
 *  - 商户号未配置（getConfig 为 null）→ 演示模式：直接标记订单已支付，返回 { ok:true, demo:true }
 *  - 已配置 → 微信支付 JSAPI 下单，返回前端 wx.requestPayment 所需 prepay 参数
 * 返回：
 *  - 真支付：{ ok:true, prepay:{ timeStamp, nonceStr, package, signType, paySign } }
 *  - 演示：  { ok:true, demo:true }
 *
 * 归属校验：只允许支付「自己的」订单（orders.openid === 当前 OPENID），
 * 否则任何人都能把别人的订单标记成已支付。
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const wxpay = require('./_shared/wxpay')

/**
 * 支付总闸 —— 备案未完成时防止体验成员误触支付、触发平台风控
 *
 * 通过「云函数环境变量」控制，**改档不需要重新打包或重新提审**，立即生效：
 *   PAY_GATE_MODE = off        → 全部拒绝（备案期间用这档）
 *   PAY_GATE_MODE = whitelist  → 仅 PAY_GATE_ALLOW_OPENIDS 名单内可付（自测用）
 *   PAY_GATE_MODE = on         → 全放开（备案通过并发布正式版后切换）
 *
 *   PAY_GATE_ALLOW_OPENIDS     → 白名单 openid，英文逗号分隔
 *
 * 未设 PAY_GATE_MODE 时默认 on（保持向后兼容）。
 */
function payGate(openid) {
  const mode = String(process.env.PAY_GATE_MODE || 'on').trim().toLowerCase()

  if (mode === 'off') {
    return { pass: false, code: 503, message: '支付功能正在升级维护，暂不支持付款' }
  }

  if (mode === 'whitelist') {
    const allow = String(process.env.PAY_GATE_ALLOW_OPENIDS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    if (!allow.length) {
      return { pass: false, code: 503, message: '支付体验名额未开放' }
    }
    if (!allow.includes(openid)) {
      return { pass: false, code: 403, message: '当前账号未获得支付体验名额' }
    }
  }

  return { pass: true, mode }
}

/** 记录被拦截的支付尝试（便于事后知道谁在试，以及确认闸门确实在工作） */
async function logBlocked(openid, mode, orderNo, code) {
  try {
    await db.collection('diag').add({
      data: {
        kind: 'pay_gate_block',
        openid: String(openid || '').slice(0, 12),
        mode,
        orderNo: orderNo || '',
        code,
        at: Date.now(),
      },
    })
  } catch (e) {
    /* 诊断日志失败不影响主流程 */
  }
}

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const { orderId } = event || {}
  if (!orderId) return { ok: false, code: 400, message: '缺少 orderId' }

  const orderRes = await db.collection('orders').doc(orderId).get()
  const order = orderRes.data
  if (!order) return { ok: false, code: 404, message: '订单不存在' }
  // 归属校验：orders.openid 由 orderCreate 写入（服务端身份），前端无法伪造
  if (!order.openid || order.openid !== OPENID) {
    return { ok: false, code: 403, message: '无权支付他人订单' }
  }
  if (order.status !== 'unpaid') return { ok: false, code: 409, message: '订单状态不可支付：' + order.status }

  // ===== 支付总闸：拦在任何微信接口调用之前，连下单都不会发出 =====
  const mode = String(process.env.PAY_GATE_MODE || 'on').trim().toLowerCase()
  const gate = payGate(OPENID)
  if (!gate.pass) {
    await logBlocked(OPENID, mode, order.orderNo, gate.code)
    return { ok: false, code: gate.code, message: gate.message, gate: mode }
  }

  const cfg = wxpay.getConfig()
  if (!cfg) {
    // ===== 演示模式（无商户号）：直接标记已支付 =====
    await db
      .collection('orders')
      .doc(orderId)
      .update({ data: { status: 'paid', paidAt: Date.now() } })
    return { ok: true, demo: true }
  }

  // ===== 真支付：JSAPI 下单 =====
  const description = (order.items && order.items[0] && order.items[0].name) || '耕读社健康食材'
  const prepayId = await wxpay.jsapiUnifiedOrder({
    description: description.slice(0, 30),
    outTradeNo: order.orderNo,
    amount: order.totalAmount,
    openid: OPENID,
    cfg,
  })
  const prepay = wxpay.signJsapiPay(prepayId, cfg)
  return { ok: true, prepay }
}
