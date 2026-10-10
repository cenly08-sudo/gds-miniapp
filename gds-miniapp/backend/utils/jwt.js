/**
 * JWT 工具
 * - 签发：登录时用 openid + role 签发
 * - 验签：中间件从 Authorization: Bearer xxx 提取
 */
const jwt = require('jsonwebtoken')

const SECRET = process.env.JWT_SECRET || 'change-me'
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
