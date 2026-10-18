/**
 * 举报 / 屏蔽
 *
 * 举报（三类：帖子 / 评论 / 用户）：
 *   POST /reports                提交举报（需登录）
 *   GET  /reports                举报列表（admin 独享，支持 status / type 筛选）
 *   POST /reports/:id/handle     处理举报（admin 独享）：dismiss / warn / hide / ban
 *
 * 用户屏蔽：
 *   POST   /users/me/block        屏蔽某用户（需登录）
 *   DELETE /users/me/block/:id    取消屏蔽（需登录）
 *   GET    /users/me/blocks       我的屏蔽名单（需登录）
 *
 * 配合过滤：GET /posts、GET /users/:id/posts、GET /posts/:id/comments
 * 已自动排除「当前用户屏蔽的人」发布的内容（见 posts.js）。
 */

const express = require('express')
const db = require('../db')
const { auth, adminOnly } = require('../middleware/auth')
const { ok, fail } = require('../utils/response')

const router = express.Router()

/** 举报原因白名单（前端 gds-report-sheet 与 constants REPORT_REASONS 同口径） */
const REPORT_REASONS = [
  '色情低俗',
  '政治敏感',
  '违法违规',
  '诈骗赌博',
  '人身攻击',
  '垃圾广告',
  '侵权抄袭',
  '其他不当',
]
const HANDLE_ACTIONS = ['dismiss', 'warn', 'hide', 'ban']

/* ------------------------------------------------------------------ *
 * 举报提交
 * ------------------------------------------------------------------ */
