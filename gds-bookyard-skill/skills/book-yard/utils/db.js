// skills/book-yard/utils/db.js
// 数据访问层：统一出口，内部在「本地演示数据」与「云开发数据库」之间切换。
// 骨架期用 mock，方便在开发者工具里立刻跑通；接好云环境后把 USE_MOCK 改成 false。

const { initCloud } = require('./env')
const { YARDS, BOOKINGS } = require('./mock-yards')

// ⚠️ 云数据库准备好后改成 false
const USE_MOCK = true

const COLLECTION_YARDS = 'yards'
const COLLECTION_BOOKINGS = 'bookings'
const CF_CREATE_BOOKING = 'createBooking'

function db() {
  initCloud()
  return wx.cloud.database()
}

// 当前用户 openid：云端查询时通过 db() 的 where().eq('{openid}') 魔法占位符自动替换为调用者 openid
// （微信云开发客户端数据库的特殊占位符，服务端会替换为 OPENID）
function myOpenid() {
  return '{openid}'
}

/* ---------------- 院子 ---------------- */

async function fetchYards(filters) {
  const f = filters || {}
  if (USE_MOCK) {
    let list = YARDS.slice()
    // 云模式 where 里已加 status: 'available'，mock 模式同步过滤，保证行为一致
    if (f.status) list = list.filter(function (y) { return y.status === f.status || y.status === 'available' })
    else list = list.filter(function (y) { return y.status === 'available' })
    if (f.yardType) list = list.filter(function (y) { return y.yardType === f.yardType })
    if (f.region) list = list.filter(function (y) { return (y.region || '').indexOf(f.region) >= 0 })
    if (f.periodType) list = list.filter(function (y) { return (y.availablePeriods || []).indexOf(f.periodType) >= 0 })
    if (typeof f.budgetMax === 'number') {
      list = list.filter(function (y) { return priceOf(y, f.periodType || 'month') <= f.budgetMax })
    }
    if (f.keyword) {
      const k = String(f.keyword)
      list = list.filter(function (y) {
        return (y.name + y.region + y.address + y.description + (y.tags || []).join('')).indexOf(k) >= 0
      })
    }
    return list
  }

  const where = { status: 'available' }
  if (f.yardType) where.yardType = f.yardType
  if (f.yardType) where.yardType = f.yardType
  if (f.region) where.region = db().RegExp({ regexp: String(f.region), options: 'i' })
  if (f.periodType) where.availablePeriods = db().command.in([f.periodType])

  const res = await db().collection(COLLECTION_YARDS).where(where).limit(20).get()
  let list = res.data || []
  if (f.keyword) {
    const k = String(f.keyword)
    list = list.filter(function (y) {
      return (y.name + (y.tags || []).join('')).indexOf(k) >= 0
    })
  }
  if (typeof f.budgetMax === 'number') {
    list = list.filter(function (y) { return priceOf(y, f.periodType || 'month') <= f.budgetMax })
  }
  return list
}

async function fetchYardById(yardId) {
  if (USE_MOCK) {
    const found = YARDS.filter(function (y) { return y.yardId === yardId })[0]
    // 云模式会过滤 status: 'available'，mock 模式同步行为：下架/已删除的返回 null
    return (found && found.status === 'available') ? found : null
  }
  const res = await db().collection(COLLECTION_YARDS).where({ yardId: yardId, status: 'available' }).limit(1).get()
  return (res.data && res.data[0]) || null
}

/* ---------------- 房态 ---------------- */

// 返回与该区间重叠的已占用区间（不含已取消）
async function fetchConflicts(yardId, startDate, endDate) {
  let list
  if (USE_MOCK) {
    list = BOOKINGS.filter(function (b) { return b.yardId === yardId })
  } else {
    const res = await db().collection(COLLECTION_BOOKINGS)
      .where({ yardId: yardId, status: db().command.in(['pending', 'confirmed']) })
      .limit(100)
      .get()
    list = res.data || []
  }
  return list.filter(function (b) {
    if (b.status === 'cancelled') return false
    return !(endDate <= b.startDate || startDate >= b.endDate)
  }).map(function (b) {
    return { startDate: b.startDate, endDate: b.endDate }
  })
}

/* ---------------- 预订 ---------------- */

// 写操作走云函数：OPENID 由云开发自动注入，且可在服务端做房态二次校验与防重复
// mock 演示模式：把新建订单写回 mock-yards.js 的 BOOKINGS 种子，让 listMyBookings 能查到
// 当前演示用户 openid（mock 环境固定值，与 mock BOOKINGS 的 openid 保持一致）
const MOCK_OPENID = 'mock-openid-self'

async function createBooking(payload) {
  if (USE_MOCK) {
    const seq = Math.floor(Math.random() * 9000) + 1000
    const booking = {
      bookingId: 'BK_' + Date.now() + '_' + seq,
      yardId: payload.yardId,
      yardName: payload.yardName,
      openid: MOCK_OPENID,
      periodType: payload.periodType,
      startDate: payload.startDate,
      endDate: payload.endDate,
      contactName: payload.contactName,
      status: 'pending',
      amount: payload.amount,
      payMode: 'offline'
    }
    BOOKINGS.unshift(booking)
    return booking
  }
  const res = await wx.cloud.callFunction({ name: CF_CREATE_BOOKING, data: payload })
  return res.result
}

async function fetchMyBookings(status) {
  if (USE_MOCK) {
    // mock 演示：用当前演示用户 openid 过滤，
    // 保证「我提交的订单我能查到」，且不会把其他演示用户的种子单混进来
    let list = BOOKINGS.filter(function (b) { return b.openid === MOCK_OPENID })
    if (status && status !== 'all') list = list.filter(function (b) { return b.status === status })
    return list
  }
  const where = { openid: myOpenid() } // {openid} 占位符由云端替换为调用者 openid
  if (status && status !== 'all') where.status = status
  const res = await db().collection(COLLECTION_BOOKINGS)
    .where(where)
    .orderBy('createTime', 'desc')
    .limit(50)
    .get()
  return res.data || []
}

/* ---------------- 工具 ---------------- */

function priceOf(yard, periodType) {
  if (periodType === 'week') return yard.pricePerWeek || 0
  if (periodType === 'year') return yard.pricePerYear || 0
  return yard.pricePerMonth || 0
}

module.exports = {
  USE_MOCK,
  fetchYards,
  fetchYardById,
  fetchConflicts,
  createBooking,
  fetchMyBookings,
  priceOf
}
