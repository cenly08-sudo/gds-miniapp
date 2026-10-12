/**
 * 微信云函数：服务端读取云数据库集合（免前端集合权限配置）
 * 入参：{ collection, where?, orderBy?:{field,dir}, limit? }
 * 允许的集合白名单：foods / yards / posts / bookings / orders
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const ALLOWED = ['foods', 'yards', 'posts', 'bookings', 'orders']

exports.main = async (event) => {
  const { collection, where, orderBy, limit = 50 } = event || {}
  if (!collection || !ALLOWED.includes(collection)) {
    return { ok: false, code: 400, message: '不允许的集合: ' + collection }
  }
  let q = db.collection(collection)
  if (where && Object.keys(where).length) q = q.where(where)
  if (orderBy && orderBy.field) q = q.orderBy(orderBy.field, orderBy.dir === 'asc' ? 'asc' : 'desc')
  const res = await q.limit(Math.min(limit, 100)).get()
  return { ok: true, list: res.data, total: res.data.length }
}
