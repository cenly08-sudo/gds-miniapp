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
