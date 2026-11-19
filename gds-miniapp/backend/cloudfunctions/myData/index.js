/**
 * 微信云函数：取「我的」数据（按 openid 隔离）
 * 入参：{ collection: 'orders' | 'bookings', status? }
 * 返回：{ ok, list, total }（按 _id 倒序，近似时间倒序）
 * 仅允许查询当前用户自身数据，避免越权。
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const ALLOW = ['orders', 'bookings']

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) return { ok: false, code: 401, message: '无法识别用户身份' }
  const { collection, status } = event || {}
  if (!ALLOW.includes(collection)) return { ok: false, code: 403, message: '不允许的集合' }

  const where = { openid: OPENID }
  if (status) where.status = status

  const res = await db
    .collection(collection)
    .where(where)
    .orderBy('_id', 'desc')
    .limit(100)
    .get()
  const list = res.data || []
  return { ok: true, list, total: list.length }
}
