/**
 * 微信云函数：内容域 UGC 写操作（唯一写入口）
 *
 * 设计原则
 * --------
 * 1. **显式 action 路由**，不做「任意集合 + 任意字段」的通用写。
 *    通用写等于把数据库 Update 权限开给所有人，改别人数据是分分钟的事。
 * 2. **写入强制绑定 OPENID**。
 *    - 新建：openid = 当前用户（不采信前端传的 openid）
 *    - 改/删：where 带 openid，改不到就是「不是你的」
 * 3. **文本服务端二次过审**。前端 checkText 只是体验，不可信；
 *    真正的拦截点在服务端（提审要求）。
 * 4. **作者信息以服务端为准**：按 openid 查 users 集合，
 *    前端传的昵称头像只在库里查不到时兜底（且同样要过审）。
 *
 * 入参：{ action, ...payload }
 * 返回：{ ok: true, ... } / { ok: false, code, message }
 *
 * ⚠️ 审核服务不可用时的取舍（CONTENT_AUDIT_FAIL_MODE）
 *    - 'block'（严格）：一律拒绝写入。合规最稳，但审核服务一抖全站发不了帖。
 *    - 'review'（默认）：放行入库但置 auditStatus='review'，仅作者本人可见，
 *      进人工复审队列。这样既不会公开放行，也不会因上游抖动把功能打死。
 *    默认选 review，与项目「先存后检」主链路一致；要更严格就改环境变量。
 */

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

/** 审核服务故障时的降级策略：review（转人工）| block（拒绝写入） */
const FAIL_MODE = process.env.CONTENT_AUDIT_FAIL_MODE === 'block' ? 'block' : 'review'

/** 单条文本长度上限（微信 v2 口径 2500 字） */
const MAX_TEXT_LEN = 2500

/** 分页上限，防止一次拉穿集合 */
const MAX_LIMIT = 100

/**
 * 服务端文本二次审核
 * @returns {Promise<{pass:boolean, risky:boolean, error:boolean, reason?:string}>}
 */
async function auditText(text, openid) {
  const t = String(text || '').trim()
  if (!t) return { pass: true, risky: false, error: false }

  try {
    const payload = openid
      ? { content: t.slice(0, MAX_TEXT_LEN), version: 2, scene: 3, openid }
      : { content: t.slice(0, MAX_TEXT_LEN) }
    const res = await cloud.openapi.security.msgSecCheck(payload)
    const errCode = res.errCode !== undefined ? res.errCode : res.errcode

    if (errCode) {
      if (errCode === 87014) {
        // 87014 = 内容违规，是结论不是故障
        return { pass: false, risky: true, error: false, reason: '内容含违规信息，请修改后重试' }
      }
      console.error('[contentWrite] 文本审核失败:', errCode, res.errMsg || res.errmsg || '')
      return { pass: false, risky: false, error: true, reason: '内容审核服务异常，请稍后重试' }
    }

    const result = res.result || {}
    const suggest = String(result.suggest || '').toLowerCase()
    if (suggest === 'risky') {
      return { pass: false, risky: true, error: false, reason: '内容含违规信息，请修改后重试' }
    }
    if (suggest !== 'pass') {
      // 未知结论一律按 review 处理，绝不默认放行
      return { pass: false, risky: false, error: true, reason: '内容需人工复审，请稍后重试' }
    }
    return { pass: true, risky: false, error: false }
  } catch (e) {
    const code = e && (e.errCode !== undefined ? e.errCode : e.errcode)
    if (code === 87014) {
      return { pass: false, risky: true, error: false, reason: '内容含违规信息，请修改后重试' }
    }
    console.error('[contentWrite] 审核异常:', (e && e.message) || e)
    return { pass: false, risky: false, error: true, reason: '内容审核异常，请稍后重试' }
  }
}

