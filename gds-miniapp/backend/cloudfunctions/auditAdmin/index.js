/**
 * 微信云函数：内容审核后台（Web 管理后台专用）
 * ============================================================================
 * 背景
 *   Node 后端 routes/security.js 有人工复核接口，但走的是本地 SQLite/云密钥，
 *   且 Web 后台不部署 Node 后端。本函数把「审核队列 + 人工复核 + 业务回写」
 *   做成纯云函数版，供 webAdmin 网关转发调用。
 *
 * 入参（由 webAdmin 网关注入可信 __openid，前端身份字段一律不采信）
 *   { action: 'list', status?, targetType?, limit? }
 *   { action: 'detail', targetType, targetId }
 *   { action: 'review', targetType, targetId, status: 'pass'|'risky', reason? }
 *   { action: 'taskReview', traceId, status: 'pass'|'risky', reason? }
 *
 * 鉴权：仅 users 集合 role='admin'（bindOpenid 必须是那个 admin 微信账号）
 *
 * 集合
 *   audit_target_state  _id = `${targetType}:${targetId}`  聚合状态
 *   audit_tasks         _id = traceId                       单条媒体任务
 *
 * 回写口径与 backend/utils/audit-apply.js 完全一致：
 *   risky → 帖子 rejected、商品/院子 onSale/onShelf/on_shelf=false
 *   pass  → 恢复 auditStatus=pass，但不自动把人工下架的商品重新上架
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const STATE_COLLECTION = 'audit_target_state'
const TASK_COLLECTION = 'audit_tasks'
const MAX_LIMIT = 200

/** targetType → 业务集合 + 业务主键 */
const TARGETS = {
  post: { cloud: 'posts', key: 'id', label: '帖子' },
  goods: { cloud: 'foods', key: 'id', label: '商品' },
  yard: { cloud: 'yards', key: 'id', label: '院子' },
}

async function requireAdmin(openid) {
  const r = await db.collection('users').where({ openid }).limit(1).get()
  const me = (r.data && r.data[0]) || null
  if (!me || me.role !== 'admin') return null
  return me
}

/* -------------------------------------------------------------------------- */
/* 回写业务对象（复刻 audit-apply.js 云端段，云函数内不 require 后端 utils）      */
/* -------------------------------------------------------------------------- */
async function applyToBusiness(targetType, targetId, status) {
  const cfg = TARGETS[targetType]
  if (!cfg || !targetId) return { applied: false, reason: '不支持的对象或缺少 id' }
  if (!['pass', 'risky', 'review', 'pending'].includes(status)) {
    return { applied: false, reason: '未知状态: ' + status }
  }
  const risky = status === 'risky'
  const patch = { auditStatus: status, auditUpdatedAt: Date.now() }
  if (targetType === 'post') {
    patch.status = risky ? 'rejected' : status === 'pass' ? 'approved' : 'pending'
  }
  if (risky && targetType !== 'post') {
    patch.onSale = false
    patch.onShelf = false
    patch.on_shelf = false
    patch.status = 'rejected'
  }
  try {
    const r = await db.collection(cfg.cloud).where({ [cfg.key]: targetId }).update({ data: patch })
    const updated = (r && r.stats && r.stats.updated) || 0
    return { applied: updated > 0, updated }
  } catch (e) {
    console.warn('[auditAdmin] 回写业务对象失败:', targetType, targetId, (e && e.message) || e)
    return { applied: false, reason: (e && e.message) || String(e) }
  }
}

/** 重算某对象的聚合状态（取名下所有任务里最严的结论） */
async function recompute(targetType, targetId) {
  const r = await db.collection(TASK_COLLECTION)
    .where({ targetType, targetId })
    .limit(MAX_LIMIT)
    .get()
  const tasks = r.data || []
  let status = 'pass'
  const rank = { pass: 0, pending: 1, review: 2, risky: 3 }
  const labels = []
  tasks.forEach((t) => {
    const s = t.status || t.auditStatus || 'pass'
    if ((rank[s] || 0) > (rank[status] || 0)) status = s
    if (t.label) labels.push(t.label)
  })
  const docId = `${targetType}:${targetId}`
  const data = { targetType, targetId, status, labels: [...new Set(labels)], count: tasks.length, updatedAt: Date.now() }
  const exist = await db.collection(STATE_COLLECTION).doc(docId).get().catch(() => ({ data: null }))
  if (exist && exist.data) {
    await db.collection(STATE_COLLECTION).doc(docId).update({ data })
  } else {
    await db.collection(STATE_COLLECTION).add({ data: Object.assign({ _id: docId }, data) })
  }
  return status
}

