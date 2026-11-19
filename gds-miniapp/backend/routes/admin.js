/**
 * admin 路由（admin 独享）
 * 对应 mock：
 *  - GET    /admin/shop-apps                 申请列表
 *  - POST   /admin/shop-apps/:id/approve     通过
 *  - POST   /admin/shop-apps/:id/reject      拒绝
 *  - GET    /admin/logs                      操作日志
 *  - GET    /admin/orders/export             订单导出（mock 元数据）
 *  - GET    /mgmt/dashboard                  看板统计
 *
 * 权限：admin 才能访问（其余 403）
 */
const express = require('express')
const router = express.Router()
const db = require('../db')
const { auth, adminOnly, requireRole } = require('../middleware/auth')
const { ok, fail } = require('../utils/response')

// adminOnly 统一在 middleware/auth.js 定义，供后台路由与 /api/security 人工复核接口共用同一份口径

// 注意：app.use('/api', this) 会让任何 /api/* 的请求先经过本 router
// 所以不在这里写 router.use(auth, checkAdmin) 这种 fall-through 中间件
// 而是把守卫分组挂到具体子路径前缀（router.use('/path', ...) 只影响 /path/*，不会 fall-through 吃其他）
router.use('/admin', auth, adminOnly)
router.use('/mgmt', auth, requireRole('admin', 'owner'))

/* ---------- 店铺申请列表 ---------- */
router.get('/admin/shop-apps', (req, res) => {
  const { status } = req.query
  let sql = 'SELECT * FROM shop_applications'
  const params = []
  if (status) { sql += ' WHERE status = ?'; params.push(status) }
  sql += ' ORDER BY created_at DESC'
  const rows = db.prepare(sql).all(...params)
  ok(res, rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    name: r.name,
    category: r.category,
    contact: r.contact,
    intro: r.intro,
    licenseUrl: r.license_url,
    status: r.status,
    rejectReason: r.reject_reason,
    createdAt: r.created_at,
  })))
})

/* ---------- 通过申请 ---------- */
router.post('/admin/shop-apps/:id/approve', (req, res) => {
  const a = db.prepare('SELECT * FROM shop_applications WHERE id = ?').get(req.params.id)
  if (!a) return fail(res, 404, '申请不存在')
  if (a.status !== 'pending') return fail(res, 409, '该申请已处理')
  const now = Date.now()
  const tx = db.transaction(() => {
    db.prepare(`UPDATE shop_applications SET status = 'approved', approved_at = ? WHERE id = ?`).run(now, a.id)
    db.prepare(`UPDATE users SET shop_status = 'open', updated_at = ? WHERE id = ?`).run(now, a.user_id)
  })
  tx()
  pushLog(req.user, '审核通过店铺申请', a.name)
  ok(res, db.prepare('SELECT * FROM shop_applications WHERE id = ?').get(a.id))
})

/* ---------- 拒绝申请 ---------- */
router.post('/admin/shop-apps/:id/reject', (req, res) => {
  const a = db.prepare('SELECT * FROM shop_applications WHERE id = ?').get(req.params.id)
  if (!a) return fail(res, 404, '申请不存在')
  if (a.status !== 'pending') return fail(res, 409, '该申请已处理')
  const reason = (req.body && req.body.reason) || '资质不符'
  const now = Date.now()
  const tx = db.transaction(() => {
    db.prepare(`UPDATE shop_applications SET status = 'rejected', reject_reason = ?, rejected_at = ? WHERE id = ?`).run(reason, now, a.id)
    db.prepare(`UPDATE users SET shop_status = 'rejected', updated_at = ? WHERE id = ?`).run(now, a.user_id)
  })
  tx()
  pushLog(req.user, '拒绝店铺申请', a.name)
  ok(res, db.prepare('SELECT * FROM shop_applications WHERE id = ?').get(a.id))
})

/* ---------- 操作日志 ---------- */
router.get('/admin/logs', (req, res) => {
  const rows = db.prepare('SELECT * FROM admin_logs ORDER BY created_at DESC LIMIT 200').all()
  ok(res, rows.map((r) => ({
    id: r.id,
    actor: r.actor_id,
    actorName: r.actor_name,
    action: r.action,
    target: r.target,
    createdAt: r.created_at,
  })))
})

/* ---------- 订单导出（mock 元数据） ---------- */
router.get('/admin/orders/export', (req, res) => {
  const { range } = req.query
  const count = db.prepare('SELECT COUNT(*) AS c FROM orders').get().c
  pushLog(req.user, '导出订单数据', range || 'all')
  ok(res, {
    url: '',
    filename: `耕读社订单_${range || 'all'}_${new Date().toISOString().slice(0, 10)}.xlsx`,
    count,
    generatedAt: Date.now(),
    note: 'P0 阶段：返回元数据；接云开发后可换成「xlsx 文件直传 CDN 返回下载 URL」',
  })
})

