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
  // 内容安全审核 + Web 后台
  'audit_tasks',         // mediaCheck 登记 traceId / auditCallback 回调写回
  'audit_target_state',  // 业务对象聚合审核状态
  'web_admins',          // Web 后台运营账号（webAdmin 网关读写）
  // 工分体系（一期·累积版）：只累积不兑换
  'points_accounts',     // 工分账户（_id=openid，balance/totalEarned）
  'points_ledgers',      // 工分流水（_id=幂等键，防重复发放）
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
