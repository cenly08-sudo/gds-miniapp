/**
 * 用户 + 登录 + 资料编辑
 * 对应 mock：
 *  - POST /users/login
 *  - GET  /users/me
 *  - PUT  /users/me
 */
const express = require('express')
const router = express.Router()
const db = require('../db')
const { auth, rowToUser } = require('../middleware/auth')
const { hydratePost, safeJSON } = require('../utils/post')
const { sign } = require('../utils/jwt')
const { ok, fail } = require('../utils/response')

/* ---------- 微信登录（骨架期：客户端传 code 暂不验证，直接用 DEFAULT_OPENID 建会话） ---------- */
router.post('/users/login', (req, res) => {
  // 真实环境：
  //   1. 接 code，调 jscode2session 拿 openid/unionid
  //   2. users 表 upsert（首次登录自动建账号）
  //   3. 签发 JWT 返回
  //
  // ⚠️ 本接口是本地 Node + SQLite 的开发骨架：它不校验微信 code，固定用
  //    DEFAULT_OPENID 发 token。生产登录走微信云开发（wx.cloud 注入 OPENID），
  //    绝不能把这个骨架接口暴露到公网 —— 否则任何人都能拿到默认账号的身份。
  if (process.env.NODE_ENV === 'production') {
    return fail(res, 503, '生产环境请使用微信云开发登录，本地 Node 登录接口已禁用')
  }
  const openid = process.env.DEFAULT_OPENID || 'u1000'
  const row = db.prepare('SELECT * FROM users WHERE openid = ? OR id = ?').get(openid, openid)
  if (!row) return fail(res, 404, 'mock 用户不存在')
  const user = rowToUser(row)
  const token = sign({ id: user.id, openid: user.openid, role: user.role })
  return ok(res, { token, userInfo: user })
})

/* ---------- 当前用户资料 ---------- */
router.get('/users/me', auth, (req, res) => {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)
  ok(res, rowToUser(row))
})

/* ---------- 更新资料 ---------- */
router.put('/users/me', auth, (req, res) => {
  const allowed = ['nickname', 'avatar', 'bio', 'gender', 'city', 'space_bg']
  const updates = []
  const values = []
  for (const k of allowed) {
    if (req.body[k] !== undefined) {
      updates.push(`${k} = ?`)
      values.push(req.body[k])
    }
  }
  if (!updates.length) return ok(res, rowToUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)))
  updates.push('updated_at = ?')
  values.push(Date.now(), req.user.id)
  db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...values)
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)
  ok(res, rowToUser(row))
})

/* ---------- 我的帖子（「我的空间 · 我的帖子」） ----------
 * ⚠️ 必须注册在下面的 /users/:id/posts 之前，否则 me 会被当成普通 user id 匹配走。
 * 前端："getMyPosts() → GET /users/me/posts"
 */
router.get('/users/me/posts', auth, (req, res) => {
  const list = db
    .prepare("SELECT * FROM posts WHERE user_id = ? AND status IN ('approved', 'pending') ORDER BY created_at DESC")
    .all(req.user.id)
  ok(res, list.map(hydratePost))
})

/* ---------- 邀请信息（邀请码 + 已邀请人数 + 累计奖励） ---------- */
router.get('/users/me/invite', auth, (req, res) => {
  const invites = db.prepare(`
    SELECT u.id, u.nickname, u.avatar FROM users u WHERE u.inviter_id = ?
  `).all(req.user.id)
  const totalInviteReward = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) AS total FROM wallet_ledger
    WHERE user_id = ? AND type = 'reward'
  `).get(req.user.id).total
  const me = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)
  ok(res, {
    inviteCode: me.invite_code,
    invitedCount: invites.length,
    invitedUsers: invites,
    totalInviteReward,
    wallet: {
      pending: me.wallet_pending,
      total: me.wallet_total,
      withdrawn: me.wallet_withdrawn,
    },
  })
})

/* ---------- 绑定推荐人（一次性） ---------- */
router.post('/users/me/bind-inviter', auth, (req, res) => {
  const { inviteCode } = req.body || {}
  if (!inviteCode) return fail(res, 400, '缺少 inviteCode')
  const me = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)
  if (me.inviter_id) return fail(res, 409, '已绑定过推荐人')
  const inviter = db.prepare('SELECT * FROM users WHERE invite_code = ?').get(inviteCode)
  if (!inviter) return fail(res, 404, '邀请码无效')
  if (inviter.id === me.id) return fail(res, 400, '不能绑定自己')
  db.prepare('UPDATE users SET inviter_id = ? WHERE id = ?').run(inviter.id, me.id)
  db.prepare(`
    INSERT OR REPLACE INTO invites (id, inviter_id, invitee_id, invite_code, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run('inv_' + Date.now(), inviter.id, me.id, inviteCode, Date.now())
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)
  ok(res, rowToUser(row))
})

