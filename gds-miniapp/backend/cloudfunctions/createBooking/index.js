/**
 * 微信云函数：院子预定（含房态二次校验）
 * 入参：{ yardId, period, startDate, months, guestName, guestPhone, remark }
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { yardId, period, startDate, months, guestName, guestPhone, remark } = event || {}

  // 校验院子可订
  const yardRes = await db.collection('yards').doc(yardId).get()
  if (!yardRes.data) return { ok: false, code: 404, message: '院子不存在' }
  if (yardRes.data.available === false) return { ok: false, code: 409, message: '该院子已订满' }
  if (yardRes.data.on_shelf === false) return { ok: false, code: 409, message: '该院子已下架' }

  // 计算金额
  const amount = period === 'week' ? yardRes.data.price_week
               : period === 'year' ? yardRes.data.price_year
               : yardRes.data.price_month

  // 写 booking
  const now = Date.now()
  const id = 'b' + now
  await db.collection('bookings').add({
    data: {
      _id: id,
      openid: OPENID,
      yard_id: yardId,
      yard_name: yardRes.data.name,
      cover: yardRes.data.cover,
      owner_id: yardRes.data.owner_id,
      period: period || 'month',
      start_date: startDate || '',
      months: months || 1,
      guest_name: guestName || '',
      guest_phone: guestPhone || '',
      remark: remark || '',
      amount: amount || 0,
      status: 'pending',   // 一期线下收款
      created_at: now,
    },
  })

  return { ok: true, id }
}
