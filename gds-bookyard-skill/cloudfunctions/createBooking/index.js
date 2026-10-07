// cloudfunctions/createBooking/index.js
// 写操作走云函数：OPENID 由云开发自动注入，无需 wx.login / code2session / 自建 token

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command

const COLLECTION_BOOKINGS = 'bookings'
const COLLECTION_YARDS = 'yards'
const PERIODS = ['week', 'month', 'year']

function priceOf(yard, periodType) {
  if (periodType === 'week') return yard.pricePerWeek || 0
  if (periodType === 'year') return yard.pricePerYear || 0
  return yard.pricePerMonth || 0
}

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()

  const { yardId, periodType, startDate, endDate, contactName, contactPhone } = event || {}

  // ---- 入参校验 ----
  if (!yardId) throw new Error('缺少 yardId')
  if (PERIODS.indexOf(periodType) < 0) throw new Error('非法的预订周期')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate || '') || !/^\d{4}-\d{2}-\d{2}$/.test(endDate || '')) {
    throw new Error('入住日期格式不正确')
  }
  if (endDate <= startDate) throw new Error('结束日期必须晚于开始日期')
  if (!contactName) throw new Error('缺少联系人姓名')
  if (!/^\d{11}$/.test(String(contactPhone || ''))) throw new Error('手机号格式不正确')

  // ---- 取院子 ----
  const yardRes = await db.collection(COLLECTION_YARDS).where({ yardId }).limit(1).get()
  const yard = (yardRes.data || [])[0]
  if (!yard) throw new Error('院子不存在或已下架')

  // ---- 服务端房态二次校验（防并发超订）----
  const bookedRes = await db.collection(COLLECTION_BOOKINGS)
    .where({ yardId, status: _.in(['pending', 'confirmed']) })
    .limit(100)
    .get()

  const conflicts = (bookedRes.data || []).filter(b => {
    return !(endDate <= b.startDate || startDate >= b.endDate)
  })
  if (conflicts.length) {
    throw new Error('该时间段已被预订，请更换时间段')
  }

  // ---- 落库 ----
  const amount = priceOf(yard, periodType)
  const doc = {
    yardId,
    yardName: yard.name,
    openid: OPENID,
    periodType,
    startDate,
    endDate,
    contactName,
    contactPhone: String(contactPhone),
    amount,
    status: 'pending',        // 一期线下收款：提交后待管理员确认
    payMode: 'offline',
    createTime: db.serverDate()
  }

  const addRes = await db.collection(COLLECTION_BOOKINGS).add({ data: doc })

  return {
    bookingId: addRes._id,
    status: 'pending',
    yardName: yard.name,
    periodType,
    startDate,
    endDate,
    amount,
    payMode: 'offline'
  }
}
