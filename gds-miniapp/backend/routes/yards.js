/**
 * 院子路由：列表 / 详情 / 点赞 / 分享 / 评论
 * 院子评论存在内存里（Mock 阶段简化；后续可加 yard_comments 表）
 */
const express = require('express')
const router = express.Router()
const { auth } = require('../middleware/auth')

function paginate(list, page = 1, pageSize = 20) {
  const p = Number(page) || 1
  const size = Number(pageSize) || 20
  const start = (p - 1) * size
  return { list: list.slice(start, start + size), page: p, pageSize: size, total: list.length, hasMore: start + size < list.length }
}

function hydrate(y) {
  return {
    ...y,
    images: y.images ? JSON.parse(y.images) : [],
    tags: y.tags ? JSON.parse(y.tags) : [],
    priceWeek: y.price_week,
    priceMonth: y.price_month,
    priceYear: y.price_year,
    onShelf: !!y.on_shelf,
  }
}

// 院子评论内存存储（重启清空；生产换 yard_comments 表）
const yardComments = {}

router.get('/yards', (req, res) => {
  const db = require('../db')
  const { type, city, page, pageSize } = req.query
  let list = db.prepare('SELECT * FROM yards WHERE on_shelf = 1').all()
  list = list.map(hydrate)
  if (type && type !== 'all') list = list.filter((y) => y.type === type)
  if (city) list = list.filter((y) => (y.city || '').includes(city))
  res.json(paginate(list, page, pageSize))
})

router.get('/yards/:id', (req, res) => {
  const db = require('../db')
  const y = db.prepare('SELECT * FROM yards WHERE id = ? AND on_shelf = 1').get(req.params.id)
  if (!y) return res.status(404).json({ __error: true, code: 404, message: '院子不存在或已下架' })
  const data = hydrate(y)
  data.commentList = yardComments[req.params.id] || []
  res.json(data)
})

router.post('/yards/:id/availability', (req, res) => {
  const db = require('../db')
  const y = db.prepare('SELECT available FROM yards WHERE id = ? AND on_shelf = 1').get(req.params.id)
  if (!y) return res.status(404).json({ __error: true, code: 404, message: '院子不存在' })
  res.json({ available: !!y.available })
})

router.post('/yards/:id/like', (req, res) => {
  res.json({ id: req.params.id, liked: true })
})

router.post('/yards/:id/share', (req, res) => {
  res.json({ id: req.params.id, shares: 1 })
})

router.get('/yards/:id/comments', (req, res) => {
  res.json(yardComments[req.params.id] || [])
})

router.post('/yards/:id/comments', auth, (req, res) => {
  const list = yardComments[req.params.id] || (yardComments[req.params.id] = [])
  const c = {
    id: 'yc' + Date.now(),
    userId: req.user.id,
    userName: req.user.nickname || '耕读者',
    avatar: req.user.avatar || '',
    content: req.body.content || '',
    createdAt: Date.now(),
  }
  list.push(c)
  res.json(c)
})

module.exports = router