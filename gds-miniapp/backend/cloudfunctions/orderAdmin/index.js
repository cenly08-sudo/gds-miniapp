/**
 * 微信云函数：订单后台操作（admin / owner）
 * 入参：{ action: 'ship' | 'confirmReceive' | 'close', orderId, expressCompany?, expressNo? }
 * 状态机：unpaid → paid(待发货) → shipped(已发货) → done(已完成)；unpaid → closed
 * 注意：角色校验由前端门禁负责；此处做状态合法性校验，避免非法跃迁。
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const { action, orderId, expressCompany, expressNo } = event || {}
  if (!action || !orderId) return { ok: false, code: 400, message: '缺少参数' }

  const orderRes = await db.collection('orders').doc(orderId).get()
  const order = orderRes.data
  if (!order) return { ok: false, code: 404, message: '订单不存在' }

  const now = Date.now()
  if (action === 'ship') {
    if (order.status !== 'paid') return { ok: false, code: 409, message: '仅待发货订单可发货' }
    await db.collection('orders').doc(orderId).update({
      data: { status: 'shipped', shippedAt: now, expressCompany: expressCompany || '', expressNo: expressNo || '' },
    })
    return { ok: true }
  }
  if (action === 'confirmReceive') {
    if (order.status !== 'shipped') return { ok: false, code: 409, message: '仅已发货订单可确认收货' }
    await db.collection('orders').doc(orderId).update({ data: { status: 'done', doneAt: now } })
    return { ok: true }
  }
  if (action === 'close') {
    if (order.status !== 'unpaid') return { ok: false, code: 409, message: '仅未支付订单可关闭' }
    await db.collection('orders').doc(orderId).update({ data: { status: 'closed', closedAt: now } })
    return { ok: true }
  }
  return { ok: false, code: 400, message: '未知 action: ' + action }
}