/* ---------- 看板统计 ---------- */
router.get('/mgmt/dashboard', (req, res) => {
  const stats = {
    posts: db.prepare('SELECT COUNT(*) AS c FROM posts').get().c,
    yards: db.prepare('SELECT COUNT(*) AS c FROM yards').get().c,
    goods: db.prepare('SELECT COUNT(*) AS c FROM foods').get().c,
    orders: db.prepare('SELECT COUNT(*) AS c FROM orders').get().c,
    bookings: db.prepare('SELECT COUNT(*) AS c FROM bookings').get().c,
    gmv: db.prepare(`SELECT COALESCE(SUM(total_amount), 0) AS s FROM orders WHERE status != 'closed'`).get().s,
    pendingOrders: db.prepare(`SELECT COUNT(*) AS c FROM orders WHERE status = 'paid'`).get().c,
    pendingBookings: db.prepare(`SELECT COUNT(*) AS c FROM bookings WHERE status = 'pending'`).get().c,
    pendingPosts: db.prepare(`SELECT COUNT(*) AS c FROM posts WHERE status = 'pending'`).get().c,
    pendingShopApps: db.prepare(`SELECT COUNT(*) AS c FROM shop_applications WHERE status = 'pending'`).get().c,
  }
  ok(res, stats)
})

/* ---------- 后台订单列表（按角色过滤） ---------- */
router.get('/mgmt/orders', (req, res) => {
  const { status, scope } = req.query
  let sql = 'SELECT * FROM orders WHERE 1=1'
  const params = []
  if (req.user.role !== 'admin') {
    sql += ' AND owner_id = ?'
    params.push(req.user.id)
  } else if (scope === 'self') {
    sql += ' AND owner_id = ?'
    params.push(req.user.id)
  }
  if (status) {
    sql += ' AND status = ?'
    params.push(status)
  }
  sql += ' ORDER BY created_at DESC'
  const rows = db.prepare(sql).all(...params)
  const list = rows.map((o) => {
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id)
    return toOrderDTO(o, items)
  })
  ok(res, list)
})

/* ---------- 后台发货 ---------- */
router.post('/mgmt/orders/:id/ship', (req, res) => {
  const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)
  if (!o) return fail(res, 404, '订单不存在')
  if (req.user.role !== 'admin' && o.owner_id !== req.user.id) return fail(res, 403, '无权操作他人店铺订单')
  if (o.status !== 'paid') return fail(res, 409, '仅「待发货」订单可发货')
  const { expressCompany, expressNo } = req.body || {}
  const now = Date.now()
  const no = expressNo || ('SF' + Math.floor(100000000 + Math.random() * 899999999))
  db.prepare(`
    UPDATE orders SET status = 'shipped', shipped_at = ?, express_company = ?, express_no = ?, updated_at = ? WHERE id = ?
  `).run(now, expressCompany || '顺丰速运', no, now, o.id)
  pushLog(req.user, '发货', o.order_no)
  ok(res, db.prepare('SELECT * FROM orders WHERE id = ?').get(o.id))
})

/* ---------- 后台代客确认收货 ---------- */
router.post('/mgmt/orders/:id/confirm-receive', (req, res) => {
  const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)
  if (!o) return fail(res, 404, '订单不存在')
  if (req.user.role !== 'admin' && o.owner_id !== req.user.id) return fail(res, 403, '无权操作他人店铺订单')
  if (o.status !== 'shipped') return fail(res, 409, '订单尚未发货')
  const now = Date.now()
  db.prepare(`UPDATE orders SET status = 'done', done_at = ?, updated_at = ? WHERE id = ?`).run(now, now, o.id)
  pushLog(req.user, '确认收货', o.order_no)
  ok(res, db.prepare('SELECT * FROM orders WHERE id = ?').get(o.id))
})

/* ---------- 后台关闭订单（仅未支付） ---------- */
router.post('/mgmt/orders/:id/close', (req, res) => {
  const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)
  if (!o) return fail(res, 404, '订单不存在')
  if (req.user.role !== 'admin' && o.owner_id !== req.user.id) return fail(res, 403, '无权操作他人店铺订单')
  if (o.status !== 'unpaid') return fail(res, 409, '仅「待支付」订单可关闭')
  const now = Date.now()
  db.prepare(`UPDATE orders SET status = 'closed', closed_at = ?, updated_at = ? WHERE id = ?`).run(now, now, o.id)
  pushLog(req.user, '关闭订单', o.order_no)
  ok(res, db.prepare('SELECT * FROM orders WHERE id = ?').get(o.id))
})

/* ---------- 内部工具 ---------- */
function pushLog(user, action, target) {
  db.prepare(`
    INSERT INTO admin_logs (id, actor_id, actor_name, action, target, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run('l' + Date.now() + Math.floor(Math.random() * 1000), user.id, user.nickname, action, target || '', Date.now())
}

function safeJSON(s, fallback) {
  try { return JSON.parse(s) } catch (e) { return fallback }
}

function toOrderDTO(o, items) {
  return {
    id: o.id, orderNo: o.order_no, userId: o.user_id, ownerId: o.owner_id,
    inviterId: o.inviter_id, totalAmount: o.total_amount, shareRebateAmount: o.share_rebate_amount,
    address: safeJSON(o.address, {}), remark: o.remark, payMethod: o.pay_method,
    status: o.status, expressCompany: o.express_company, expressNo: o.express_no,
    paidAt: o.paid_at, shippedAt: o.shipped_at, doneAt: o.done_at, closedAt: o.closed_at,
    createdAt: o.created_at,
    items: (items || []).map((it) => ({
      foodId: it.food_id, name: it.name, image: it.image,
      skuId: it.sku_id, skuName: it.sku_name,
      price: it.price, qty: it.qty, subtotal: it.subtotal, shareRebate: it.share_rebate,
    })),
  }
}

module.exports = router
