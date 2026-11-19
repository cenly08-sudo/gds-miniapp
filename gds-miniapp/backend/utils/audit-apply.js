/**
 * 审核结果 → 业务对象状态回写
 *
 * 背景
 * ----
 * 原先 /security/callback/wechat 收到 risky 只更新 audit_tasks /
 * audit_target_state 两张审核表，帖子、商品、院子的真实状态没变。
 * 于是「机审判定违规」只体现在审核后台，用户端依旧能看到内容 —— 等于没拦。
 *
 * 本模块负责把聚合后的审核结论落到业务集合 / 表：
 *   - risky  → 立即下架（帖子 rejected、商品/院子 onShelf=false）
 *   - review / pending → 取消公开（auditStatus 非 pass，公开查询读不到）
 *   - pass   → 恢复 auditStatus=pass，但不自动把人工下架的商品/院子重新上架
 *
 * 双后端口径与 cloud-db.js 一致：配了云开发密钥写云数据库，否则写本地 SQLite。
 * 任何一步失败都只记日志、不影响回调主流程（微信回调已先回 success）。
 */

const auditStore = require('./cloud-db')

/** targetType → 业务集合 / 表 / 业务主键 */
const TARGETS = {
  post: { cloud: 'posts', table: 'posts', key: 'id' },
  goods: { cloud: 'foods', table: 'foods', key: 'id' },
  yard: { cloud: 'yards', table: 'yards', key: 'id' },
}

/** 云数据库状态字段：两个命名都写，兼容迁移期新旧数据 */
const CLOUD_AUDIT_FIELD = 'auditStatus'

/**
 * 把审核结论应用到业务对象
 * @param {string} targetType post | goods | yard
 * @param {string} targetId   业务 id（p1001 / f5005 / y4001）
 * @param {string} status     pass | pending | review | risky
 * @returns {Promise<{applied:boolean, cloud?:object, local?:object, reason?:string}>}
 */
async function applyAuditResult(targetType, targetId, status) {
  const cfg = TARGETS[targetType]
  if (!cfg || !targetId) {
    return { applied: false, reason: '不支持的审核对象或缺少 id' }
  }
  if (!['pass', 'pending', 'review', 'risky'].includes(status)) {
    return { applied: false, reason: '未知审核状态: ' + status }
  }

  const result = { applied: false }
  const risky = status === 'risky'

  /* ---------------- 云端 ---------------- */
  const cloudDb = await auditStore.getDb()
  if (cloudDb) {
    try {
      const patch = {
        [CLOUD_AUDIT_FIELD]: status,
        auditUpdatedAt: Date.now(),
      }
      if (targetType === 'post') {
        // 本地 SQLite 的 posts.status 用 approved/pending/rejected；云端同时保留 auditStatus
        patch.status = risky ? 'rejected' : status === 'pass' ? 'approved' : 'pending'
      }
      if (risky && targetType !== 'post') {
        // 两个命名都写：迁移期 foods/yards 的上下架字段并不统一
        patch.onSale = false
        patch.onShelf = false
        patch.on_shelf = false
        patch.status = 'rejected'
      }
      const where = { [cfg.key]: targetId }
      const r = await cloudDb.collection(cfg.cloud).where(where).update({ data: patch })
      result.cloud = { updated: (r && r.stats && r.stats.updated) || 0 }
      result.applied = result.applied || result.cloud.updated > 0
    } catch (e) {
      console.warn('[audit-apply] 云端回写失败:', targetType, targetId, (e && e.message) || e)
      result.cloud = { error: (e && e.message) || String(e) }
    }
  }

  /* ---------------- 本地 SQLite ---------------- */
  try {
    const db = require('../db')
    let changes = 0
    if (targetType === 'post') {
      const statusLocal = risky ? 'rejected' : status === 'pass' ? 'approved' : 'pending'
      changes = db.prepare('UPDATE posts SET status = ? WHERE id = ?').run(statusLocal, targetId).changes
    } else if (risky) {
      const table = cfg.table
      changes = db.prepare(`UPDATE ${table} SET on_shelf = 0 WHERE id = ?`).run(targetId).changes
    }
    result.local = { changes }
    result.applied = result.applied || changes > 0
  } catch (e) {
    console.warn('[audit-apply] 本地回写失败:', targetType, targetId, (e && e.message) || e)
    result.local = { error: (e && e.message) || String(e) }
  }

  if (result.applied) {
    console.log(`[audit-apply] ${targetType}:${targetId} → ${status} 已回写业务对象`)
  }
  return result
}

module.exports = { applyAuditResult, TARGETS }
