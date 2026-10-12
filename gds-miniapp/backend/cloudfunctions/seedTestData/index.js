/**
 * 微信云函数：灌入测试资料（幂等）
 * 数据来自同目录 data.json（由 scripts/gen-seed-data 从前端 mock 生成）
 * 用法：触发一次即可，集合为空才灌；event.force=true 时先清空再灌
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

let DATA
try { DATA = require('./data.json') } catch (e) { DATA = null }

async function seedCollection(name, list) {
  // 确保集合存在（已存在会 reject，忽略）
  try { await db.createCollection(name) } catch (e) {}
  const countRes = await db.collection(name).count()
  if (countRes.total > 0) {
    return { name, skipped: true, existing: countRes.total }
  }
  let added = 0
  for (const item of list) {
    await db.collection(name).add({ data: item })
    added++
  }
  return { name, added }
}

exports.main = async (event) => {
  if (!DATA) return { ok: false, message: 'data.json 缺失，请先运行 gen-seed-data' }
  const force = event && event.force === true
  const results = []
  for (const name of ['foods', 'yards', 'posts']) {
    const list = DATA[name] || []
    if (force) {
      const all = await db.collection(name).where({}).get()
      for (const d of all.data) {
        try { await db.collection(name).doc(d._id).remove() } catch (e) {}
      }
    }
    results.push(await seedCollection(name, list))
  }
  return { ok: true, results }
}