/* ---------- 提交店铺申请 ---------- */
router.post('/users/me/shop-apply', auth, (req, res) => {
  const me = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)
  if (me.shop_status === 'pending') return fail(res, 409, '你已有待审申请')
  if (me.shop_status === 'open') return fail(res, 409, '你已开通店铺')
  const id = 'sa' + Date.now()
  const { name, category, contact, intro, licenseUrl } = req.body || {}
  db.prepare(`
    INSERT INTO shop_applications (id, user_id, name, category, contact, intro, license_url, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
  `).run(id, me.id, name || me.nickname + '的店', category || '健康食材', contact || '', intro || '', licenseUrl || '', Date.now())
  db.prepare(`UPDATE users SET shop_status = 'pending', shop_info = ?, updated_at = ? WHERE id = ?`).run(
    JSON.stringify({ name, category, contact, intro, licenseUrl }),
    Date.now(),
    me.id,
  )
  // 记录操作日志
  pushLog(req.user, '提交店铺申请', name || me.nickname + '的店')
  const row = db.prepare('SELECT * FROM shop_applications WHERE id = ?').get(id)
  ok(res, row)
})

/* ---------- 提现申请 ---------- */
router.post('/users/me/wallet/withdraw', auth, (req, res) => {
  const { amount } = req.body || {}
  const amt = Number(amount) || 0
  const threshold = Number(process.env.WITHDRAW_THRESHOLD || 5000)
  if (amt < threshold) return fail(res, 400, `提现金额需满 ${threshold / 100} 元`)
  const me = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)
  if (amt > me.wallet_pending) return fail(res, 400, '可提现余额不足')
  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO wallet_ledger (id, user_id, type, amount, before_balance, after_balance, memo, created_at)
      VALUES (?, ?, 'withdraw', ?, ?, ?, ?, ?)
    `).run('wl' + Date.now(), me.id, -amt, me.wallet_pending, me.wallet_pending - amt, '提现申请 1-3 个工作日到账', Date.now())
    db.prepare(`
      UPDATE users SET wallet_pending = wallet_pending - ?, wallet_withdrawn = wallet_withdrawn + ?, updated_at = ? WHERE id = ?
    `).run(amt, amt, Date.now(), me.id)
  })
  tx()
  pushLog(req.user, '提现申请', `¥${(amt / 100).toFixed(2)}`)
  ok(res, { ok: true, message: '提现申请已提交，1-3 个工作日到账' })
})

/* ---------- 钱包流水 ---------- */
router.get('/wallet/ledger', auth, (req, res) => {
  const rows = db.prepare(`
    SELECT * FROM wallet_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 200
  `).all(req.user.id)
  ok(res, rows.map((r) => ({
    id: r.id,
    type: r.type,
    amount: r.amount,
    before: r.before_balance,
    after: r.after_balance,
    memo: r.memo,
    refOrderId: r.ref_order_id,
    createdAt: r.created_at,
  })))
})

/* ---------- 访客模式：查看任意用户的公开空间（分享链接打开用） ----------
 * 注册在文件末尾 —— 必须排在所有 /users/me/* 之后，否则会抢走 me 的匹配。
 */
router.get('/users/:id/posts', (req, res) => {
  const targetId = req.params.id
  // 访客若屏蔽了空间主人，则不再展示其任何内容（其余公开接口已按 viewer 过滤，这里兜底整页）
  const viewerId = (() => {
    const h = req.headers.authorization || ''
    const t = h.replace(/^Bearer\s+/i, '').trim()
    if (!t) return null
    try { const p = require('../utils/jwt').verify(t); return p && p.id ? p.id : null } catch (e) { return null }
  })()
  if (viewerId) {
    const blocked = db.prepare('SELECT 1 FROM block_lists WHERE blocker_id = ? AND blocked_id = ?').get(viewerId, targetId)
    if (blocked) return ok(res, [])
  }
  const list = db
    .prepare("SELECT * FROM posts WHERE user_id = ? AND status = 'approved' ORDER BY created_at DESC")
    .all(targetId)
  ok(res, list.map(hydratePost))
})

router.get('/users/:id', (req, res) => {
  const row = db
    .prepare('SELECT * FROM users WHERE id = ? OR openid = ?')
    .get(req.params.id, req.params.id)
  if (!row) return fail(res, 404, '用户不存在')
  // 公开档案：只暴露展示所需字段，不吐 openid / 钱包 / 店铺资料
  ok(res, {
    id: row.id,
    role: row.role,
    nickname: row.nickname,
    avatar: row.avatar,
    bio: row.bio,
    level: row.level,
    levelName: row.level_name,
    gender: row.gender,
    city: row.city,
    stats: safeJSON(row.stats, {}),
    spaceBg: row.space_bg,
  })
})

/* ---------- 内部工具：写操作日志 ---------- */
function pushLog(user, action, target) {
  db.prepare(`
    INSERT INTO admin_logs (id, actor_id, actor_name, action, target, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run('l' + Date.now() + Math.floor(Math.random() * 1000), user.id, user.nickname, action, target || '', Date.now())
}

module.exports = router
module.exports.pushLog = pushLog
