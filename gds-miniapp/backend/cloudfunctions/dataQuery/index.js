/**
 * 微信云函数：服务端读取云数据库集合（免前端集合权限配置）
 * 入参：{ collection, where?, orderBy?:{field,dir}, keyword?, limit? }
 *  - keyword：对 name 字段做不区分大小写的模糊匹配（配合搜索）
 * 允许的集合白名单：foods / yards / posts / bookings / orders /
 *                  favorites / food_reviews / notifications / yard_calendar / diag /
 *                  post_comments / yard_comments / reports / user_blocks / posts_likes / yards_likes
 *
 * 联调诊断：每次调用会往 diag/dqHits 累加计数并记录 SOURCE/OPENID 前缀，
 * 用于证明「真机前端确实调用了云函数」而非本地 mock。上线前可移除。
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

/**
 * 私有集合：含用户维度数据，服务端强制按 openid 过滤，
 * 前端传什么 where 都不影响这一层。后台要跨用户查必须显式 scope='all' + 角色校验。
 */
const PRIVATE_COLLECTIONS = new Set([
  'users',
  'orders',
  'order_items',
  'bookings',
  'favorites',
  'notifications',
  'reports',
  'user_blocks',
  'posts_likes',
  'yards_likes',
  'wallet_ledger',
])

const ALLOWED = [
  'foods',
  'yards',
  'posts',
  'bookings',
  'orders',
  'favorites',
  'food_reviews',
  'notifications',
  'yard_calendar',
  'diag',
  // 内容域 UGC 扩展（配合 contentWrite 使用）
  'post_comments',
  'yard_comments',
  'reports',
  'user_blocks',
  'posts_likes',
  'yards_likes',
]

const escapeReg = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** 集合 → 审核任务里的 targetType 命名 */
const AUDIT_TARGET_TYPE = { posts: 'post', foods: 'goods', yards: 'yard' }

/**
 * 双保险：从审核聚合表取出「未通过」的业务 id。
 *
 * 即使业务集合的 auditStatus 因回写延迟 / 云函数未重新部署而没有更新，
 * 只要机审判定 risky/review/pending，内容也不会出现在公开列表里。
 * 集合不存在或查询失败时返回空集，不阻断正常浏览。
 */
async function blockedAuditIds(collection) {
  const targetType = AUDIT_TARGET_TYPE[collection]
  if (!targetType) return []
  try {
    const r = await db
      .collection('audit_target_state')
      .where({ targetType, status: _.neq('pass') })
      .limit(1000)
      .get()
    return ((r && r.data) || []).map((x) => x.targetId).filter(Boolean)
  } catch (e) {
    return []
  }
}

/** 调用计数（失败不影响主流程） */
async function logHit(collection, ctx, cond) {
  const payload = {
    count: _.inc(1),
    lastAt: Date.now(),
    lastSource: ctx.SOURCE || 'unknown', // wx_client / wx_devtools / unknown
    lastOpenid: (ctx.OPENID || '').slice(0, 6),
    lastCollection: collection,
    lastWhere: JSON.stringify(cond || {}).slice(0, 200),
  }
  try {
    await db.collection('diag').doc('dqHits').update({ data: payload })
  } catch (e) {
    try { await db.createCollection('diag') } catch (e2) { /* 已存在 */ }
    try {
      await db.collection('diag').add({ data: { _id: 'dqHits', ...payload, count: 1 } })
    } catch (e3) { /* 忽略诊断失败 */ }
  }
}

