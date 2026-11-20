/**
 * 云函数：Web 管理后台统一网关
 * ============================================================================
 * 为什么需要它
 * ----------------------------------------------------------------------------
 * 小程序管理页靠 wx.cloud 注入的 OPENID 鉴权（goodsAdmin / orderAdmin 等）。
 * Web 后台走「云函数 HTTP 访问服务」，getWXContext().OPENID 恒为空，
 * 直接调那些函数会被 401 拒绝。
 *
 * 本网关是 Web 后台唯一的 HTTP 入口，做三件事：
 *   1. 账号 + 密码登录，签发 HMAC token（无第三方依赖）
 *   2. 每次业务请求校验 token + 复查管理员仍启用
 *   3. 验明身份后，内部 callFunction 转发到现有云函数，并注入「可信 openid」
 *
 * 安全边界（重要）
 * ----------------------------------------------------------------------------
 * - 只有本函数开 HTTP 访问服务；goodsAdmin/orderAdmin/shopApprove/dataQuery
 *   一律不开 HTTP 访问，只能被小程序 callFunction 或本网关内部调用。
 * - 注入的 openid 来自服务端 web_admins 集合（bindOpenid），绝不采信前端传值。
 *   前端传的任何 openid / role / __openid 一律忽略并覆盖。
 * - 密码用 scrypt + 随机盐存储，绝不存明文；token 用服务端密钥 HMAC 签名。
 * - 管理员白名单：只有 web_admins 集合中 enabled=true 的账号能登录。
 *
 * 配置（云函数环境变量）
 * ----------------------------------------------------------------------------
 *   WEBADMIN_SECRET     token 签名密钥（必填，长随机串；不填则无法登录）
 *
 * 数据库集合
 * ----------------------------------------------------------------------------
 *   web_admins  { _id, username, passHash(scrypt:salt:hash), role, bindOpenid,
 *                 enabled, displayName, createdAt, lastLoginAt }
 *
 *   bindOpenid 必须是 users 集合里 role='admin' 的那个微信账号的 openid，
 *   Web 后台的所有管理动作都以这个 admin 身份落到业务数据上。
 *
 * 前端协议（HTTP POST，JSON body）
 * ----------------------------------------------------------------------------
 *   { action: 'login', username, password }
 *   { action: 'whoami', token }
 *   { action: 'changePassword', token, oldPassword, newPassword }
 *   { action: 'call', token, module: 'goods'|'order'|'audit'|'shop'|'query'|'stats'|'upload',
 *     data: { ...业务参数(原样透传给目标云函数，含目标 action) } }
 *
 * 账号管理（仅 role='super_admin' 可调用，普通 admin 一律 403）：
 *   { action: 'adminList', token }
 *   { action: 'adminCreate', token, username, password, displayName, role='admin', bindOpenid }
 *   { action: 'adminUpdate', token, id, displayName?, enabled?, role?, bindOpenid? }
 *   { action: 'adminResetPassword', token, id, newPassword }
 *   { action: 'adminRemove', token, id }
 *   ⚠️ 不能创建/提升 super_admin；不能降级/删除最后一个 super_admin；不能删除自己。
 */

const cloud = require('wx-server-sdk')
const crypto = require('crypto')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const ADMINS_COLLECTION = 'web_admins'
// 后台是运营工具，不应因半天未操作就反复踢出；保留服务端签名与账号启用校验，
// 将会话有效期延长到 7 天。旧 token 仍按原到期时间失效，重新登录一次后生效。
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 7 天
const MAX_LIMIT = 200

/** token 签名密钥：没配就拒绝一切登录，绝不退回弱默认 */
function getSecret() {
  return process.env.WEBADMIN_SECRET || ''
}

/* -------------------------------------------------------------------------- */
/* 密码：scrypt + 随机盐，格式 scrypt:<salt>:<hash>                              */
/* -------------------------------------------------------------------------- */

function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(String(plain), salt, 32).toString('hex')
  return `scrypt:${salt}:${hash}`
}

