/**
 * 微信云函数：订单导出 → xlsx
 * - 仅 admin 权限（用 OPENID 反查 users.role）
 * - 生成 xlsx 上传云存储，返回 fileID（前端用 cloud.downloadTempFile 取）
 */
const cloud = require('wx-server-sdk')
const xlsx = require('node-xlsx')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()

  // 鉴权
  const meRes = await db.collection('users').where({ openid: OPENID }).limit(1).get()
  if (!meRes.data.length || meRes.data[0].role !== 'admin') {
    return { ok: false, code: 403, message: '需要 admin 权限' }
  }

  // 查所有订单
  const { data: orders } = await db.collection('orders').orderBy('created_at', 'desc').limit(5000).get()
  const { data: items } = await db.collection('order_items').limit(50000).get()
  const itemMap = {}
  for (const it of items) {
    if (!itemMap[it.order_id]) itemMap[it.order_id] = []
    itemMap[it.order_id].push(it)
  }

  // 生成 xlsx
  const sheet = [
    ['订单号', '下单时间', '用户', '金额(分)', '状态', '收货人', '收货手机', '收货地址', '商品明细'],
  ]
  for (const o of orders) {
    const detail = (itemMap[o._id] || []).map((it) => `${it.name} x${it.qty}`).join('; ')
    sheet.push([
      o.order_no,
      new Date(o.created_at).toISOString(),
      o.user_id,
      o.total_amount,
      o.status,
      o.address && o.address.name,
      o.address && o.address.phone,
      o.address && o.address.detail,
      detail,
    ])
  }
  const buffer = xlsx.build([{ name: 'orders', data: sheet }])

  // 上传云存储
  const fileName = `orders_${Date.now()}.xlsx`
  const fileRes = await cloud.uploadFile({
    cloudPath: `exports/${fileName}`,
    fileContent: buffer,
  })

  // 写 admin log
  await db.collection('admin_logs').add({
    data: {
      _id: 'l' + Date.now(),
      actor_id: meRes.data[0]._id,
      actor_name: meRes.data[0].nickname,
      action: '导出订单数据',
      target: event.range || 'all',
      created_at: Date.now(),
    },
  })

  return {
    ok: true,
    fileID: fileRes.fileID,
    filename: fileName,
    count: orders.length,
  }
}
