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

/* ------------------------------------------------------------------ *
 * 媒体本地路径闸（云写入闸）
 * ------------------------------------------------------------------ *
 * 背景：USE_UPLOAD=false 时 uploadImage() 原样返回 wxfile:// / http://tmp/
 * 本地临时路径。若把它当图片 URL 写进云库，公有云媒体审核服务根本访问不到，
 * 必然降级 review；审核员真机测「发帖传图」会看到「发完就没 / 别人看不到」。
 *
 * 策略（MEDIA_GUARD_MODE，环境变量）：
 *   - 'reject'（默认，提审口径）：带本地媒体直接拒绝写入，给出明确提示。
 *   - 'review'（演示口径）：放行入库但强制 auditStatus='review'（仅作者可见），
 *     脏数据绝不进入公开列表。
 * 客户端身份/开关一律不信，判定时只看 URL 形态本身。
 */
const MEDIA_GUARD_MODE = process.env.MEDIA_GUARD_MODE === 'review' ? 'review' : 'reject'

/** 明确的本地临时路径特征；公网 CDN/COS URL 不会命中 */
const LOCAL_MEDIA_PATTERNS = [
  /^wxfile:\/\//i,
  /^file:\/\//i,
  /^blob:/i,
  /^data:/i,
  /^https?:\/\/tmp\//i,
  /^https?:\/\/localhost(:\d+)?\//i,
  /^https?:\/\/127\.0\.0\.1(:\d+)?\//i,
  /^\/tmp\//i,
  /^\/private\/var\//i,
  /^\/var\/mobile\//i,
]

/** 是否为"未上传到云端"的本地临时媒体地址 */
function isLocalMediaUrl(url) {
  if (typeof url !== 'string') return false
  const s = url.trim()
  if (!s) return false
  if (LOCAL_MEDIA_PATTERNS.some((re) => re.test(s))) return true
  // 单个 / 开头的绝对路径（排除 //domain 协议相对 URL）——本地文件系统路径
  if (/^\/(?!\/)/.test(s)) return true
  return false
}

/** 从 images[] + audio.url 里找出未上传的本地路径 */
function findLocalMedia(images, audio) {
  const urls = Array.isArray(images) ? images.slice() : []
  if (audio && audio.url) urls.push(audio.url)
  return urls.filter(isLocalMediaUrl)
}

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

/**
 * 按「业务 id」更新文档
 *
 * ⚠️ 这是最容易踩的坑：集合的对外主键是 id 字段（p1001 / y4001 / f5005），
 *    而 _id 是云数据库自动生成的主键（随机串）。直接 doc(业务id) 命中不了任何文档，
 *    计数类更新会静默失效（点赞数永远不变），且不报错，极难排查。
 *
 * 兼容两种来源：
 *  - 云端读出来的文档：既有 id 字段也有 _id
 *  - mock 回落 / 早期写入的：可能只有其中一个
 * 先按 id 更新，命中 0 条再退回 _id。
 *
 * @param {string} collection 集合名
 * @param {string} id 业务 id
 * @param {object} data 更新内容
 * @param {string} [ownerField] 校验归属的字段名（'authorId' / 'openid'），传了才按作者限制
 * @param {string} [openid] 当前用户 openid，配合 ownerField 使用
 * @returns {Promise<{updated:number, via:string}>} via: id | _id | miss
 */
