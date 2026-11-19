/**
 * 本地运维：用 @cloudbase/node-sdk 直连云环境，确保业务集合存在（幂等）
 * 用法: node scripts/ensure-collections.cjs
 */
const fs = require('fs')
const path = require('path')

const envFile = fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf-8')
const env = {}
for (const line of envFile.split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
  if (m) env[m[1]] = m[2].trim()
}

const tcb = require('@cloudbase/node-sdk')
const app = tcb.init({
  env: env.WECHAT_CLOUD_ENV_ID,
  secretId: env.TENCENTCLOUD_SECRETID,
  secretKey: env.TENCENTCLOUD_SECRETKEY,
  region: 'ap-shanghai',
})
const db = app.database()

const COLLECTIONS = [
  'users', 'foods', 'orders', 'order_items', 'bookings', 'yards', 'yard_calendar',
  'posts', 'favorites', 'food_reviews', 'notifications', 'shop_applications',
  'wallet_ledger', 'admin_logs', 'diag',
  // 社区团购（团长制）
  'group_leaders',  // 团长档案：userId / 申请状态 / 佣金比例 / 累计
  'group_pickups',  // 自提点：归属团长 + 小区地址
  'groups',         // 团期：每周一次的开团活动
  'group_orders',   // 跟单记录：谁在那个团买了什么
  // 内容域 UGC（配合云函数 contentWrite）
  'post_comments',  // 帖子评论
  'yard_comments',  // 院子评论
  'posts_likes',    // 帖子点赞关系（防重复刷计数）
  'yards_likes',    // 院子点赞关系
  'reports',        // 举报记录
  'user_blocks',    // 用户屏蔽名单
  // 内容安全审核（mediaCheck 登记 + auditCallback 回调 + auditAdmin 复核）
  'audit_tasks',         // 单条媒体任务，_id = traceId
  'audit_target_state',  // 业务对象聚合审核状态，_id = `${type}:${id}`
  // Web 运营管理后台（webAdmin 网关）
  'web_admins',          // 运营账号，scrypt 密码哈希 + 绑定的 admin openid
]

;(async () => {
  const created = []
  const existed = []
  const failed = []
  for (const name of COLLECTIONS) {
    try {
      await db.createCollection(name)
      created.push(name)
    } catch (e) {
      const msg = String((e && e.message) || e)
      if (/already exist|exist|已存在/i.test(msg)) existed.push(name)
      else failed.push(`${name}: ${msg.slice(0, 100)}`)
    }
  }
  console.log('新建:', created.join(', ') || '-')
  console.log('已存在:', existed.length, '个')
  if (failed.length) console.log('失败:', failed.join(' | '))
  else console.log('✅ 全部集合就位，共', COLLECTIONS.length, '个')
})().catch(e => { console.error('ERR', e.message); process.exit(1) })
