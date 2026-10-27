/**
 * 微信云函数：灌入种子数据（幂等）
 *
 * 数据来自同目录 data.json —— 由 scripts/gen-seed-data.cjs 从前端 mock 生成，
 * 已过合规过滤与首期上架白名单，与本地演示数据口径一致。
 *
 * 调用方式：
 *   wx.cloud.callFunction({ name:'seedTestData', data:{} })
 *     → 集合为空才灌（幂等，重复调用不会重复插入）
 *   data: { force: true }
 *     → 先清空目标集合再灌，用于「换了一批数据要全量覆盖」
 *   data: { only: 'foods,yards' }
 *     → 只灌指定集合，调试用
 *
 * ⚠️ 批量写优先用 add({data:[...]})（一次网络往返写一批），
 *    个别运行环境不支持时自动回退逐条写入。
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

let DATA
try {
  DATA = require('./data.json')
} catch (e) {
  DATA = null
}

const META_KEYS = new Set(['_meta'])
const BATCH = 50 // 单批写入条数上限

async function ensureCollection(name) {
  // 已存在会 reject，忽略
  try {
    await db.createCollection(name)
  } catch (e) {}
}

/** 清空集合：优先整表批量删（云函数端允许），失败再分页逐条删 */
async function clearCollection(name) {
  try {
    const r = await db.collection(name).where({ _id: _.exists(true) }).remove()
    const removed = r && r.stats && r.stats.removed
    if (removed) return removed
  } catch (e) {
    /* 某些环境不允许全量 where 删除，走兜底 */
  }
  let cleared = 0
  for (let page = 0; page < 100; page++) {
    const all = await db.collection(name).skip(page * 100).limit(100).get()
    if (!all.data.length) break
    for (const d of all.data) {
      try {
        await db.collection(name).doc(d._id).remove()
        cleared++
      } catch (e2) {}
    }
  }
  return cleared
}

/** 批量写入；add 数组不被支持时回退逐条 */
async function bulkAdd(name, list) {
  let added = 0
  let batched = true
  for (let i = 0; i < list.length; i += BATCH) {
    const chunk = list.slice(i, i + BATCH)
    if (chunk.length === 1) {
      batched = false
    } else {
      try {
        await db.collection(name).add({ data: chunk })
        added += chunk.length
        continue
      } catch (e) {
        batched = false
      }
    }
    for (const item of chunk) {
      try {
        await db.collection(name).add({ data: item })
        added++
      } catch (e2) {
        console.error(`[seed] ${name} 写入失败:`, (e2 && e2.message) || e2)
      }
    }
  }
  return { added, batched }
}

exports.main = async (event) => {
  if (!DATA) return { ok: false, message: 'data.json 缺失，请先运行 scripts/gen-seed-data.cjs' }

  const force = !!(event && event.force)
  const onlyArg = event && event.only
  const only = onlyArg ? String(onlyArg).split(',').map((s) => s.trim()).filter(Boolean) : null

  const names = Object.keys(DATA).filter((n) => !META_KEYS.has(n) && Array.isArray(DATA[n]))
  const results = []
  let totalAdded = 0

  for (const name of names) {
    if (only && !only.includes(name)) continue
    const list = DATA[name]
    await ensureCollection(name)

    const cnt = await db.collection(name).count()
    let cleared = 0
    if (cnt.total > 0) {
      if (!force) {
        results.push({ name, skipped: true, existing: cnt.total })
        continue
      }
      cleared = await clearCollection(name)
    }

    const { added, batched } = await bulkAdd(name, list)
    const after = await db.collection(name).count()
    totalAdded += added
    results.push({ name, added, cleared, batched, total: after.total })
  }

  return {
    ok: true,
    force,
    only: only || null,
    totalAdded,
    results,
    meta: DATA._meta || null,
    finishedAt: Date.now(),
  }
}