exports.main = async (event) => {
  // 兼容云接入 HTTP 调用：业务参数在 event.body（JSON 字符串）
  if (event && typeof event.body === 'string' && !event.collection) {
    try { event = JSON.parse(event.body) } catch (e) { /* 保持原 event */ }
  }
  const wxCtx = cloud.getWXContext()
  // __openid 仅由 webAdmin 网关内部调用时注入（可信）；小程序端传值会被 OPENID 覆盖。
  // 网关本身是唯一开了 HTTP 访问的函数，且已做账号密码鉴权，故此处采信是安全的。
  const OPENID = wxCtx.OPENID || (event && event.__openid) || ''
  const { collection, where, orderBy, keyword, limit = 50, scope = 'mine' } = event || {}
  if (!collection || !ALLOWED.includes(collection)) {
    return { ok: false, code: 400, message: '不允许的集合: ' + collection }
  }
  if (!OPENID) return { ok: false, code: 401, message: '无法识别用户身份' }

  let cond = where && Object.keys(where).length ? { ...where } : {}

  /**
   * ⚠️ 数据隔离：私有集合一律按 openid 过滤。
   *    前端可以随便传 where，服务端必须再补一道 openid，
   *    否则任何人都能拉到全库订单 / 收藏 / 消息 / 举报。
   *    scope='all' 是给后台用的，需要 admin / owner 角色才放行。
   */
  if (PRIVATE_COLLECTIONS.has(collection)) {
    if (scope === 'all') {
      const u = await db
        .collection('users')
        .where({ openid: OPENID })
        .limit(1)
        .get()
      const role = u.data && u.data[0] && u.data[0].role
      if (role !== 'admin' && role !== 'owner') {
        return { ok: false, code: 403, message: '无权查看全部数据' }
      }
      if (role === 'owner') {
        if (collection === 'orders') cond = { ...cond, ownerId: OPENID }
        else if (collection === 'bookings') cond = { ...cond, owner_id: OPENID }
        else return { ok: false, code: 403, message: '店主无权查看该集合的全部数据' }
      }
    } else {
      cond = { ...cond, openid: OPENID }
    }
  }

  // 商品软下架闸门：onSale === false 一律不返回（字段缺失视为在售，兼容历史数据）
  // 用途：类目/资质不符的商品先下架隐藏，数据保留可随时恢复
  if (collection === 'foods') cond = { ...cond, onSale: _.neq(false) }

  // 内容审核闸门：普通用户只能看到已通过审核的内容；作者本人可看自己的待审内容，
  // 后台 admin/owner 使用 scope=all 时可查看审核队列。未知/缺失状态不作为公开内容放行。
  if (collection === 'posts' || collection === 'yards') {
    if (scope === 'all') {
      const u = await db.collection('users').where({ openid: OPENID }).limit(1).get()
      const role = u.data && u.data[0] && u.data[0].role
      if (role !== 'admin' && role !== 'owner') {
        return { ok: false, code: 403, message: '无权查看审核数据' }
      }
    } else {
      const isMine = collection === 'posts' ? { authorId: OPENID } : { ownerId: OPENID }
      cond = { ...cond, auditStatus: 'pass' }
      // 仅当调用方显式传入本人条件时允许取回自己的待审内容；不接受前端用任意作者字段绕过公开过滤。
      if (where && (where.authorId === OPENID || where.ownerId === OPENID)) {
        delete cond.auditStatus
        cond = { ...cond, ...isMine }
      } else {
        const blocked = await blockedAuditIds(collection)
        if (blocked.length) {
          // 详情查询带了 id：命中黑名单直接返回空，避免 nin 覆盖掉 id 条件
          if (cond.id && blocked.includes(String(cond.id))) {
            return { ok: true, list: [], total: 0 }
          }
          if (!cond.id) cond = { ...cond, id: _.nin(blocked) }
        }
      }
    }
  }
  if (keyword) {
    const re = new db.RegExp({ regexp: escapeReg(keyword), options: 'i' })
    cond = { ...cond, name: re }
  }
  let q = db.collection(collection)
  if (Object.keys(cond).length) q = q.where(cond)
  if (orderBy && orderBy.field) q = q.orderBy(orderBy.field, orderBy.dir === 'asc' ? 'asc' : 'desc')
  try {
    const res = await q.limit(Math.min(limit, 100)).get()
    // 诊断计数：异步等待但不阻断返回（collection 为 diag 自身时不计数，避免自增死循环）
    if (collection !== 'diag') {
      const ctx = typeof cloud.getWXContext === 'function' ? cloud.getWXContext() : {}
      await logHit(collection, ctx, cond)
    }
    return { ok: true, list: res.data, total: res.data.length }
  } catch (e) {
    return { ok: false, code: 500, message: e.message, list: [] }
  }
}