async function updateDoc(collection, id, data, ownerField, openid) {
  if (!id) return { updated: 0, via: 'miss' }
  const variants =
    ownerField && openid
      ? [{ id, [ownerField]: openid }, { _id: id, [ownerField]: openid }]
      : [{ id }, { _id: id }]
  for (let i = 0; i < variants.length; i++) {
    try {
      const r = await db.collection(collection).where(variants[i]).update({ data })
      const n = (r && r.stats && r.stats.updated) || 0
      if (n) return { updated: n, via: i === 0 ? 'id' : '_id' }
    } catch (e) {
      console.warn(`[contentWrite] updateDoc ${collection}.${id} 第 ${i + 1} 次失败:`, (e && e.message) || e)
    }
  }
  return { updated: 0, via: 'miss' }
}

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

  // 云写入闸：本地临时路径不能当已上传媒体用
  const localMedia = findLocalMedia(images, p.audio)
  if (localMedia.length && MEDIA_GUARD_MODE === 'reject') {
    return {
      ok: false,
      code: 400,
      message: '图片/音频仍是本地临时文件，未上传到云端。请先开启真实对象存储（USE_UPLOAD），或改用纯文字发布。',
    }
  }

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
    // 无媒体且文本已过审 → 直接 pass；有媒体 → 等 mediaCheckAsync 回调。
    // 本地临时媒体（演示放行）一律 review：脏数据绝不进公开列表。
    auditStatus:
      sec.error || localMedia.length ? 'review' : hasMedia ? 'pending' : 'pass',
    createdAt: now(),
    updatedAt: now(),
  })

  await ensure('posts')
  // 业务 id 要自带一个：列表 / 详情都按 id 取，不能把云内部 _id 当业务 id 传出去
  const bizId = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  const addRes = await db.collection('posts').add({ data: Object.assign({ id: bizId }, doc) })
  // 工分：发布内容 +10（附加功能，失败不影响发帖）
  await awardPoints(openid, 'post', bizId)
  // 返回的 id 必须是业务 id（列表/详情都按 id 取），而不是云内部 _id
  return { ok: true, id: bizId, _id: addRes._id, post: Object.assign({ id: bizId }, doc) }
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

  // 云写入闸：编辑时若带入本地临时媒体，同样拦截
  const localMedia = findLocalMedia(patch.images, patch.audio)
  if (localMedia.length && MEDIA_GUARD_MODE === 'reject') {
    return {
      ok: false,
      code: 400,
      message: '图片/音频仍是本地临时文件，未上传到云端。请先开启真实对象存储（USE_UPLOAD）。',
    }
  }

  if (patch.title !== undefined || patch.content !== undefined) {
    const sec = await auditText(`${patch.title || ''}\n${patch.content || ''}`, openid)
    if (sec.risky) return { ok: false, code: 403, message: sec.reason }
    if (sec.error && FAIL_MODE === 'block') return { ok: false, code: 503, message: sec.reason }
  }

  const auditPatch = Object.assign({}, patch, { updatedAt: now() })
  // 内容发生变更必须重新进入审核；审核服务异常时也不得沿用旧的 pass 状态。
  auditPatch.auditStatus = 'review'
  const res = await updateDoc('posts', id, auditPatch, 'authorId', openid)
  if (!res.updated) {
    return { ok: false, code: 403, message: '帖子不存在或无权修改' }
  }
  return { ok: true, id }
}

/* 广场入池口径：与 REST 版 backend/routes/posts.js 完全一致（任一指标 ≥10，非加权）。
 * 这里只读不写——入池规则的常量/判定函数仍以 REST 版为准，云函数只是把同样的结论
 * 回填给前端，避免前端拿到 undefined（likes 显示 0、!isInPlaza 恒真 → 误删广场帖）。 */
const PLAZA_THRESHOLD = 10
const qualifyPlaza = (p) =>
  (p.likes || 0) >= PLAZA_THRESHOLD ||
  (p.shares || 0) >= PLAZA_THRESHOLD ||
  (p.views || 0) >= PLAZA_THRESHOLD

/**
 * 读回文档最新计数，并算出广场入池状态，供 toggleLike 回填。
 * 云数据库 update(inc) 不返回更新后的值，必须回读；读不到时安全降级为 0/false，
 * 不阻断点赞主流程（计数已写入）。
 * @returns {Promise<{likes:number, isInPlaza:boolean}>} likes 恒为 countField 的最新值
 */
async function readCountsAndPlaza(collection, id, countField) {
  let doc = null
  let via = 'id'
  for (const key of ['id', '_id']) {
    try {
      const r = await db.collection(collection).where({ [key]: id }).limit(1).get()
      if (r.data && r.data.length) {
        doc = r.data[0]
        via = key
        break
      }
    } catch (e) {
      console.warn(`[contentWrite] 回读 ${collection}.${id} 计数失败(${key}):`, (e && e.message) || e)
    }
  }
  const likes = Math.max(0, Number(doc && doc[countField]) || 0)
  // yards 没有 shares/views/广场概念，仅 posts 需要真实入池判定；其余集合给 false 不影响。
  const isInPlaza =
    collection === 'posts'
      ? qualifyPlaza({
          likes: Math.max(0, Number(doc && doc.likes) || 0),
          shares: Math.max(0, Number(doc && doc.shares) || 0),
          views: Math.max(0, Number(doc && doc.views) || 0),
        })
      : false
  return { likes, isInPlaza, via }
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
    const u = await updateDoc(collection, id, { [countField]: _.inc(-1) })
    const c = await readCountsAndPlaza(collection, id, countField)
    return { ok: true, liked: false, updated: u.updated, via: u.via, likes: c.likes, isInPlaza: c.isInPlaza }
  }
  await db.collection(collection + '_likes').add({
    data: { _id: likeId, openid, targetId: id, createdAt: now() },
  })
  const u = await updateDoc(collection, id, { [countField]: _.inc(1) })
  const c = await readCountsAndPlaza(collection, id, countField)
  return { ok: true, liked: true, updated: u.updated, via: u.via, likes: c.likes, isInPlaza: c.isInPlaza }
}

