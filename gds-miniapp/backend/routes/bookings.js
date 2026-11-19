/**
 * 预定路由：创建 / 查询当前用户预定列表
 * 一期线下收款：创建预定默认 pending，不走支付；二期接入 wx.requestPayment
 */
const express = require('express')
const router = express.Router()
const { auth } = require('../middleware/auth')

/* POST /bookings */
router.post('/bookings', auth, (req, res) => {
  const db = require('../db')
  const id = 'b' + Date.now()
  const { yardId, yardName, cover, ownerId, period, startDate, months, guestName, guestPhone, remark, amount } = req.body
  if (!yardId || !guestName) return res.status(400).json({ code: 400, message: '参数不完整' })
  const yard = db.prepare('SELECT * FROM yards WHERE id = ? AND on_shelf = 1 AND available = 1').get(yardId)
  if (!yard) return res.status(404).json({ code: 404, message: '院子不存在或当前不可预定' })
  const effectiveOwnerId = yard.owner_id || ''
  const normalizedPeriod = period === 'week' ? 'week' : period === 'year' ? 'year' : 'month'
  const periods = normalizedPeriod === 'week' ? 1 : Math.max(1, Math.min(normalizedPeriod === 'year' ? 5 : 24, Math.round(Number(months) || 1)))
  const unitPrice = normalizedPeriod === 'week' ? yard.price_week : normalizedPeriod === 'year' ? yard.price_year : yard.price_month
  const computedAmount = Math.round((Number(unitPrice) || 0) * periods)
  db.prepare(`INSERT INTO bookings (id, user_id, yard_id, yard_name, cover, owner_id, period, start_date, months, guest_name, guest_phone, remark, amount, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`).run(
    id, req.user.id, yardId, yard.name || '', yard.cover || '', effectiveOwnerId, normalizedPeriod, startDate || '', periods,
    guestName, guestPhone || '', remark || '', computedAmount, Date.now(),
  )
  const created = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id)
  res.json(created)
})

/* GET /bookings（仅返回当前用户自己的预定；owner 可查看自己院子的预定，admin 查看全部） */
router.get('/bookings', auth, (req, res) => {
  const db = require('../db')
  const status = req.query.status
  let sql = 'SELECT * FROM bookings WHERE (user_id = ?'
  const params = [req.user.id]
  if (req.user.role === 'owner') {
    sql += ' OR owner_id = ?'
    params.push(req.user.id)
  }
  sql += ')'
  if (req.user.role === 'admin') {
    sql = 'SELECT * FROM bookings WHERE 1=1'
    params.length = 0
  }
  if (status) {
    sql += ' AND status = ?'
    params.push(status)
  }
  sql += ' ORDER BY created_at DESC'
  const list = db.prepare(sql).all(...params)
  res.json(list)
})

module.exports = router