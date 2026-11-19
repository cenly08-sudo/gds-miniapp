/**
 * 订单路由
 * 对应 mock：
 *  - POST /orders               创建订单
 *  - GET  /orders               列表（按 status 过滤）
 *  - GET  /orders/:id           详情
 *  - POST /orders/:id/pay       支付
 *  - POST /orders/:id/cancel    取消
 *  - POST /orders/:id/confirm-receive  确认收货
 *
 * 关键逻辑（与 mock 一致）：
 *  1. 创建订单时按 food.createdBy 算 ownerId
 *  2. 支付成功时按 inviterId 把 share_rebate 写入 inviter 的 wallet_ledger
 *  3. 邀请人 = 当前用户的 inviter_id（一次性绑定）
 */
const express = require('express')
const router = express.Router()
const db = require('../db')
const { auth } = require('../middleware/auth')
const { ok, fail } = require('../utils/response')

const RATIO = Number(process.env.SHARE_REBATE_RATIO || 0.3)

/* ---------- 列表 ---------- */
router.get('/orders', auth, (req, res) => {
  const { status, scope } = req.query
  let sql = 'SELECT * FROM orders WHERE user_id = ?'
  const params = [req.user.id]
  if (scope === 'self') {
    if (req.user.role !== 'admin' && req.user.role !== 'owner') return fail(res, 403, '无权查看店铺订单')
    sql = 'SELECT * FROM orders WHERE owner_id = ?'
    params.length = 0
    params.push(req.user.id)
  }
  if (status) {
    sql += ' AND status = ?'
    params.push(status)
  }
  sql += ' ORDER BY created_at DESC'
  if (scope === 'all' && req.user.role !== 'admin') return fail(res, 403, '无权查看全部订单')
  const rows = db.prepare(sql).all(...params)
  const list = rows.map((o) => {
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id)
    return toOrderDTO(o, items)
  })
  ok(res, list)
})

/* ---------- 详情 ---------- */
router.get('/orders/:id', auth, (req, res) => {
  const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)
  if (!o) return fail(res, 404, '订单不存在')
  if (!canAccessOrder(req.user, o)) return fail(res, 403, '无权查看他人订单')
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id)
  ok(res, toOrderDTO(o, items))
})

