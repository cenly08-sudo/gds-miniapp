/**
 * 帖子路由：列表 / 详情 / 发布 / 点赞 / 分享 / 评论
 * 一期：从 src/mock/index.js 平移过来
 */
const express = require('express')
const router = express.Router()
const { hydratePost } = require('../utils/post')
const mediaCheck = require('../utils/media-check')
const { verify } = require('../utils/jwt')
const { auth } = require('../middleware/auth')

const PLAZA_THRESHOLD = 10
const heatOf = (p) => (p.views || 0) + (p.likes || 0) * 2 + (p.shares || 0) * 3
const qualifyPlaza = (p) => (p.likes || 0) >= PLAZA_THRESHOLD || (p.shares || 0) >= PLAZA_THRESHOLD || (p.views || 0) >= PLAZA_THRESHOLD

function paginate(list, page = 1, pageSize = 10) {
  const p = Number(page) || 1
  const size = Number(pageSize) || 10
  const start = (p - 1) * size
  const slice = list.slice(start, start + size)
  return { list: slice, page: p, pageSize: size, total: list.length, hasMore: start + size < list.length }
}

/**
 * 不强制登录地取 viewer：feed / 评论列表是公开接口，但登录用户应看到「已屏蔽用户」被过滤后的内容。
 * 仅当请求带有效 token 时才个性化过滤；无 token 或 token 非法则不过滤（公开兜底）。
 */
function getViewerId(req) {
  const h = req.headers.authorization || ''
  const t = h.replace(/^Bearer\s+/i, '').trim()
  if (!t) return null
  try {
    const p = verify(t)
    return p && p.id ? p.id : null
  } catch (e) {
    return null
  }
}

/** 当前 viewer 屏蔽的用户 id 集合（未登录返回空集） */
function blockedIdsOf(viewerId) {
  if (!viewerId) return new Set()
  const db = require('../db')
  const rows = db.prepare('SELECT blocked_id FROM block_lists WHERE blocker_id = ?').all(viewerId)
  return new Set(rows.map((r) => r.blocked_id))
}

/* GET /posts?sort=new|hot&topic&keyword&plaza&authorId&page&pageSize */
router.get('/posts', (req, res) => {
  const { sort = 'new', topic, keyword, plaza, authorId, page, pageSize } = req.query
  const db = require('../db')
  const blocked = blockedIdsOf(getViewerId(req))
  let list = db.prepare('SELECT * FROM posts WHERE status = ?').all('approved')
  list = list.filter((p) => !blocked.has(p.user_id)) // 过滤被屏蔽作者
  list = list.map(hydratePost)
  if (plaza === '1' || plaza === 'true') list = list.filter(qualifyPlaza)
  if (topic && topic !== 'all') list = list.filter((p) => p.topic_key === topic)
  if (authorId) list = list.filter((p) => p.user_id === authorId)
  if (keyword) {
    const kw = String(keyword).trim()
    list = list.filter((p) => (p.title + p.content).includes(kw))
  }
  list = list.map((p) => ({ ...p, isInPlaza: qualifyPlaza(p) }))
  list.sort((a, b) => (sort === 'hot' ? heatOf(b) - heatOf(a) : b.created_at - a.created_at))
  res.json(paginate(list, page, pageSize))
})

/* GET /posts/:id */
router.get('/posts/:id', (req, res) => {
  const db = require('../db')
  const id = req.params.id
  const viewerId = getViewerId(req)
  const p = db.prepare('SELECT * FROM posts WHERE id = ?').get(id)
  if (!p) return res.status(404).json({ __error: true, code: 404, message: '帖子不存在' })
  if (p.status !== 'approved' && p.user_id !== viewerId) {
    return res.status(404).json({ __error: true, code: 404, message: '帖子不存在或尚未公开' })
  }
  // 浏览 +1
  db.prepare('UPDATE posts SET views = views + 1 WHERE id = ?').run(id)
  const updated = db.prepare('SELECT * FROM posts WHERE id = ?').get(id)
  res.json({
    ...hydratePost(updated),
    isInPlaza: qualifyPlaza(updated),
  })
})

