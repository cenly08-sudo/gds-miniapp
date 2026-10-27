/**
 * 一次性运维：确保云数据库集合存在（幂等，已存在则忽略）
 * 用法：云函数调用（也可绑云接入临时路径）
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const COLLECTIONS = [
  'users',
  'foods',
  'orders',
  'order_items',
  'bookings',
  'yards',
  'yard_calendar',
  'posts',
  'post_comments',
  'posts_likes',
  'favorites',
  'food_reviews',
  'notifications',
  'yard_comments',
  'yards_likes',
  'reports',
  'user_blocks',
  'shop_applications',
  'wallet_ledger',
  'admin_logs',
  'diag',
]

exports.main = async () => {
  const created = []
  const existed = []
  const failed = []
  for (const name of COLLECTIONS) {
    try {
      await db.createCollection(name)
      created.push(name)
    } catch (e) {
      const msg = String((e && e.message) || e)
      if (/already exist|exist/i.test(msg)) existed.push(name)
      else failed.push(`${name}: ${msg.slice(0, 120)}`)
    }
  }
  return { ok: true, total: COLLECTIONS.length, created, existed, failed }
}
