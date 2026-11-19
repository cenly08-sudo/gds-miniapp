/**
 * JWT 工具
 * - 签发：登录时用 openid + role 签发
 * - 验签：中间件从 Authorization: Bearer xxx 提取
 */
const jwt = require('jsonwebtoken')
const crypto = require('crypto')

/**
 * 密钥来源优先级：
 *   1. JWT_SECRET（生产必须配置，至少 16 字符）
 *   2. 生产环境未配置 → 直接启动失败，避免用默认密钥签发可被伪造的 token
 *   3. 开发环境未配置 → 随机密钥，重启后旧 token 失效，但不会把弱密钥带进包里
 */
function resolveSecret() {
  const configured = process.env.JWT_SECRET
  if (configured && configured.length >= 16) return configured
  if (process.env.NODE_ENV === 'production') {
    throw new Error('[jwt] 生产环境必须配置 JWT_SECRET（至少 16 字符）')
  }
  console.warn('[jwt] 未配置 JWT_SECRET，开发环境使用随机密钥（重启后需重新登录）')
  return crypto.randomBytes(32).toString('hex')
}

const SECRET = resolveSecret()
const EXPIRES_IN = process.env.JWT_EXPIRES_IN || '30d'

function sign(payload) {
  return jwt.sign(payload, SECRET, { expiresIn: EXPIRES_IN })
}

function verify(token) {
  try {
    return jwt.verify(token, SECRET)
  } catch (e) {
    return null
  }
}

module.exports = { sign, verify }
