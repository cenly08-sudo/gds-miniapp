/**
 * 食材路由：列表 / 详情
 * 一期：浏览为主；上下架/CUD 在 mgmt/* 已就位
 */
const express = require('express')
const router = express.Router()

function paginate(list, page = 1, pageSize = 20) {
  const p = Number(page) || 1
  const size = Number(pageSize) || 20
  const start = (p - 1) * size
  const slice = list.slice(start, start + size)
  return { list: slice, page: p, pageSize: size, total: list.length, hasMore: start + size < list.length }
}

function hydrate(f) {
  return {
    ...f,
    tags: f.tags ? JSON.parse(f.tags) : [],
    images: f.images ? JSON.parse(f.images) : [],
    cert: f.cert ? JSON.parse(f.cert) : {},
    reports: f.reports ? JSON.parse(f.reports) : [],
    skus: f.skus ? JSON.parse(f.skus) : [],
    shareRebateRate: f.share_rebate_rate,
  }
}

/* GET /foods?category&keyword&page&pageSize */
router.get('/foods', (req, res) => {
  const db = require('../db')
  const { category, keyword, page, pageSize, onShelf } = req.query
  // 公开商品只允许查询上架内容；onShelf=0 仅限后台接口，不在公开路由放行。
  let list = db.prepare('SELECT * FROM foods WHERE on_shelf = 1').all()
  list = list.map(hydrate)
  if (category && category !== 'all') list = list.filter((f) => f.category === category)
  if (keyword) {
    const kw = String(keyword).trim()
    list = list.filter((f) => (f.name + (f.origin || '') + (f.desc || '')).includes(kw))
  }
  res.json(paginate(list, page, pageSize))
})

/* GET /foods/:id */
router.get('/foods/:id', (req, res) => {
  const db = require('../db')
  const f = db.prepare('SELECT * FROM foods WHERE id = ? AND on_shelf = 1').get(req.params.id)
  if (!f) return res.status(404).json({ __error: true, code: 404, message: '食材不存在或已下架' })
  res.json(hydrate(f))
})

module.exports = router