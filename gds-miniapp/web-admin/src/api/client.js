/**
 * API 客户端：统一请求封装
 * ----------------------------------------------------------------------------
 * - Base URL 取自运行时配置 window.__WEBADMIN_CONFIG__.GATEWAY_URL
 * - token 优先从 localStorage 读取，兼容 sessionStorage；避免后台切页/刷新后会话丢失
 * - 仅「HTTP 401」才判定登录态失效并清 token；业务层 body.code=401 不清除会话，避免误判
 * - 后端业务错误 ok:false → 映射成可读 Error，不暴露堆栈
 */

const TOKEN_KEY = 'gds_webadmin_token'
const ADMIN_KEY = 'gds_webadmin_admin'

// 部分内嵌浏览器/预览容器会限制 sessionStorage：登录响应成功，但后续请求读不到 token。
// 用内存态做同页兜底，不把 token 写入 URL，也不降低服务端校验。
let memoryToken = ''
let memoryAdmin = null

export function getGatewayUrl() {
  const cfg = typeof window !== 'undefined' ? window.__WEBADMIN_CONFIG__ : null
  return (cfg && cfg.GATEWAY_URL ? String(cfg.GATEWAY_URL) : '/webAdmin').replace(/\/+$/, '')
}

function readStorage(key) {
  // 当前标签页的 sessionStorage 优先于跨标签共享的 localStorage。
  // 旧版本先读 localStorage：旧 token 残留时会遮住当前标签页刚登录的新 token，
  // 后端便持续返回“登录已过期”。
  try {
    return sessionStorage.getItem(key) || localStorage.getItem(key) || ''
  } catch (e) {
    try { return localStorage.getItem(key) || '' } catch (ignored) { return '' }
  }
}

function writeStorage(key, value) {
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch (e) { /* localStorage 受限时继续尝试 sessionStorage */ }
  try {
    if (value) sessionStorage.setItem(key, value)
    else sessionStorage.removeItem(key)
  } catch (e) { /* 隐私模式下使用内存态 */ }
}

export function getToken() {
  return readStorage(TOKEN_KEY) || memoryToken
}

export function setSession(token, admin) {
  memoryToken = token || ''
  memoryAdmin = admin || null
  writeStorage(TOKEN_KEY, token || '')
  writeStorage(ADMIN_KEY, admin ? JSON.stringify(admin) : '')
}

/**
 * 页面打开时清理跨会话的残留 token：
 * 只在 sessionStorage 已明确存在新会话时使用它，不让旧 localStorage token 抢优先级。
 */
export function syncSessionStorage() {
  try {
    const sessionToken = sessionStorage.getItem(TOKEN_KEY)
    const sessionAdmin = sessionStorage.getItem(ADMIN_KEY)
    if (sessionToken) memoryToken = sessionToken
    if (sessionAdmin) {
      try { memoryAdmin = JSON.parse(sessionAdmin) } catch (e) { /* 使用已有内存态 */ }
    }
  } catch (e) { /* 受限环境继续使用 localStorage / 内存态 */ }
}

export function getAdmin() {
  const raw = readStorage(ADMIN_KEY)
  if (raw) {
    try { return JSON.parse(raw) } catch (e) { /* 回退内存态 */ }
  }
  return memoryAdmin
}

export function clearSession() {
  setSession('', null)
}

/** 业务错误：带 code，便于 UI 区分处理 */
export class ApiError extends Error {
  constructor(message, code) {
    super(message || '请求失败')
    this.name = 'ApiError'
    this.code = code
  }
}

/**
 * 调网关
 * @param {object} payload 完整 action 载荷（含 action）
 * @param {boolean} withToken 是否附带 token（login 不需要）
 */
export async function callGateway(payload, withToken = true) {
  const headers = { 'Content-Type': 'application/json' }
  const token = getToken()
  if (withToken && token) headers['Authorization'] = 'Bearer ' + token

  let resp
  try {
    resp = await fetch(getGatewayUrl(), {
      method: 'POST',
      headers,
      body: JSON.stringify(Object.assign({}, payload, withToken && token ? { token } : {})),
    })
  } catch (e) {
    throw new ApiError('无法连接服务器，请检查网络或网关地址配置', -1)
  }

  // 网关 HTTP 层返回 { statusCode, body }，body 是 JSON 字符串
  let result
  try {
    const text = await resp.text()
    result = text ? JSON.parse(text) : {}
  } catch (e) {
    throw new ApiError('服务器返回异常', resp.status)
  }

  // 只有网关层的 HTTP 401（token 校验失败）才是真正的登录态失效。
  // 业务云函数（如 dataQuery 未识别 openid）也会返回 body.code=401，但那是业务鉴权错误，
  // 若据此 clearSession 会把有效会话误清 —— 表现为「进某个目录就提示登录过期」。
  // 判断依据用 HTTP 状态码 + 明确的登录文案，不再单看 body.code。
  const loginExpiredMsg = result && typeof result.message === 'string' && /登录已过期|登录失效|请重新登录|token.*(失效|过期)/i.test(result.message)
  if (resp.status === 401 || loginExpiredMsg) {
    clearSession()
    throw new ApiError(result && result.message ? result.message : '登录已过期，请重新登录', 401)
  }
  if (!resp.ok && resp.status !== 200) {
    throw new ApiError(result && result.message ? result.message : '请求失败（' + resp.status + '）', resp.status)
  }
  if (result && result.ok === false) {
    throw new ApiError(result.message || '操作失败', result.code || 500)
  }
  return result
}
