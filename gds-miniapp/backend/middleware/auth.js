/**
 * 鉴权中间件
 * - 解析 Authorization: Bearer xxx
 * - 写入 req.user = { id, role, openid }
 *
 * 口径（已切生产）：**必须带有效 token**，token 缺失 / 非法 / 过期 / 用户不存在 → 401。
 * 前端进入 App 即 silentLogin（POST /users/login 拿 token），此后所有请求都带
 * `Authorization: Bearer <token>`，因此该口径不需要前端做任何改动。
 *
 * ⚠️ 本地调试若确实需要「无 token 也能访问」，显式设 AUTH_DEV_FALLBACK=1 打开兜底
 *    （会回落成 DEFAULT_OPENID 用户）。该开关默认关闭，生产环境严禁开启。
 */
const { verify } = require('../utils/jwt')
const db = require('../db')

/** 本地调试兜底开关（默认关闭；生产严禁开启） */
const DEV_FALLBACK = process.env.NODE_ENV !== 'production' && process.env.AUTH_DEV_FALLBACK === '1'
const FALLBACK_OPENID = process.env.DEFAULT_OPENID || 'u1000'

function unauthorized(res, message) {
  return res.status(401).json({ code: 401, message })
}

function auth(req, res, next) {
  const authHeader = req.headers.authorization || ''
  const token = authHeader.replace(/^Bearer\s+/i, '').trim()

  const payload = token ? verify(token) : null

  // token 缺失 / 非法 / 过期
  if (!payload || !payload.id) {
    if (DEV_FALLBACK) {
      const row = db.prepare('SELECT * FROM users WHERE openid = ? OR id = ?').get(FALLBACK_OPENID, FALLBACK_OPENID)
      if (row) {
        req.user = rowToUser(row)
        return next()
      }
    }
    return unauthorized(res, token ? '登录状态已失效，请重新进入' : '未登录')
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.id)
  if (!user) return unauthorized(res, '用户不存在或已注销')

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

/**
 * 角色守卫（工厂）
 * 用法：router.get('/xxx', auth, requireRole('admin'), handler)
 * 必须挂在 auth 之后 —— 依赖 auth 写入的 req.user
 */
function requireRole(...roles) {
  return function (req, res, next) {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ code: 403, message: `需要 ${roles.join(' / ')} 权限` })
    }
    next()
  }
}

/** admin 专用守卫（= requireRole('admin')），后台路由与人工复核接口共用 */
const adminOnly = requireRole('admin')

module.exports = { auth, rowToUser, requireRole, adminOnly }
