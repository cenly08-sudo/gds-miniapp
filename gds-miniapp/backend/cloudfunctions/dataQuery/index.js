/**
 * 微信云函数：服务端读取云数据库集合（免前端集合权限配置）
 * 入参：{ collection, where?, orderBy?:{field,dir}, keyword?, limit? }
 *  - keyword：对 name 字段做不区分大小写的模糊匹配（配合搜索）
 * 允许的集合白名单：foods / yards / posts / bookings / orders /
 *                  favorites / food_reviews / notifications / yard_calendar
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const ALLOWED = ['foods', 'yards', 'posts', 'bookings', 'orders', 'favorites', 'food_reviews', 'notifications', 'yard_calendar']

const escapeReg = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

exports.main = async (event) => {
  // 兼容云接入 HTTP 调用：业务参数在 event.body（JSON 字符串）
  if (event && typeof event.body === 'string' && !event.collection) {
    try { event = JSON.parse(event.body) } catch (e) { /* 保持原 event */ }
  }
  const { collection, where, orderBy, keyword, limit = 50 } = event || {}
  if (!collection || !ALLOWED.includes(collection)) {
    return { ok: false, code: 400, message: '不允许的集合: ' + collection }
  }
  let cond = where && Object.keys(where).length ? { ...where } : {}
  if (keyword) {
    const re = new db.RegExp({ regexp: escapeReg(keyword), options: 'i' })
    cond = { ...cond, name: re }
  }
  let q = db.collection(collection)
  if (Object.keys(cond).length) q = q.where(cond)
  if (orderBy && orderBy.field) q = q.orderBy(orderBy.field, orderBy.dir === 'asc' ? 'asc' : 'desc')
  try {
    const res = await q.limit(Math.min(limit, 100)).get()
    return { ok: true, list: res.data, total: res.data.length }
  } catch (e) {
    return { ok: false, code: 500, message: e.message, list: [] }
  }
}