/* POST /posts */
router.post('/posts', auth, async (req, res) => {
  const db = require('../db')
  const userId = req.user.id
  const u = db.prepare('SELECT nickname, avatar, level_name FROM users WHERE id = ?').get(userId)
  if (!u) return res.status(400).json({ __error: true, code: 400, message: '用户不存在' })

  // gap1：服务端文本审核兜底（msgSecCheck，fail-closed）
  // 前端已经拦过一次，这里再拦一道 —— 前端可被绕过，服务端这道是硬关卡
  const postText = `${req.body.title || ''}\n${req.body.content || ''}`.trim()
  if (postText) {
    const chk = await mediaCheck.submitTextCheck({
      content: postText,
      openid: req.body.openid || process.env.DEFAULT_OPENID || '',
      scene: mediaCheck.SCENE.forum,
    })
    if (!chk.pass) {
      if (chk.error) {
        return res.status(503).json({ __error: true, code: 503, message: '内容安全服务暂时不可用，请稍后重试' })
      }
      return res.status(422).json({ __error: true, code: 422, message: `内容未通过安全审核${chk.labelText ? '：' + chk.labelText : ''}` })
    }
  }

  const now = Date.now()
  const id = 'p' + now
  const images = JSON.stringify(req.body.images || [])
  db.prepare(`INSERT INTO posts (id, user_id, author_name, author_avatar, content, title, topic_key, images, music_url, music_source, music_copyright_promise, likes, shares, views, comments, status, linked_goods_id, linked_yard_id, is_top, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 'pending', ?, ?, 0, ?)`).run(
    id, userId, u.nickname, u.avatar, req.body.content || '', req.body.title || '',
    req.body.topicKey || 'tianyuan', images,
    req.body.audio?.url || '', req.body.audio?.source || 'none', req.body.audio?.copyrightPromise ? 1 : 0,
    req.body.linkedGoods?.id || '', req.body.linkedYard?.id || '', now,
  )
  const created = db.prepare('SELECT * FROM posts WHERE id = ?').get(id)
  res.json({ ...created, images: JSON.parse(created.images || '[]'), isInPlaza: false })
})

/* POST /posts/:id/like */
router.post('/posts/:id/like', auth, (req, res) => {
  const db = require('../db')
  const p = db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id)
  if (!p) return res.status(404).json({ __error: true, code: 404, message: '帖子不存在' })
  const liked = req.body.liked === undefined ? !(p.liked) : !!req.body.liked
  db.prepare('UPDATE posts SET likes = likes + ? WHERE id = ?').run(liked ? 1 : -1, p.id)
  const updated = db.prepare('SELECT likes FROM posts WHERE id = ?').get(p.id)
  if (updated.likes < 0) {
    db.prepare('UPDATE posts SET likes = 0 WHERE id = ?').run(p.id)
  }
  const final = db.prepare('SELECT likes FROM posts WHERE id = ?').get(p.id)
  res.json({ id: p.id, liked, likes: final.likes, isInPlaza: qualifyPlaza({ ...p, likes: final.likes }) })
})

/* POST /posts/:id/share */
router.post('/posts/:id/share', auth, (req, res) => {
  const db = require('../db')
  db.prepare('UPDATE posts SET shares = shares + 1 WHERE id = ?').run(req.params.id)
  const p = db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id)
  res.json({ id: p.id, shares: p.shares, isInPlaza: qualifyPlaza(p) })
})

/* GET /posts/:id/comments */
router.get('/posts/:id/comments', (req, res) => {
  const db = require('../db')
  const blocked = blockedIdsOf(getViewerId(req))
  const list = db.prepare('SELECT * FROM post_comments WHERE post_id = ? ORDER BY created_at ASC').all(req.params.id)
  res.json(list.filter((c) => !blocked.has(c.user_id))) // 过滤被屏蔽用户的评论
})

/* POST /posts/:id/comments */
router.post('/posts/:id/comments', auth, async (req, res) => {
  const db = require('../db')
  const post = db.prepare("SELECT id, status FROM posts WHERE id = ?").get(req.params.id)
  if (!post || post.status !== 'approved') return res.status(404).json({ __error: true, code: 404, message: '帖子不存在或尚未公开' })
  const userId = req.user.id
  const u = db.prepare('SELECT nickname, avatar FROM users WHERE id = ?').get(userId)
  if (!u) return res.status(400).json({ __error: true, code: 400, message: '用户不存在' })

  // gap1：评论文本服务端审核兜底
  const cText = (req.body.content || '').trim()
  if (cText) {
    const chk = await mediaCheck.submitTextCheck({
      content: cText,
      openid: req.body.openid || process.env.DEFAULT_OPENID || '',
      scene: mediaCheck.SCENE.comment,
    })
    if (!chk.pass) {
      if (chk.error) {
        return res.status(503).json({ __error: true, code: 503, message: '内容安全服务暂时不可用，请稍后重试' })
      }
      return res.status(422).json({ __error: true, code: 422, message: `评论未通过安全审核${chk.labelText ? '：' + chk.labelText : ''}` })
    }
  }

  const id = 'c' + Date.now()
  db.prepare('INSERT INTO post_comments (id, post_id, user_id, user_name, avatar, content, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    id, req.params.id, userId, u.nickname, u.avatar, req.body.content || '', Date.now(),
  )
  db.prepare('UPDATE posts SET comments = comments + 1 WHERE id = ?').run(req.params.id)
  const c = db.prepare('SELECT * FROM post_comments WHERE id = ?').get(id)
  res.json(c)
})

module.exports = router