/* -------------------------------------------------------------------------- */
/* actions                                                                     */
/* -------------------------------------------------------------------------- */

async function list(payload) {
  const { status, targetType, limit = 100 } = payload || {}
  let cond = {}
  if (status) cond.status = status
  if (targetType) {
    if (!TARGETS[targetType]) return { ok: false, code: 400, message: '未知 targetType' }
    cond.targetType = targetType
  }

  // 正常路径：审核回调/提交流程会写 audit_target_state。
  const stateResult = await db.collection(STATE_COLLECTION)
    .where(cond)
    .orderBy('updatedAt', 'desc')
    .limit(Math.min(Number(limit) || 100, MAX_LIMIT))
    .get()
  const stateList = stateResult.data || []

  // 兜底路径：内容已落库但媒体提交失败、回调尚未到达，业务对象仍可能只有
  // auditStatus=review/pending。后台不能因此显示空列表，否则管理员看不到待处理内容。
  const wantedTypes = targetType ? [targetType] : Object.keys(TARGETS)
  const fallback = []
  for (const type of wantedTypes) {
    const cfg = TARGETS[type]
    let query = db.collection(cfg.cloud).where({ auditStatus: status || _.in(['pending', 'review', 'risky']) })
    try {
      const r = await query.orderBy('updatedAt', 'desc').limit(Math.min(Number(limit) || 100, MAX_LIMIT)).get()
      for (const item of (r.data || [])) {
        const id = item[cfg.key] || item._id
        if (!id) continue
        const itemStatus = item.auditStatus || 'review'
        if (status && itemStatus !== status) continue
        const stateId = `${type}:${id}`
        if (stateList.some((x) => x._id === stateId || (x.targetType === type && x.targetId === id))) continue
        fallback.push({
          _id: stateId,
          targetType: type,
          targetId: id,
          status: itemStatus,
          labels: [],
          count: 0,
          updatedAt: item.auditUpdatedAt || item.updatedAt || item.createdAt || 0,
          source: 'business-fallback',
        })
      }
    } catch (e) {
      // 某些历史集合可能没有 updatedAt 索引，降级为普通查询，不影响其他类型。
      try {
        const r = await db.collection(cfg.cloud).where({ auditStatus: status || _.in(['pending', 'review', 'risky']) }).limit(Math.min(Number(limit) || 100, MAX_LIMIT)).get()
        for (const item of (r.data || [])) {
          const id = item[cfg.key] || item._id
          const itemStatus = item.auditStatus || 'review'
          if (!id || (status && itemStatus !== status)) continue
          const stateId = `${type}:${id}`
          if (stateList.some((x) => x._id === stateId || (x.targetType === type && x.targetId === id))) continue
          fallback.push({ _id: stateId, targetType: type, targetId: id, status: itemStatus, labels: [], count: 0, updatedAt: item.auditUpdatedAt || item.updatedAt || item.createdAt || 0, source: 'business-fallback' })
        }
      } catch (inner) {
        console.warn('[auditAdmin] 读取业务审核兜底失败:', type, inner.message)
      }
    }
  }

  const list = stateList.concat(fallback)
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
    .slice(0, Math.min(Number(limit) || 100, MAX_LIMIT))
  return { ok: true, list, total: list.length }
}

async function detail(payload) {
  const { targetType, targetId } = payload || {}
  if (!targetType || !targetId) return { ok: false, code: 400, message: '缺少 targetType/targetId' }
  const cfg = TARGETS[targetType]
  if (!cfg) return { ok: false, code: 400, message: '未知 targetType' }
  const [state, tasks, business] = await Promise.all([
    db.collection(STATE_COLLECTION).doc(`${targetType}:${targetId}`).get().catch(() => ({ data: null })),
    db.collection(TASK_COLLECTION).where({ targetType, targetId }).limit(MAX_LIMIT).get(),
    db.collection(cfg.cloud).where({ [cfg.key]: targetId }).limit(1).get().catch(() => ({ data: [] })),
  ])
  return {
    ok: true,
    state: (state && state.data) || null,
    tasks: (tasks.data || []),
    content: (business && business.data && business.data[0]) || null,
  }
}