function verifyPassword(plain, stored) {
  try {
    const [alg, salt, hash] = String(stored || '').split(':')
    if (alg !== 'scrypt' || !salt || !hash) return false
    const calc = crypto.scryptSync(String(plain), salt, 32).toString('hex')
    // 定长比较，避免时序侧信道
    return calc.length === hash.length && crypto.timingSafeEqual(Buffer.from(calc), Buffer.from(hash))
  } catch (e) {
    return false
  }
}

/* -------------------------------------------------------------------------- */
/* Token：base64url(payload).base64url(hmac-sha256) —— 无需 jwt 依赖             */
/* -------------------------------------------------------------------------- */

function signToken(payload) {
  const secret = getSecret()
  if (!secret) throw new Error('WEBADMIN_SECRET 未配置')
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url')
  return `${body}.${sig}`
}

function verifyToken(token) {
  const secret = getSecret()
  if (!secret || !token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [body, sig] = parts
  const expect = crypto.createHmac('sha256', secret).update(body).digest('base64url')
  if (sig.length !== expect.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
    if (!payload.exp || payload.exp < Date.now()) return null
    if (!payload.uid) return null
    return payload
  } catch (e) {
    return null
  }
}

/* -------------------------------------------------------------------------- */
/* 管理员查询                                                                  */
/* -------------------------------------------------------------------------- */

async function findAdminByUsername(username) {
  const r = await db.collection(ADMINS_COLLECTION).where({ username: String(username || '').trim() }).limit(1).get()
  return (r.data && r.data[0]) || null
}

async function findAdminById(id) {
  try {
    const r = await db.collection(ADMINS_COLLECTION).doc(id).get()
    return r.data || null
  } catch (e) {
    return null
  }
}

/* -------------------------------------------------------------------------- */
/* 模块 → 目标云函数映射                                                        */
/* 只放行白名单模块，前端不能指定任意函数名                                      */
/* -------------------------------------------------------------------------- */

const MODULE_FN = {
  goods: 'goodsAdmin', // 商品增删改查 / 上下架 / 统计
  upload: 'getUploadToken', // Web 后台商品图片直传 COS
  order: 'orderAdmin', // 订单发货 / 关闭 / 确认收货
  shop: 'shopApprove', // 店铺资质审核（含 list 待审列表）
  audit: 'auditAdmin', // 内容审核队列 / 人工复核 / 业务回写
  content: 'auditAdmin', // 兼容旧命名
  query: 'dataQuery', // 通用只读查询（订单/预约/帖子/商品列表）
  stats: 'dataQuery', // 数据看板（同上，按 collection 区分）
}

/* -------------------------------------------------------------------------- */
/* 登录                                                                        */
/* -------------------------------------------------------------------------- */

async function login(payload) {
  if (!getSecret()) return { ok: false, code: 503, message: '网关密钥 WEBADMIN_SECRET 未配置，请联系技术' }
  const { username, password } = payload || {}
  if (!username || !password) return { ok: false, code: 400, message: '请输入账号和密码' }

  const admin = await findAdminByUsername(username)
  if (!admin || admin.enabled !== true) {
    return { ok: false, code: 403, message: '账号不存在或已停用' }
  }
  if (!verifyPassword(password, admin.passHash)) {
    return { ok: false, code: 401, message: '密码错误' }
  }

  const now = Date.now()
  const token = signToken({
    uid: admin._id,
    username: admin.username,
    role: admin.role || 'admin',
    iat: now,
    exp: now + TOKEN_TTL_MS,
  })
  // 更新最后登录时间（失败不影响登录）
  try {
    await db.collection(ADMINS_COLLECTION).doc(admin._id).update({ data: { lastLoginAt: now } })
  } catch (e) {
    console.warn('[webAdmin] 更新 lastLoginAt 失败:', e && e.message)
  }
  return {
    ok: true,
    token,
    expiresIn: TOKEN_TTL_MS / 1000,
    admin: {
      username: admin.username,
      displayName: admin.displayName || admin.username,
      role: admin.role || 'admin',
    },
  }
}

/* -------------------------------------------------------------------------- */
/* 改密码                                                                      */
/* -------------------------------------------------------------------------- */

async function changePassword(payload, admin) {
  const { oldPassword, newPassword } = payload || {}
  if (!verifyPassword(oldPassword, admin.passHash)) {
    return { ok: false, code: 401, message: '原密码错误' }
  }
  if (!newPassword || String(newPassword).length < 8) {
    return { ok: false, code: 400, message: '新密码至少 8 位' }
  }
  await db.collection(ADMINS_COLLECTION).doc(admin._id).update({
    data: { passHash: hashPassword(newPassword), updatedAt: Date.now() },
  })
  return { ok: true, message: '密码已修改，请用新密码重新登录' }
}

/* -------------------------------------------------------------------------- */
/* 账号管理（仅 super_admin）—— 超级管理员创建/停用/改角色/重置密码运营者账号   */
/* -------------------------------------------------------------------------- */

const MANAGE_ROLES = ['super_admin', 'admin']

/** 云函数内 add({data:doc}) 一步写全字段（wx-server-sdk 环境不丢字段，
 *  与云密钥 node-sdk 直连不同，后者才需要两步写）。 */
async function insertAdminDoc(doc) {
  const r = await db.collection(ADMINS_COLLECTION).add({ data: doc })
  const id = r._id || r.id || (r.data && r.data.id)
  if (!id) throw new Error('建账号失败，未返回 id')
  return id
}

function publicAdmin(a) {
  return {
    id: a._id,
    username: a.username,
    displayName: a.displayName || a.username,
    role: a.role || 'admin',
    enabled: a.enabled === true,
    bindOpenid: a.bindOpenid ? String(a.bindOpenid).slice(0, 8) + '...' : '',
    createdAt: a.createdAt || null,
    lastLoginAt: a.lastLoginAt || null,
  }
}

/** 列出全部运营账号（隐藏 passHash） */
async function adminList() {
  const r = await db.collection(ADMINS_COLLECTION).limit(MAX_LIMIT).get()
  const rows = (r.data || []).map(publicAdmin)
  return { ok: true, list: rows, total: rows.length }
}

/* -------------------------------------------------------------------------- */
/* 用户管理（仅 super_admin；敏感字段只返回脱敏值）                          */
/* -------------------------------------------------------------------------- */
const USER_ROLES = ['admin', 'owner', 'member', 'guest']

function publicUser(u) {
  const openid = String(u.openid || u._openid || '')
  return {
    id: u._id || u.id,
    openid: openid ? openid.slice(0, 8) + '...' : '',
    nickname: u.nickname || u.nickName || (u.userInfo && u.userInfo.nickname) || '未设置昵称',
    avatarUrl: u.avatarUrl || (u.userInfo && u.userInfo.avatarUrl) || '',
    role: USER_ROLES.includes(u.role) ? u.role : 'member',
    phone: u.phone ? String(u.phone).replace(/(\\d{3})\\d{4}(\\d{4})/, '$1****$2') : '',
    createdAt: u.createdAt || u.createTime || null,
    updatedAt: u.updatedAt || null,
    shopStatus: u.shopStatus || 'none',
  }
}

async function userList(payload) {
  const keyword = String(payload.keyword || '').trim()
  const role = USER_ROLES.includes(payload.role) ? payload.role : ''
  const limit = Math.min(Math.max(Number(payload.limit) || 100, 1), MAX_LIMIT)
  let query = db.collection('users')
  const cond = {}
  if (role) cond.role = role
  if (keyword) {
    const re = new db.RegExp({ regexp: keyword.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&'), options: 'i' })
    cond.nickname = re
  }
  if (Object.keys(cond).length) query = query.where(cond)
  const r = await query.limit(limit).get()
  const rows = (r.data || []).map(publicUser)
  return { ok: true, list: rows, total: rows.length }
}

async function userDetail(payload) {
  if (!payload.id) return { ok: false, code: 400, message: '缺少用户 id' }
  const r = await db.collection('users').doc(payload.id).get()
  if (!r.data) return { ok: false, code: 404, message: '用户不存在' }
  return { ok: true, user: publicUser(r.data) }
}

async function userUpdateRole(payload) {
  if (!payload.id || !USER_ROLES.includes(payload.role)) {
    return { ok: false, code: 400, message: '用户 id 或角色不合法' }
  }
  const r = await db.collection('users').doc(payload.id).get()
  if (!r.data) return { ok: false, code: 404, message: '用户不存在' }
  if (r.data.role === 'admin' && payload.role !== 'admin') {
    const admins = await db.collection('users').where({ role: 'admin' }).get()
    if ((admins.data || []).length <= 1) return { ok: false, code: 400, message: '不能取消最后一个管理员' }
  }
  await db.collection('users').where({ _id: payload.id }).update({ data: { role: payload.role, updatedAt: Date.now() } })
  return { ok: true, message: '用户角色已更新' }
}

async function usersManage(payload) {
  const action = payload.action || 'list'
  if (action === 'list') return userList(payload)
  if (action === 'detail') return userDetail(payload)
  if (action === 'updateRole') return userUpdateRole(payload)
  return { ok: false, code: 400, message: '未知用户管理操作' }
}

/** 数据看板：用户结构、今日增长与已支付销售额 */
async function dashboardStats() {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const todayStart = start.getTime()
  const [usersRes, ordersRes] = await Promise.all([
    db.collection('users').limit(1000).get(),
    db.collection('orders').limit(1000).get(),
  ])
  const users = (usersRes && usersRes.data) || []
  const orders = (ordersRes && ordersRes.data) || []
  const toMs = (value) => {
    if (value instanceof Date) return value.getTime()
    if (typeof value === 'number') return value < 100000000000 ? value * 1000 : value
    if (value) {
      const t = new Date(value).getTime()
      return Number.isFinite(t) ? t : 0
    }
    return 0
  }
  const today = (u) => toMs(u.createdAt || u.createTime || u.created_at) >= todayStart
  const salesStatuses = new Set(['paid', 'shipped', 'done'])
  const paidOrders = orders.filter((o) => salesStatuses.has(String(o.status || '').toLowerCase()))
  const salesFen = paidOrders.reduce((sum, o) => sum + Math.max(0, Math.round(Number(o.totalAmount ?? o.total_amount ?? o.amount) || 0)), 0)
  return {
    ok: true,
    users: {
      total: users.length,
      owners: users.filter((u) => u.role === 'owner').length,
      members: users.filter((u) => u.role === 'member').length,
      todayGrowth: users.filter(today).length,
    },
    sales: {
      amountFen: salesFen,
      amountYuan: (salesFen / 100).toFixed(2),
      paidOrders: paidOrders.length,
      note: '按已支付、已发货、已完成订单统计；未支付和已关闭订单不计入销售额',
    },
    generatedAt: Date.now(),
  }
}

/** 创建运营者账号 */
async function adminCreate(payload) {
  const { username, password, displayName, role, bindOpenid } = payload || {}
  const uname = String(username || '').trim()
  if (!uname) return { ok: false, code: 400, message: '请输入账号' }
  if (!password || String(password).length < 8) return { ok: false, code: 400, message: '密码至少 8 位' }
  const finalRole = MANAGE_ROLES.includes(role) ? role : 'admin'
  if (finalRole === 'super_admin') return { ok: false, code: 400, message: '不能创建超级管理员' }

  const exist = await db.collection(ADMINS_COLLECTION).where({ username: uname }).get()
  if (exist.data && exist.data.length) return { ok: false, code: 409, message: '账号已存在' }

  const doc = {
    username: uname,
    passHash: hashPassword(password),
    role: finalRole,
    bindOpenid: String(bindOpenid || '').trim(),
    displayName: String(displayName || '').trim() || uname,
    enabled: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
  const newId = await insertAdminDoc(doc)
  // 回读真实落库记录再返回，避免用内存 doc（无 _id）构造响应时出错
  let saved = doc
  try {
    const back = await db.collection(ADMINS_COLLECTION).doc(newId).get()
    if (back.data && back.data[0]) saved = back.data[0]
  } catch (e) { /* 回读失败不影响创建结果 */ }
  return { ok: true, message: `运营者账号 ${uname} 已创建`, admin: publicAdmin(saved) }
}

/** 更新账号：启用/停用、改显示名、改角色、改绑定 openid（均不涉及密码） */
async function adminUpdate(payload) {
  const { id, displayName, enabled, role, bindOpenid } = payload || {}
  if (!id) return { ok: false, code: 400, message: '缺少账号 id' }
  const target = await db.collection(ADMINS_COLLECTION).doc(id).get()
  if (!target.data) return { ok: false, code: 404, message: '账号不存在' }
  const cur = target.data

  const patch = { updatedAt: Date.now() }
  if (typeof displayName === 'string' && displayName.trim()) patch.displayName = displayName.trim()
  if (typeof enabled === 'boolean') patch.enabled = enabled
  if (typeof bindOpenid === 'string') patch.bindOpenid = bindOpenid.trim()
  if (role && MANAGE_ROLES.includes(role)) {
    // 禁止把最后一个 super_admin 降级，避免后台无人可管
    if (cur.role === 'super_admin' && role !== 'super_admin') {
      const all = await db.collection(ADMINS_COLLECTION).where({ role: 'super_admin', enabled: true }).get()
      if ((all.data || []).length <= 1) return { ok: false, code: 400, message: '不能降级最后一个超级管理员' }
    }
    if (role === 'super_admin') return { ok: false, code: 400, message: '不能直接提升为超级管理员' }
    patch.role = role
  }
  await db.collection(ADMINS_COLLECTION).where({ _id: id }).update({ data: patch })
  return { ok: true, message: '账号已更新' }
}

/** 重置他人密码（super_admin 专用） */
async function adminResetPassword(payload) {
  const { id, newPassword } = payload || {}
  if (!id) return { ok: false, code: 400, message: '缺少账号 id' }
  if (!newPassword || String(newPassword).length < 8) return { ok: false, code: 400, message: '新密码至少 8 位' }
  const target = await db.collection(ADMINS_COLLECTION).doc(id).get()
  if (!target.data) return { ok: false, code: 404, message: '账号不存在' }
  await db.collection(ADMINS_COLLECTION).where({ _id: id }).update({
    data: { passHash: hashPassword(newPassword), updatedAt: Date.now() },
  })
  return { ok: true, message: '密码已重置' }
}

/** 删除账号（禁止删除自己、禁止删除最后一个 super_admin） */
async function adminRemove(payload, self) {
  const { id } = payload || {}
  if (!id) return { ok: false, code: 400, message: '缺少账号 id' }
  if (id === self._id) return { ok: false, code: 400, message: '不能删除当前登录的账号' }
  const target = await db.collection(ADMINS_COLLECTION).doc(id).get()
  if (!target.data) return { ok: false, code: 404, message: '账号不存在' }
  if (target.data.role === 'super_admin') {
    const all = await db.collection(ADMINS_COLLECTION).where({ role: 'super_admin', enabled: true }).get()
    if ((all.data || []).length <= 1) return { ok: false, code: 400, message: '不能删除最后一个超级管理员' }
  }
  await db.collection(ADMINS_COLLECTION).doc(id).remove()
  return { ok: true, message: '账号已删除' }
}

/* -------------------------------------------------------------------------- */
/* 业务转发：验明身份 → 内部 callFunction → 注入可信 openid                     */
/* -------------------------------------------------------------------------- */

async function forward(payload, admin) {
  const { module: mod, data } = payload || {}
  const targetFn = MODULE_FN[mod]
  if (!targetFn) {
    return { ok: false, code: 400, message: `不支持的模块：${mod}` }
  }

  const bindOpenid = admin.bindOpenid
  if (!bindOpenid) {
    return { ok: false, code: 403, message: '管理员未绑定微信 openid，无法操作业务数据' }
  }

  // 业务参数只取嵌套的 data 对象，避免与网关自身的 action 冲突；
  // 同时过滤前端可能夹带的身份字段，一律用服务端可信值覆盖。
  const src = data && typeof data === 'object' && !Array.isArray(data) ? data : {}
  const safePayload = Object.assign({}, src)
  delete safePayload.openid
  delete safePayload.role
  delete safePayload.__openid
  delete safePayload.token
  delete safePayload.module

  // 内部调用：注入可信 openid。目标函数侧需支持 event.__openid 兜底
  // （goodsAdmin/orderAdmin/shopApprove/dataQuery/auditAdmin 均已支持）
  try {
    const r = await cloud.callFunction({
      name: targetFn,
      data: Object.assign({}, safePayload, { __openid: bindOpenid }),
    })
    const result = r && r.result
    if (!result) return { ok: false, code: 500, message: '目标函数无返回' }
    return result
  } catch (e) {
    console.error(`[webAdmin] 转发 ${targetFn} 失败:`, e && e.message)
    return { ok: false, code: 500, message: '业务接口调用失败：' + (e && e.message) }
  }
}

/* -------------------------------------------------------------------------- */
/* 入口                                                                        */
/* -------------------------------------------------------------------------- */

exports.main = async (event) => {
  // HTTP 访问服务（云接入 Type=1）下，POST 的 JSON 在 event.body 字符串里，
  // event.action 等顶层字段是空的。必须先解析 body 再合并，否则登录永远走到验 token 分支。
  // 不依赖 httpMethod 字段（云接入不同版本该字段位置不一）：只要 body 是能解析成对象的 JSON 就合并。
  let e = event || {}
  if (typeof e.body === 'string' && e.body) {
    try {
      const parsed = JSON.parse(e.body)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        e = Object.assign({}, e, parsed)
      }
    } catch (err) {
      // body 可能不是 JSON（如 GET 探测），忽略即可，不影响顶层字段调用方式
    }
  }
  const action = e.action

  // OPTIONS 预检（HTTP 访问服务会用到）
  if (e.httpMethod === 'OPTIONS') return { statusCode: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: '' }

  try {
    // 登录不需要 token
    if (action === 'login') {
      const r = await login(e)
      return wrapHttp(e, r, r.ok ? 200 : (r.code || 401))
    }

    // 其余接口都要验 token
    const claim = verifyToken(e.token)
    if (!claim) {
      return wrapHttp(e, { ok: false, code: 401, message: '登录已过期，请重新登录' }, 401)
    }
    const admin = await findAdminById(claim.uid)
    if (!admin || admin.enabled !== true) {
      return wrapHttp(e, { ok: false, code: 403, message: '账号已停用' }, 403)
    }

    let result
    if (action === 'whoami') {
      result = {
        ok: true,
        admin: {
          username: admin.username,
          displayName: admin.displayName || admin.username,
          role: admin.role || 'admin',
        },
      }
    } else if (action === 'changePassword') {
      result = await changePassword(e, admin)
    } else if (action === 'dashboardStats') {
      result = await dashboardStats()
    } else if (action === 'call') {
      if (e.module === 'users') {
        if (admin.role !== 'super_admin') result = { ok: false, code: 403, message: '仅超级管理员可管理用户' }
        else result = await usersManage(e.data || {})
      } else {
        result = await forward(e, admin)
      }
    } else if (
      action === 'adminList' || action === 'adminCreate' ||
      action === 'adminUpdate' || action === 'adminResetPassword' || action === 'adminRemove'
    ) {
      // 账号管理是最高权限：只有 super_admin 能操作，普通运营者一律拒绝
      if (admin.role !== 'super_admin') {
        result = { ok: false, code: 403, message: '仅超级管理员可管理账号' }
      } else if (action === 'adminList') {
        result = await adminList()
      } else if (action === 'adminCreate') {
        result = await adminCreate(e)
      } else if (action === 'adminUpdate') {
        result = await adminUpdate(e)
      } else if (action === 'adminResetPassword') {
        result = await adminResetPassword(e)
      } else if (action === 'adminRemove') {
        result = await adminRemove(e, admin)
      }
    } else {
      result = { ok: false, code: 400, message: '未知 action：' + action }
    }
    return wrapHttp(e, result, 200)
  } catch (err) {
    console.error('[webAdmin] 未捕获异常:', err && (err.stack || err.message))
    return wrapHttp(e, { ok: false, code: 500, message: '服务异常，请稍后重试' }, 500)
  }
}

/**
 * HTTP 访问服务要求返回 { statusCode, headers, body }；
 * 云函数直接调用则原样返回对象。两种都兼容。
 */
function wrapHttp(event, result, status) {
  if (!event || !event.httpMethod) return result
  return {
    statusCode: status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
    },
    body: JSON.stringify(result),
  }
}
