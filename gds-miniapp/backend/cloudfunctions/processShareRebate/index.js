/**
 * 微信云函数：处理分享奖励
 *
 * 入参：{ orderId }
 * - 读 orders 表取 share_rebate_amount 和 inviter_id
 * - 给 inviter 写 wallet_ledger + 更新 wallet_pending / wallet_total
 *
 * 部署：右键目录 → 上传并部署：云端安装依赖
 * 调用：wx.cloud.callFunction({ name: 'processShareRebate', data: { orderId: 'o123' } })
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { orderId } = event || {}
  if (!orderId) return { ok: false, message: '缺少 orderId' }

  const { data: orders } = await db.collection('orders').where({ _id: orderId }).limit(1).get()
  if (!orders.length) return { ok: false, message: '订单不存在' }
  const order = orders[0]
  if (order.status !== 'paid') return { ok: false, message: '订单未支付' }
  if (!order.inviter_id || !order.share_rebate_amount) return { ok: true, message: '无需结算' }

  const inviterId = order.inviter_id
  const amount = order.share_rebate_amount
  const now = Date.now()

  const inviterRes = await db.collection('users').doc(inviterId).get()
  const before = inviterRes.data.wallet_pending || 0
  const after = before + amount

  await db.collection('wallet_ledger').add({
    data: {
      _id: 'wl' + now,
      user_id: inviterId,
      type: 'reward',
      amount,
      before_balance: before,
      after_balance: after,
      memo: `订单 ${order.order_no} 分享奖励`,
      ref_order_id: orderId,
      created_at: now,
    },
  })

  await db.collection('users').doc(inviterId).update({
    data: {
      wallet_pending: after,
      wallet_total: (inviterRes.data.wallet_total || 0) + amount,
      updated_at: now,
    },
  })

  return { ok: true, amount, after }
}
