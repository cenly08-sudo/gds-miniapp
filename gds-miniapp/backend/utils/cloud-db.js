/**
 * 审核任务持久化层（gap3：替代 security.js 里的内存 Map）
 *
 * 设计：优先把审核任务落「云开发」数据库（集合 audit_tasks / audit_target_state），
 * 这样微信回调 / 后台复核 / 前端轮询 无论在哪台机器、是否重启都能读到同一份状态。
 *
 * 回落策略（与项目「未配置就降级、绝不阻断」的风格一致）：
 *   - 没配云开发密钥（WECHAT_CLOUD_ENV_ID + TENCENTCLOUD_SECRETID + TENCENTCLOUD_SECRETKEY）
 *     或云开发初始化失败 → 回落内存 Map，仅开发期用，重启即丢（和改造前行为一致）。
 *
 * 所有方法都是 async，调用方必须 await。第一次调用会等初始化探针完成，
 * 之后 initPromise 已 resolve，无额外开销。
 *
 * 集合结构：
 *   audit_tasks        单条审核任务，_id = traceId
 *     { traceId, targetType, targetId, fileKey, mediaType, status, label, labelText, source, createdAt, updatedAt }
 *   audit_target_state 业务对象的聚合审核状态，_id = `${targetType}:${targetId}`
 *     { targetType, targetId, status, labels[], count, updatedAt }
 */

const TASKS_COLLECTION = 'audit_tasks'
const TARGET_COLLECTION = 'audit_target_state'

function readTcbConfig() {
  return {
    envId: process.env.WECHAT_CLOUD_ENV_ID || '',
    secretId: process.env.TENCENTCLOUD_SECRETID || '',
    secretKey: process.env.TENCENTCLOUD_SECRETKEY || '',
  }
}

function targetKey(type, id) {
  return `${type}:${id}`
}

/* ------------------------------------------------------------------ *
 * 内存回落实现（未配云开发时使用）
 * ------------------------------------------------------------------ */
const memTasks = new Map()
const memTargets = new Map()

/* ------------------------------------------------------------------ *
 * 云开发实现
 * ------------------------------------------------------------------ */
let cloudDb = null

async function initCloud() {
  const { envId, secretId, secretKey } = readTcbConfig()
  if (!envId || !secretId || !secretKey) {
    console.warn('[cloud-db] 未配置云开发密钥（WECHAT_CLOUD_ENV_ID / TENCENTCLOUD_SECRETID / TENCENTCLOUD_SECRETKEY），回落内存。')
    return null
  }
  try {
    // 懒加载：没有这个包时不会在 require 阶段炸，便于其它环境复用本文件
    const tcb = require('@cloudbase/node-sdk')
    const app = tcb.init({ env: envId, secretId, secretKey })
    const db = app.database()
    // 探活：确认能连上云开发（集合不存在也会返回空，不报错）
    await db.collection(TASKS_COLLECTION).limit(1).get()
    console.log(`[cloud-db] 云开发初始化成功（env=${envId}），审核任务将持久化到云开发数据库。`)
    return db
  } catch (e) {
    console.error('[cloud-db] 云开发初始化失败，回落内存：', e.message)
    return null
  }
}

let backend = 'memory' // 启动默认值；initCloud 完成后可能切到 'cloud'
const initPromise = initCloud().then((db) => {
  if (db) backend = 'cloud'
  return db
})

async function ensureInit() {
  const db = await initPromise
  cloudDb = db
  return backend
}

/* ------------------------------------------------------------------ *
 * 对外 API（统一 async）
 * ------------------------------------------------------------------ */

/** 新增 / 覆盖单条任务（按 traceId upsert） */
async function saveTask(task) {
  await ensureInit()
  const t = { ...task, updatedAt: task.updatedAt || Date.now() }
  if (backend === 'cloud') {
    await cloudDb.collection(TASKS_COLLECTION).doc(t.traceId).set(t)
  } else {
    memTasks.set(t.traceId, t)
  }
  return t
}

/** 按 traceId 取单条任务 */
async function getTask(traceId) {
  await ensureInit()
  if (backend === 'cloud') {
    const r = await cloudDb.collection(TASKS_COLLECTION).doc(traceId).get()
    return (r.data && r.data[0]) || null
  }
  return memTasks.get(traceId) || null
}

/** 列出某内容对象下的全部任务 */
async function listTasks(targetType, targetId) {
  await ensureInit()
  if (backend === 'cloud') {
    const r = await cloudDb
      .collection(TASKS_COLLECTION)
      .where({ targetType, targetId })
      .limit(1000)
      .get()
    return r.data || []
  }
  return [...memTasks.values()].filter((t) => t.targetType === targetType && t.targetId === targetId)
}

/** 取聚合状态 */
async function getTarget(targetType, targetId) {
  await ensureInit()
  const key = targetKey(targetType, targetId)
  if (backend === 'cloud') {
    const r = await cloudDb.collection(TARGET_COLLECTION).doc(key).get()
    return (r.data && r.data[0]) || null
  }
  return memTargets.get(key) || null
}

/** 写聚合状态（upsert） */
async function setTarget(targetType, targetId, state) {
  await ensureInit()
  const key = targetKey(targetType, targetId)
  const s = { ...state, targetType, targetId, updatedAt: Date.now() }
  if (backend === 'cloud') {
    await cloudDb.collection(TARGET_COLLECTION).doc(key).set(s)
  } else {
    memTargets.set(key, s)
  }
  return s
}

/** 任务总数（/security/config 展示用，云开发下为估算上限 1000） */
async function count() {
  await ensureInit()
  if (backend === 'cloud') {
    const r = await cloudDb.collection(TASKS_COLLECTION).limit(1000).get()
    return (r.data || []).length
  }
  return memTasks.size
}

module.exports = {
  backend: () => backend,
  /** 暴露底层云数据库句柄，供审核结果回写业务集合复用同一连接与回落策略 */
  getDb: () => cloudDb,
  ensureInit,
  saveTask,
  getTask,
  listTasks,
  getTarget,
  setTarget,
  count,
  targetKey,
}