/** 按业务对象复核：直接定结论并回写 */
async function review(payload) {
  const { targetType, targetId, status, reason } = payload || {}
  if (!TARGETS[targetType]) return { ok: false, code: 400, message: '未知 targetType' }
  if (!targetId) return { ok: false, code: 400, message: '缺少 targetId' }
  if (!['pass', 'risky'].includes(status)) return { ok: false, code: 400, message: '复核状态只能 pass 或 risky' }

  const applied = await applyToBusiness(targetType, targetId, status)

  // 同步更新聚合状态表
  const docId = `${targetType}:${targetId}`
  const stateData = {
    targetType, targetId, status,
    manual: true,
    reviewReason: reason || '',
    updatedAt: Date.now(),
  }
  const exist = await db.collection(STATE_COLLECTION).doc(docId).get().catch(() => ({ data: null }))
  if (exist && exist.data) {
    await db.collection(STATE_COLLECTION).doc(docId).update({ data: stateData })
  } else {
    await db.collection(STATE_COLLECTION).add({ data: Object.assign({ _id: docId, labels: [], count: 0 }, stateData) })
  }

  // 同步把该对象名下所有媒体任务标为同一结论，避免 recompute 把人工结论覆盖回去
  try {
    await db.collection(TASK_COLLECTION).where({ targetType, targetId }).update({
      data: { status, manual: true, updatedAt: Date.now() },
    })
  } catch (e) {
    console.warn('[auditAdmin] 同步任务状态失败:', (e && e.message) || e)
  }

  return { ok: true, applied, message: status === 'pass' ? '已通过' : '已判定违规并下架' }
}

/** 按单条媒体任务复核：改任务 → 重算聚合 → 回写业务 */
async function taskReview(payload) {
  const { traceId, status, reason } = payload || {}
  if (!traceId) return { ok: false, code: 400, message: '缺少 traceId' }
  if (!['pass', 'risky'].includes(status)) return { ok: false, code: 400, message: '复核状态只能 pass 或 risky' }

  const taskRes = await db.collection(TASK_COLLECTION).doc(traceId).get().catch(() => ({ data: null }))
  const task = taskRes && taskRes.data
  if (!task) return { ok: false, code: 404, message: '审核任务不存在' }

  await db.collection(TASK_COLLECTION).doc(traceId).update({
    data: { status, manual: true, reviewReason: reason || '', updatedAt: Date.now() },
  })
  const finalStatus = await recompute(task.targetType, task.targetId)
  const applied = await applyToBusiness(task.targetType, task.targetId, finalStatus)
  return { ok: true, status: finalStatus, applied, message: '复核完成' }
}

/* -------------------------------------------------------------------------- */
/* 入口                                                                        */
/* -------------------------------------------------------------------------- */

exports.main = async (event) => {
  const e = event || {}
  if (e.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: '' }
  }
  // __openid 仅由 webAdmin 网关内部调用注入
  const wxCtx = cloud.getWXContext()
  const OPENID = wxCtx.OPENID || (e.__openid) || ''
  if (!OPENID) return { ok: false, code: 401, message: '无法识别用户身份' }

  const admin = await requireAdmin(OPENID)
  if (!admin) return { ok: false, code: 403, message: '需要 admin 权限' }

  const { action } = e
  try {
    switch (action) {
      case 'list': return await list(e)
      case 'detail': return await detail(e)
      case 'review': return await review(e)
      case 'taskReview': return await taskReview(e)
      default: return { ok: false, code: 400, message: '未知 action: ' + action }
    }
  } catch (err) {
    console.error('[auditAdmin] 异常:', err && (err.stack || err.message))
    return { ok: false, code: 500, message: '服务异常：' + (err && err.message) }
  }
}
