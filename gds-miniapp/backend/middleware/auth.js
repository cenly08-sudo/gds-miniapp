/**
 * 鉴权中间件
 * - 解析 Authorization: Bearer xxx
 * - 写入 req.user = { id, role, openid }
 * - 注意：骨架期前端永远会带「mock token」，我们用 DEFAULT_OPENID 兜底
 *   真实环境改成：必须带 token，token 无效时返回 401
 */
const { verify } = require('../utils/jwt')
const db = require('../db')

function auth(req, res, next) {
  const authHeader = req.headers.authorization || ''
  const token = authHeader.replace(/^Bearer\s+/i, '').trim()

  let payload = token ? verify(token) : null

  // 骨架期：token 无效或缺失时，用 DEFAULT_OPENID 兜底
  if (!payload) {
    const openid = process.env.DEFAULT_OPENID || 'u1000'
    const user = db.prepare('SELECT * FROM users WHERE openid = ? OR id = ?').get(openid, openid)
    if (!user) return res.status(401).json({ code: 401, message: '用户不存在' })
    req.user = rowToUser(user)
    return next()
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.id)
  if (!user) return res.status(401).json({ code: 401, message: '用户不存在' })
  req.user = rowToUser(user)
  next()
}

function rowToUser(row) {
  return {
    id: row.id,
    openid: row.openid,
    role: row.role,
    username: row.username,
    nickname: row.nickname,
    avatar: row.avatar,
    bio: row.bio,
    gender: row.gender,
    city: row.city,
    level: row.level,
    levelName: row.level_name,
    stats: safeJSON(row.stats, {}),
    memberExpireAt: row.member_expire_at,
    createdAt: row.created_at,
    spaceBg: row.space_bg,
    shopStatus: row.shop_status,
    shopInfo: safeJSON(row.shop_info, {}),
    inviteCode: row.invite_code,
    inviterId: row.inviter_id,
    wallet: {
      pending: row.wallet_pending,
      total: row.wallet_total,
      withdrawn: row.wallet_withdrawn,
    },
  }
}

function safeJSON(s, fallback) {
  try { return JSON.parse(s) } catch (e) { return fallback }
}

module.exports = { auth, rowToUser }