/* ---------- 创建订单（含分享奖励计算） ---------- */
router.post('/orders', auth, (req, res) => {
  const { items = [], address, remark, payMethod, inviterId } = req.body || {}
  if (!items.length) return fail(res, 400, '订单中没有商品')

  // 商品查表（演示：直接读 foods，真实环境接 foods 表）
  const orderId = 'o' + Date.now()
  const orderNo = 'GD' + Date.now()
  const now = Date.now()
  const userId = req.user.id

  // 第一件商品的 createdBy 决定 ownerId
  const firstFood = db.prepare('SELECT * FROM foods WHERE id = ?').get(items[0].foodId)
  const ownerId = firstFood ? (firstFood.created_by || userId) : userId

  // 一次性绑定推荐人
  if (inviterId && !req.user.inviterId) {
    db.prepare('UPDATE users SET inviter_id = ? WHERE id = ?').run(inviterId, userId)
    req.user.inviterId = inviterId
  }
  const effectiveInviter = req.user.inviterId || inviterId || ''

  // 计算明细
  const itemRows = []
  let totalAmount = 0
  let totalShareRebate = 0
  for (const it of items) {
    const f = firstFood && firstFood.id === it.foodId ? firstFood : db.prepare('SELECT * FROM foods WHERE id = ?').get(it.foodId)
    if (!f) continue
    const sku = JSON.parse(f.skus || '[]').find((s) => s.id === it.skuId)
    const price = sku ? sku.price : f.price
    const qty = Math.max(1, Number(it.qty) || 1)
    const subtotal = price * qty
    const shareRebate = (f.share_rebate_rate && f.share_rebate_rate > 0)
      ? Math.floor(subtotal * f.share_rebate_rate * RATIO)
      : 0
    totalAmount += subtotal
    totalShareRebate += shareRebate
    itemRows.push({
      order_id: orderId, food_id: f.id, name: f.name,
      image: (JSON.parse(f.images || '[]')[0] || ''),
      sku_id: it.skuId || '', sku_name: sku ? sku.name : '',
      price, qty, subtotal, share_rebate: shareRebate,
    })
  }

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO orders (id, order_no, user_id, owner_id, inviter_id, total_amount, share_rebate_amount,
        address, remark, pay_method, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unpaid', ?, ?)
    `).run(orderId, orderNo, userId, ownerId, effectiveInviter, totalAmount, totalShareRebate,
      JSON.stringify(address || {}), remark || '', payMethod || 'wechat', now, now)
    const ins = db.prepare(`
      INSERT INTO order_items (order_id, food_id, name, image, sku_id, sku_name, price, qty, subtotal, share_rebate)
      VALUES (@order_id, @food_id, @name, @image, @sku_id, @sku_name, @price, @qty, @subtotal, @share_rebate)
    `)
    for (const r of itemRows) ins.run(r)
  })
  tx()

  const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)
  const its = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId)
  ok(res, toOrderDTO(o, its))
})

/* ---------- 支付（mock：直接 unpaid→paid；真实环境接 wx.requestPayment 后端代理） ---------- */
router.post('/orders/:id/pay', auth, (req, res) => {
  const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)
  if (!o) return fail(res, 404, '订单不存在')
  if (o.user_id !== req.user.id) return fail(res, 403, '只能支付自己的订单')
  if (o.status !== 'unpaid') return fail(res, 409, '订单状态异常，无法支付')
  const now = Date.now()

  const tx = db.transaction(() => {
    db.prepare(`UPDATE orders SET status = 'paid', paid_at = ?, updated_at = ? WHERE id = ?`).run(now, now, o.id)
    // 写入分享奖励
    if (o.share_rebate_amount > 0 && o.inviter_id) {
      const inviter = db.prepare('SELECT * FROM users WHERE id = ?').get(o.inviter_id)
      if (inviter) {
        db.prepare(`
          INSERT INTO wallet_ledger (id, user_id, type, amount, before_balance, after_balance, memo, ref_order_id, created_at)
          VALUES (?, ?, 'reward', ?, ?, ?, ?, ?, ?)
        `).run('wl' + now, inviter.id, o.share_rebate_amount, inviter.wallet_pending,
          inviter.wallet_pending + o.share_rebate_amount, `订单 ${o.order_no} 分享奖励`, o.id, now)
        db.prepare(`
          UPDATE users SET wallet_pending = wallet_pending + ?, wallet_total = wallet_total + ?, updated_at = ? WHERE id = ?
        `).run(o.share_rebate_amount, o.share_rebate_amount, now, inviter.id)
      }
    }
  })
  tx()
  pushLog(req.user, '支付订单', o.order_no)
  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(o.id)
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id)
  ok(res, toOrderDTO(updated, items))
})

/* ---------- 取消（unpaid → closed） ---------- */
router.post('/orders/:id/cancel', auth, (req, res) => {
  const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)
  if (!o) return fail(res, 404, '订单不存在')
  if (o.user_id !== req.user.id) return fail(res, 403, '只能取消自己的订单')
  if (o.status !== 'unpaid') return fail(res, 409, '该订单当前不可取消')
  const now = Date.now()
  db.prepare(`UPDATE orders SET status = 'closed', closed_at = ?, updated_at = ? WHERE id = ?`).run(now, now, o.id)
  pushLog(req.user, '取消订单', o.order_no)
  ok(res, toOrderDTO(db.prepare('SELECT * FROM orders WHERE id = ?').get(o.id)))
})

/* ---------- 确认收货（shipped → done） ---------- */
router.post('/orders/:id/confirm-receive', auth, (req, res) => {
  const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)
  if (!o) return fail(res, 404, '订单不存在')
  if (o.user_id !== req.user.id) return fail(res, 403, '只能确认自己的订单')
  if (o.status !== 'shipped') return fail(res, 409, '订单尚未发货')
  const now = Date.now()
  db.prepare(`UPDATE orders SET status = 'done', done_at = ?, updated_at = ? WHERE id = ?`).run(now, now, o.id)
  pushLog(req.user, '确认收货', o.order_no)
  ok(res, toOrderDTO(db.prepare('SELECT * FROM orders WHERE id = ?').get(o.id)))
})

/* ---------- 内部工具 ---------- */
function toOrderDTO(o, items) {
  if (!o) return null
  return {
    id: o.id,
    orderNo: o.order_no,
    userId: o.user_id,
    ownerId: o.owner_id,
    inviterId: o.inviter_id,
    totalAmount: o.total_amount,
    shareRebateAmount: o.share_rebate_amount,
    address: safeJSON(o.address, {}),
    remark: o.remark,
    payMethod: o.pay_method,
    status: o.status,
    expressCompany: o.express_company,
    expressNo: o.express_no,
    paidAt: o.paid_at,
    shippedAt: o.shipped_at,
    doneAt: o.done_at,
    closedAt: o.closed_at,
    createdAt: o.created_at,
    items: (items || []).map((it) => ({
      foodId: it.food_id,
      name: it.name,
      image: it.image,
      skuId: it.sku_id,
      skuName: it.sku_name,
      price: it.price,
      qty: it.qty,
      subtotal: it.subtotal,
      shareRebate: it.share_rebate,
    })),
  }
}

function safeJSON(s, fallback) {
  try { return JSON.parse(s) } catch (e) { return fallback }
}

function canAccessOrder(user, order) {
  if (!user || !order) return false
  return user.role === 'admin' || order.user_id === user.id || (user.role === 'owner' && order.owner_id === user.id)
}

function pushLog(user, action, target) {
  db.prepare(`
    INSERT INTO admin_logs (id, actor_id, actor_name, action, target, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run('l' + Date.now() + Math.floor(Math.random() * 1000), user.id, user.nickname, action, target || '', Date.now())
}

module.exports = router