router.post('/reports', auth, (req, res) => {
  const { targetType, targetId, reason, detail, targetUserId } = req.body || {}
  if (!['post', 'comment', 'user'].includes(targetType)) {
    return fail(res, 400, 'targetType 只能是 post / comment / user')
  }
  if (!targetId) return fail(res, 400, 'targetId 必填')
  if (!REPORT_REASONS.includes(reason)) return fail(res, 400, '请选择有效的举报原因')

  // 不能举报自己
  if (targetType === 'user' && targetId === req.user.id) {
    return fail(res, 400, '不能举报自己')
  }

  const id = 'rp' + Date.now() + Math.floor(Math.random() * 1000)
  db.prepare(`
    INSERT INTO reports (id, reporter_id, target_type, target_id, target_user_id, reason, detail, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
  `).run(
    id,
    req.user.id,
    targetType,
    targetId,
    targetUserId || (targetType === 'user' ? targetId : ''),
    reason,
    (detail || '').slice(0, 500),
    Date.now()
  )
  // 操作日志（若后台有写日志能力）
  try {
    if (db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='admin_logs'").get()) {
      db.prepare(`
        INSERT INTO admin_logs (id, actor_id, actor_name, action, target, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run('l' + Date.now(), req.user.id, req.user.nickname || '', `提交举报(${targetType})`, targetId, Date.now())
    }
  } catch (e) { /* 日志表缺失不阻断主流程 */ }

  return ok(res, { id, status: 'pending', message: '举报已提交，平台将尽快核实处理' })
})

/* ------------------------------------------------------------------ *
 * 举报列表（admin）
 * ------------------------------------------------------------------ */
router.get('/reports', auth, adminOnly, (req, res) => {
  const { status = 'all', type = 'all' } = req.query || {}
  let sql = 'SELECT * FROM reports WHERE 1=1'
  const params = []
  if (status && status !== 'all') { sql += ' AND status = ?'; params.push(status) }
  if (type && type !== 'all') { sql += ' AND target_type = ?'; params.push(type) }
  sql += ' ORDER BY created_at DESC'
  const rows = db.prepare(sql).all(...params)
  ok(res, rows.map((r) => ({
    id: r.id,
    reporterId: r.reporter_id,
    targetType: r.target_type,
    targetId: r.target_id,
    targetUserId: r.target_user_id,
    reason: r.reason,
    detail: r.detail,
    status: r.status,
    handlerId: r.handler_id,
    handleAction: r.handle_action,
    handleNote: r.handle_note,
    createdAt: r.created_at,
    handledAt: r.handled_at,
  })))
})

/* ------------------------------------------------------------------ *
 * 处理举报（admin）
 * body: { action: 'dismiss'|'warn'|'hide'|'ban', note }
 *   dismiss —— 驳回举报（内容维持）
 *   warn    —— 警告发布者（内容维持，仅记录）
 *   hide    —— 下架内容（targetType=post 时把帖子状态置 rejected；comment 暂不删，仅记录）
 *   ban     —— 封禁被举报用户（targetType=user 或取 target_user_id）
 * ------------------------------------------------------------------ */
router.post('/reports/:id/handle', auth, adminOnly, (req, res) => {
  const { action, note } = req.body || {}
  if (!HANDLE_ACTIONS.includes(action)) {
    return fail(res, 400, 'action 只能是 dismiss / warn / hide / ban')
  }
  const row = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id)
  if (!row) return fail(res, 404, '举报记录不存在')
  if (row.status !== 'pending') return fail(res, 409, '该举报已处理')

  const now = Date.now()

  if (action === 'hide' && row.target_type === 'post') {
    // 下架帖子：复用 posts 表的 status 字段（rejected = 下架）
    db.prepare("UPDATE posts SET status = 'rejected' WHERE id = ?").run(row.target_id)
  }
  if (action === 'ban') {
    const uid = row.target_type === 'user' ? row.target_id : row.target_user_id
    if (uid) {
      db.prepare("UPDATE users SET role = 'guest', status = 'banned' WHERE id = ?").run(uid)
    }
  }

  db.prepare(`
    UPDATE reports SET status = ?, handler_id = ?, handle_action = ?, handle_note = ?, handled_at = ?
    WHERE id = ?
  `).run(
    action === 'dismiss' ? 'rejected' : 'resolved',
    req.user.id,
    action,
    (note || '').slice(0, 500),
    now,
    row.id
  )
  const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(row.id)
  ok(res, {
    id: updated.id,
    status: updated.status,
    handleAction: updated.handle_action,
    message: action === 'dismiss' ? '已驳回举报' : '已受理举报',
  })
})

/* ------------------------------------------------------------------ *
 * 用户屏蔽
 * ------------------------------------------------------------------ */
router.post('/users/me/block', auth, (req, res) => {
  const { userId } = req.body || {}
  if (!userId) return fail(res, 400, 'userId 必填')
  if (userId === req.user.id) return fail(res, 400, '不能屏蔽自己')
  const exists = db.prepare('SELECT * FROM users WHERE id = ?').get(userId)
  if (!exists) return fail(res, 404, '被屏蔽用户不存在')
  try {
    db.prepare(`
      INSERT OR IGNORE INTO block_lists (id, blocker_id, blocked_id, created_at)
      VALUES (?, ?, ?, ?)
    `).run('bl' + Date.now() + Math.floor(Math.random() * 1000), req.user.id, userId, Date.now())
  } catch (e) {
    return fail(res, 500, '屏蔽失败')
  }
  return ok(res, { ok: true, blocked: true, userId, message: '已屏蔽，对方内容将不再出现' })
})

router.delete('/users/me/block/:id', auth, (req, res) => {
  const { id } = req.params
  db.prepare('DELETE FROM block_lists WHERE blocker_id = ? AND blocked_id = ?').run(req.user.id, id)
  return ok(res, { ok: true, blocked: false, userId: id, message: '已取消屏蔽' })
})

router.get('/users/me/blocks', auth, (req, res) => {
  const rows = db.prepare(`
    SELECT b.blocked_id AS userId, u.nickname, u.avatar, b.created_at AS createdAt
    FROM block_lists b
    LEFT JOIN users u ON u.id = b.blocked_id
    WHERE b.blocker_id = ?
    ORDER BY b.created_at DESC
  `).all(req.user.id)
  ok(res, rows)
})

module.exports = router
