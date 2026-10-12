/**
 * 预定路由：创建 / 查询当前用户预定列表
 * 一期线下收款：创建预定默认 pending，不走支付；二期接入 wx.requestPayment
 */
const express = require('express')
const router = express.Router()

/* POST /bookings */
router.post('/bookings', (req, res) => {
  const db = require('../db')
  const id = 'b' + Date.now()
  const { yardId, yardName, cover, ownerId, period, startDate, months, guestName, guestPhone, remark, amount, userId } = req.body
  if (!yardId || !guestName) return res.status(400).json({ code: 400, message: '参数不完整' })
  db.prepare(`INSERT INTO bookings (id, yard_id, yard_name, cover, owner_id, period, start_date, months, guest_name, guest_phone, remark, amount, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`).run(
    id, yardId, yardName || '', cover || '', ownerId || '', period || 'month', startDate || '', Number(months) || 1,
    guestName, guestPhone || '', remark || '', Number(amount) || 0, Date.now(),
  )
  const created = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id)
  res.json(created)
})

/* GET /bookings?userId */
router.get('/bookings', (req, res) => {
  const db = require('../db')
  const userId = req.query.userId
  if (!userId) return res.status(400).json({ __error: true, code: 400, message: 'userId 必填' })
  // 一期：从 user 信息表读取该用户的预定，owner_id 反查
  // 简化：返所有 booking（按 owner_id 不变的话）；后续按 user_id 加
  const list = db.prepare('SELECT * FROM bookings ORDER BY created_at DESC').all()
  res.json(list)
})

module.exports = router