/** 按 openid 取作者信息；库里没有就用前端传的（只取昵称/头像，角色不给前端定） */
async function resolveAuthor(openid, fallback = {}) {
  const base = {
    authorId: openid,
    authorName: fallback.authorName || '耕读者',
    authorAvatar: fallback.authorAvatar || '',
    authorLevel: '会员',
  }
  try {
    const res = await db
      .collection('users')
      .where({ openid })
      .limit(1)
      .get()
    const u = res.data && res.data[0]
    if (!u) return base
    return {
      authorId: openid,
      authorName: u.nickname || base.authorName,
      authorAvatar: u.avatar || base.authorAvatar,
      authorLevel: u.role === 'owner' ? '社长' : u.role === 'admin' ? '管理员' : '会员',
    }
  } catch (e) {
    console.warn('[contentWrite] 读取用户档案失败，用前端兜底:', (e && e.message) || e)
    return base
  }
}

/** 确保集合存在（已存在会 reject，忽略即可） */
async function ensure(name) {
  try {
    await db.createCollection(name)
  } catch (e) {
    /* 已存在 */
  }
}

const now = () => Date.now()

/* ------------------------------------------------------------------ *
 * 帖子
 * ------------------------------------------------------------------ */

async function postCreate(p, openid) {
  const title = String(p.title || '').trim()
  const content = String(p.content || '').trim()
  if (!title && !content) return { ok: false, code: 400, message: '内容不能为空' }

  const sec = await auditText(`${title}\n${content}`, openid)
  if (sec.risky) return { ok: false, code: 403, message: sec.reason }
  if (sec.error && FAIL_MODE === 'block') return { ok: false, code: 503, message: sec.reason }

  const images = Array.isArray(p.images) ? p.images.slice(0, 9) : []
  const hasMedia = images.length > 0 || !!(p.audio && p.audio.url)

  const doc = Object.assign(await resolveAuthor(openid, p), {
    title,
    content,
    images,
    audio: p.audio || null,
    topicKey: p.topicKey || '',
    linkedGoods: p.linkedGoods || null,
    linkedYard: p.linkedYard || null,
    likes: 0,
    comments: 0,
    shares: 0,
    views: 0,
    isInPlaza: false,
    // 无媒体且文本已过审 → 直接 pass；有媒体 → 等 mediaCheckAsync 回调
    auditStatus: sec.error ? 'review' : hasMedia ? 'pending' : 'pass',
    createdAt: now(),
    updatedAt: now(),
  })

  await ensure('posts')
  const addRes = await db.collection('posts').add({ data: doc })
  return { ok: true, post: Object.assign({ id: addRes._id }, doc) }
}

/** 只允许改内容类字段，绝不动 authorId / likes / auditStatus 等 */
const POST_EDITABLE = ['title', 'content', 'images', 'audio', 'topicKey', 'linkedGoods', 'linkedYard']

async function postUpdate(p, openid) {
  const id = String(p.id || '')
  if (!id) return { ok: false, code: 400, message: '缺少帖子 id' }

  const patch = {}
  POST_EDITABLE.forEach((k) => {
    if (p.patch && p.patch[k] !== undefined) patch[k] = p.patch[k]
    else if (p[k] !== undefined) patch[k] = p[k]
  })
  if (!Object.keys(patch).length) return { ok: false, code: 400, message: '没有可更新的内容' }

  if (patch.title !== undefined || patch.content !== undefined) {
    const sec = await auditText(`${patch.title || ''}\n${patch.content || ''}`, openid)
    if (sec.risky) return { ok: false, code: 403, message: sec.reason }
    if (sec.error && FAIL_MODE === 'block') return { ok: false, code: 503, message: sec.reason }
  }

  const res = await db
    .collection('posts')
    .where({ _id: id, openid })
    .update({ data: Object.assign({}, patch, { updatedAt: now() }) })
  if (!res.stats || res.stats.updated === 0) {
    return { ok: false, code: 403, message: '帖子不存在或无权修改' }
  }
  return { ok: true, id }
}

