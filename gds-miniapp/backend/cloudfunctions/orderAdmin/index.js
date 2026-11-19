/**
 * 微信云函数：订单后台操作（admin / owner）
 * 入参：{ action: 'ship' | 'confirmReceive' | 'close', orderId, expressCompany?, expressNo? }
 * 状态机：unpaid → paid(待发货) → shipped(已发货) → done(已完成)；unpaid → closed
 *
 * 权限（服务端强制，前端门禁只是体验层，不可作为安全边界）：
 *   ship            仅 admin（运营后台发货）
 *   confirmReceive  订单买家本人 或 admin
 *   close           订单买家本人 或 admin
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event) => {
  // __openid 仅由 webAdmin 网关内部调用时注入（可信）；小程序端有真实 OPENID 时会被覆盖。
  const wxCtx = cloud.getWXContext()
  const OPENID = wxCtx.OPENID || (event && event.__openid) || ''
  const { action, orderId, expressCompany, expressNo } = event || {}
  if (!action || !orderId) return { ok: false, code: 400, message: '缺少参数' }
  if (!OPENID) return { ok: false, code: 401, message: '无法识别用户身份' }

  // 当前用户：用服务端 OPENID 反查，前端传什么都不作数
  const meRes = await db.collection('users').where({ openid: OPENID }).limit(1).get()
  const me = (meRes.data || [])[0]
  if (!me) return { ok: false, code: 403, message: '用户不存在' }
  const isAdmin = me.role === 'admin'

  const orderRes = await db.collection('orders').doc(orderId).get()
  const order = orderRes.data
  if (!order) return { ok: false, code: 404, message: '订单不存在' }

  // 归属校验：orders.openid 由 orderCreate 写入，即下单人
  const isBuyer = !!order.openid && order.openid === OPENID
  if (action === 'ship' && !isAdmin) {
    return { ok: false, code: 403, message: '需要 admin 权限' }
  }
  if ((action === 'confirmReceive' || action === 'close') && !isAdmin && !isBuyer) {
    return { ok: false, code: 403, message: '无权操作他人订单' }
  }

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
