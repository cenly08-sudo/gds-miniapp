/**
 * 帖子路由：列表 / 详情 / 发布 / 点赞 / 分享 / 评论
 * 一期：从 src/mock/index.js 平移过来
 */
const express = require('express')
const router = express.Router()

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

/* GET /posts?sort=new|hot&topic&keyword&plaza&authorId&page&pageSize */
router.get('/posts', (req, res) => {
  const { sort = 'new', topic, keyword, plaza, authorId, page, pageSize } = req.query
  const db = require('../db')
  let list = db.prepare('SELECT * FROM posts WHERE status = ?').all('approved')
  list = list.map((p) => ({ ...p, images: JSON.parse(p.images || '[]') }))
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
  const p = db.prepare('SELECT * FROM posts WHERE id = ?').get(id)
  if (!p) return res.status(404).json({ __error: true, code: 404, message: '帖子不存在' })
  // 浏览 +1
  db.prepare('UPDATE posts SET views = views + 1 WHERE id = ?').run(id)
  const updated = db.prepare('SELECT * FROM posts WHERE id = ?').get(id)
  res.json({
    ...updated,
    images: JSON.parse(updated.images || '[]'),
    isInPlaza: qualifyPlaza(updated),
  })
})

/* POST /posts */
router.post('/posts', (req, res) => {
  const db = require('../db')
  const userId = req.body.userId || 'u1000'
  const u = db.prepare('SELECT nickname, avatar, level_name FROM users WHERE id = ?').get(userId)
  if (!u) return res.status(400).json({ __error: true, code: 400, message: '用户不存在' })
  const now = Date.now()
  const id = 'p' + now
  const images = JSON.stringify(req.body.images || [])
  db.prepare(`INSERT INTO posts (id, user_id, author_name, author_avatar, content, title, topic_key, images, music_url, music_source, music_copyright_promise, likes, shares, views, comments, status, linked_goods_id, linked_yard_id, is_top, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 'approved', ?, ?, 0, ?)`).run(
    id, userId, u.nickname, u.avatar, req.body.content || '', req.body.title || '',
    req.body.topicKey || 'tianyuan', images,
    req.body.audio?.url || '', req.body.audio?.source || 'none', req.body.audio?.copyrightPromise ? 1 : 0,
    req.body.linkedGoods?.id || '', req.body.linkedYard?.id || '', now,
  )
  const created = db.prepare('SELECT * FROM posts WHERE id = ?').get(id)
  res.json({ ...created, images: JSON.parse(created.images || '[]'), isInPlaza: false })
})

/* POST /posts/:id/like */
router.post('/posts/:id/like', (req, res) => {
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
router.post('/posts/:id/share', (req, res) => {
  const db = require('../db')
  db.prepare('UPDATE posts SET shares = shares + 1 WHERE id = ?').run(req.params.id)
  const p = db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id)
  res.json({ id: p.id, shares: p.shares, isInPlaza: qualifyPlaza(p) })
})

/* GET /posts/:id/comments */
router.get('/posts/:id/comments', (req, res) => {
  const db = require('../db')
  const list = db.prepare('SELECT * FROM post_comments WHERE post_id = ? ORDER BY created_at ASC').all(req.params.id)
  res.json(list)
})

/* POST /posts/:id/comments */
router.post('/posts/:id/comments', (req, res) => {
  const db = require('../db')
  const userId = req.body.userId || 'u1000'
  const u = db.prepare('SELECT nickname, avatar FROM users WHERE id = ?').get(userId)
  if (!u) return res.status(400).json({ __error: true, code: 400, message: '用户不存在' })
  const id = 'c' + Date.now()
  db.prepare('INSERT INTO post_comments (id, post_id, user_id, user_name, avatar, content, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    id, req.params.id, userId, u.nickname, u.avatar, req.body.content || '', Date.now(),
  )
  db.prepare('UPDATE posts SET comments = comments + 1 WHERE id = ?').run(req.params.id)
  const c = db.prepare('SELECT * FROM post_comments WHERE id = ?').get(id)
  res.json(c)
})

module.exports = router