/** 点赞：用独立集合记录「谁点了谁」，避免同一用户反复刷计数 */
async function toggleLike(collection, id, openid, countField) {
  const likeId = `${openid}__${id}`
  await ensure(collection + '_likes')
  const exist = await db
    .collection(collection + '_likes')
    .where({ _id: likeId, openid, targetId: id })
    .limit(1)
    .get()
  const liked = (exist.data || []).length > 0

  if (liked) {
    await db.collection(collection + '_likes').doc(likeId).remove().catch(() => {})
    await db.collection(collection).doc(id).update({ data: { [countField]: _.inc(-1) } })
    return { ok: true, liked: false }
  }
  await db.collection(collection + '_likes').add({
    data: { _id: likeId, openid, targetId: id, createdAt: now() },
  })
  await db.collection(collection).doc(id).update({ data: { [countField]: _.inc(1) } })
  return { ok: true, liked: true }
}

async function addComment(collection, id, content, openid, author) {
  const text = String(content || '').trim()
  if (!text) return { ok: false, code: 400, message: '评论内容不能为空' }

  const sec = await auditText(text, openid)
  if (sec.risky) return { ok: false, code: 403, message: sec.reason }
  if (sec.error && FAIL_MODE === 'block') return { ok: false, code: 503, message: sec.reason }

  await ensure(collection + '_comments')
  const comment = {
    openid,
    targetId: id,
    authorName: author.authorName || '耕读者',
    authorAvatar: author.authorAvatar || '',
    content: text,
    auditStatus: sec.error ? 'review' : 'pass',
    createdAt: now(),
  }
  const addRes = await db.collection(collection + '_comments').add({ data: comment })
  await db
    .collection(collection)
    .doc(id)
    .update({ data: { commentCount: _.inc(1), comments: _.inc(1) } })
    .catch(async () => {
      // 有的集合只用 commentCount，有的只用 comments，两边都补一次
      await db.collection(collection).doc(id).update({ data: { commentCount: _.inc(1) } })
    })
  return { ok: true, comment: Object.assign({ id: addRes._id }, comment) }
}

/* ------------------------------------------------------------------ *
 * 路由
 * ------------------------------------------------------------------ */