async function addComment(collection, id, content, openid, author) {
  const text = String(content || '').trim()
  if (!text) return { ok: false, code: 400, message: '评论内容不能为空' }

  const sec = await auditText(text, openid)
  if (sec.risky) return { ok: false, code: 403, message: sec.reason }
  if (sec.error && FAIL_MODE === 'block') return { ok: false, code: 503, message: sec.reason }

  // ⚠️ 作者信息必须由服务端按 openid 查 users 集合，不能直接用前端入参：
  // 前端只传 { id, content }，旧逻辑把 authorName 写成「耕读者」、头像写成空串，
  // 展示层再怎么做字段兼容也拿不到真实昵称头像。
  const profile = await resolveAuthor(openid, author || {})

  await ensure(collection + '_comments')
  const comment = {
    openid,
    targetId: id,
    // 双写两套字段：云端原口径 authorName/authorAvatar + 展示层口径 userName/avatar，
    // 兼容 mock 与云端的历史数据，避免任一链路漏改导致头像昵称空白。
    authorName: profile.authorName,
    authorAvatar: profile.authorAvatar,
    userName: profile.authorName,
    avatar: profile.authorAvatar,
    content: text,
    auditStatus: sec.error ? 'review' : 'pass',
    createdAt: now(),
  }
  const addRes = await db.collection(collection + '_comments').add({ data: comment })
  // posts 用 comments 计数，yards 用 commentCount —— 两个字段都补一次，
  // 命中不到时记 warn 但不让写评论失败（评论本身已经入库了）
  const c1 = await updateDoc(collection, id, { comments: _.inc(1) })
  const c2 = await updateDoc(collection, id, { commentCount: _.inc(1) })
  if (!c1.updated && !c2.updated) {
    console.warn(`[contentWrite] 评论已入库但计数未更新：${collection}.${id}`)
  }
  // 工分：发表评论 +2（附加功能，失败不影响评论；用云内部 _id 作幂等键）
  await awardPoints(openid, 'comment', addRes._id)
  return { ok: true, comment: Object.assign({ id: addRes._id }, comment) }
}

/* ------------------------------------------------------------------ *
 * 工分发放（一期·累积版）
 * ------------------------------------------------------------------ */

/**
 * 事件发放工分 —— 附加功能，任何异常都不影响发帖/评论主流程。
 * 幂等键格式与 points 云函数一致：`${type}:${openid}:${bizId}`，避免重复发放。
 * 规则：发布内容 +10 / 发表评论 +2（与 points/index.js 的 RULES 对齐）。
 */
async function awardPoints(openid, type, bizId) {
  try {
    const amount = type === 'post' ? 10 : type === 'comment' ? 2 : 0
    if (!amount || !bizId) return
    await ensure('points_ledgers')
    const idem = `${type}:${openid}:${bizId}`
    // 幂等：同一事件键只能写一次，重复写会抛错 → 直接跳过
    try {
      await db.collection('points_ledgers').add({
        data: {
          _id: idem,
          openid,
          type,
          amount,
          memo: type === 'post' ? '发布内容' : '发表评论',
          bizType: type,
          bizId: String(bizId),
          createdAt: now(),
        },
      })
    } catch (e) {
      return // 已发放过，或写入失败 —— 都不重复加
    }
    await ensure('points_accounts')
    try {
      await db.collection('points_accounts').doc(openid).update({
        data: { balance: _.inc(amount), totalEarned: _.inc(amount), updatedAt: now() },
      })
    } catch (e) {
      // 账户首次创建
      await db
        .collection('points_accounts')
        .add({
          data: {
            _id: openid,
            openid,
            balance: amount,
            totalEarned: amount,
            level: 'new',
            createdAt: now(),
            updatedAt: now(),
          },
        })
        .catch(() => {})
    }
  } catch (e) {
    console.warn('[contentWrite] 工分发放失败（不影响主业务）:', (e && e.message) || e)
  }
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
  'post.share': async (p) => {
    const u = await updateDoc('posts', String(p.id || ''), { shares: _.inc(1) })
    return { ok: true, id: p.id, via: u.via }
  },

  /* 院子 */
  'yard.like': (p, o) => toggleLike('yards', String(p.id || ''), o, 'likeCount'),
  'yard.share': async (p) => {
    const u = await updateDoc('yards', String(p.id || ''), { shareCount: _.inc(1) })
    return { ok: true, id: p.id, via: u.via }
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
    const u = await updateDoc('notifications', String(p.id || ''), { isRead: true, readAt: now() }, 'openid', o)
    return { ok: true, id: p.id, updated: u.updated, via: u.via }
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
    const settle = await updateDoc(
      'reports',
      id,
      { status: p.result, handleNote: p.note || '', handledBy: o, handledAt: now() }
    )
    return { ok: true, id, via: settle.via }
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