const HANDLERS = {
  /* 帖子 */
  'post.create': (p, o) => postCreate(p, o),
  'post.update': (p, o) => postUpdate(p, o),
  'post.like': (p, o) => toggleLike('posts', String(p.id || ''), o, 'likes'),
  'post.comment': async (p, o) => addComment('posts', String(p.id || ''), p.content, o, p),
  'post.share': async (p, o) => {
    await db.collection('posts').doc(String(p.id || '')).update({ data: { shares: _.inc(1) } })
    return { ok: true, id: p.id }
  },

  /* 院子 */
  'yard.like': (p, o) => toggleLike('yards', String(p.id || ''), o, 'likeCount'),
  'yard.share': async (p) => {
    await db.collection('yards').doc(String(p.id || '')).update({ data: { shareCount: _.inc(1) } })
    return { ok: true, id: p.id }
  },
  'yard.comment': async (p, o) => addComment('yards', String(p.id || ''), p.content, o, p),

  /* 收藏（帖子 / 商品 / 院子 三合一） */
  'favorite.toggle': async (p, o) => {
    const type = String(p.type || '')
    const id = String(p.id || '')
    if (!['post', 'food', 'yard'].includes(type) || !id) {
      return { ok: false, code: 400, message: '收藏参数不合法' }
    }
    const favId = `${o}__${type}__${id}`
    await ensure('favorites')
    const exist = await db.collection('favorites').where({ _id: favId }).limit(1).get()
    const has = (exist.data || []).length > 0

    if (has) {
      await db.collection('favorites').doc(favId).remove().catch(() => {})
      return { ok: true, favorited: false }
    }
    await db.collection('favorites').add({
      data: { _id: favId, openid: o, targetType: type, targetId: id, target: p.target || null, createdAt: now() },
    })
    return { ok: true, favorited: true }
  },

  /* 消息已读 */
  'notify.read': async (p, o) => {
    await db
      .collection('notifications')
      .where({ _id: String(p.id || ''), openid: o })
      .update({ data: { isRead: true, readAt: now() } })
    return { ok: true, id: p.id }
  },
  'notify.readAll': async (p, o) => {
    await db
      .collection('notifications')
      .where({ openid: o, isRead: _.neq(true) })
      .update({ data: { isRead: true, readAt: now() } })
    return { ok: true }
  },

  /* 举报 */
  'report.submit': async (p, o) => {
    const reason = String(p.reason || '').trim()
    if (!reason) return { ok: false, code: 400, message: '请选择举报原因' }
    const detail = String(p.detail || '').trim()
    if (detail) {
      const sec = await auditText(detail, o)
      if (sec.risky) return { ok: false, code: 403, message: sec.reason }
      if (sec.error && FAIL_MODE === 'block') return { ok: false, code: 503, message: sec.reason }
    }
    await ensure('reports')
    const addRes = await db.collection('reports').add({
      data: {
        openid: o,
        targetType: String(p.targetType || ''),
        targetId: String(p.targetId || ''),
        reason,
        detail,
        status: 'pending',
        createdAt: now(),
      },
    })
    return { ok: true, id: addRes._id }
  },

  /* 后台处理举报（仅 admin / owner） */
  'report.handle': async (p, o) => {
    const id = String(p.id || '')
    if (!id) return { ok: false, code: 400, message: '缺少举报 id' }
    if (!['resolved', 'rejected', 'ignored'].includes(p.result)) {
      return { ok: false, code: 400, message: '处理结果不合法' }
    }
    const u = await db.collection('users').where({ openid: o }).limit(1).get()
    const role = u.data && u.data[0] && u.data[0].role
    if (role !== 'admin' && role !== 'owner') {
      return { ok: false, code: 403, message: '无权处理举报' }
    }
    await db
      .collection('reports')
      .doc(id)
      .update({
        data: { status: p.result, handleNote: p.note || '', handledBy: o, handledAt: now() },
      })
    return { ok: true, id }
  },

  /* 屏蔽 / 取消屏蔽 */
  'user.block': async (p, o) => {
    const userId = String(p.userId || '')
    if (!userId) return { ok: false, code: 400, message: '缺少用户 id' }
    await ensure('user_blocks')
    const bid = `${o}__${userId}`
    await db
      .collection('user_blocks')
      .add({ data: { _id: bid, openid: o, blockedId: userId, createdAt: now() } })
      .catch(() => {})
    return { ok: true, blocked: true }
  },
  'user.unblock': async (p, o) => {
    const userId = String(p.userId || '')
    if (!userId) return { ok: false, code: 400, message: '缺少用户 id' }
    await db
      .collection('user_blocks')
      .doc(`${o}__${userId}`)
      .remove()
      .catch(() => {})
    return { ok: true, blocked: false }
  },
}

exports.main = async (event) => {
  // 兼容云接入 HTTP 调用：业务参数可能在 event.body
  let p = event
  if (p && typeof p.body === 'string' && !p.action) {
    try {
      p = JSON.parse(p.body)
    } catch (e) {
      /* 保持原 event */
    }
  }

  const { OPENID } = cloud.getWXContext()
  const action = String((p && p.action) || '')

  const handler = HANDLERS[action]
  if (!handler) {
    return { ok: false, code: 400, message: '不支持的写操作: ' + (action || '(空)') }
  }
  // ⚠️ 拿不到 openid 说明不是从小程序端来的，无法归属数据 → 直接拒绝，
  //    避免任何人通过公网入口往库里塞垃圾。
  if (!OPENID) {
    return { ok: false, code: 401, message: '无法识别用户身份' }
  }

  try {
    return await handler(p || {}, OPENID)
  } catch (e) {
    console.error(`[contentWrite] ${action} 失败:`, (e && e.message) || e)
    return { ok: false, code: 500, message: (e && e.message) || '操作失败' }
  }
}
