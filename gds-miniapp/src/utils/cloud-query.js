/**
 * 走云函数 dataQuery 读取云数据库集合（真实模式 USE_MOCK=false 使用）
 * 返回结构与 mock 的 paginate 对齐：{ list, page, pageSize, total, hasMore }
 * 这样列表页（food-index / yard-index / plaza）无需改动消费逻辑。
 *
 * 兼容两类入参：
 *  - 底层参数：{ where, orderBy:{field,dir}, page, pageSize, limit }
 *  - 业务参数（列表页透传）：{ category, keyword, sort } —— 自动映射为 where / orderBy / keyword
 *
 * ⚠️ 第三个参数 fallback 是关键：
 *    云端「读不到 / 读失败」都要能退回本地演示数据，否则页面直接白屏 ——
 *    这在云库还没灌满种子数据时尤其致命（线上实测 foods 只有 5 条）。
 *    只有显式传了 fallback 才会兜底；没传就是「要不到就空」，由调用方决定。
 */

/* ---------------- 查询诊断（页面展示数据源 / 云端失败原因，避免白屏哑火） ---------------- */
let lastSource = 'cloud' // cloud | local
let lastError = ''

export function getCloudQueryDiag() {
  return { source: lastSource, error: lastError }
}

export function resetCloudQueryDiag() {
  lastSource = 'cloud'
  lastError = ''
}

function markLocal(e) {
  lastSource = 'local'
  lastError = (e && (e.errMsg || e.message)) || String(e || 'unknown')
  console.warn('[gds] 云查询失败，已降级本地演示数据：', lastError)
}

function markCloud() {
  lastSource = 'cloud'
  lastError = ''
}

/** wx.cloud 是否可用（H5 / APP 端不可用，此时只能走本地兜底） */
export function hasCloud() {
  return typeof wx !== 'undefined' && !!wx.cloud
}

function callDataQuery(data) {
  return new Promise((resolve, reject) => {
    wx.cloud.callFunction({
      name: 'dataQuery',
      data,
      success: (res) => {
        const r = (res && res.result) || {}
        if (r.ok === false) reject(Object.assign(new Error(r.message || '云查询失败'), r))
        else resolve(r)
      },
      fail: (err) => reject(err || new Error('callFunction fail')),
    })
  })
}

/**
 * @param {string} collection 集合名（必须在云函数白名单内）
 * @param {object} params 查询参数
 * @param {(params:object)=>Array|Promise<Array>} [fallback] 云端空/失败时的本地兜底取数
 */
export async function cloudQuery(collection, params = {}, fallback = null) {
  const { where = {}, orderBy, pageSize = 20, limit, category, keyword, sort, scope } = params
  const lmt = limit || pageSize

  // 业务参数 → 查询条件
  const mergedWhere = { ...where }
  if (category && category !== 'all') mergedWhere.category = category

  let ob = orderBy
  if (!ob && sort) {
    if (sort === 'priceAsc') ob = { field: 'price', dir: 'asc' }
    else if (sort === 'priceDesc') ob = { field: 'price', dir: 'desc' }
    else if (sort === 'sales') ob = { field: 'sales', dir: 'desc' }
  }

  const empty = { list: [], page: 1, pageSize: lmt, total: 0, hasMore: false }
  const toLocal = async (reason) => {
    markLocal(reason)
    if (!fallback) return empty
    try {
      const list = (await fallback(params)) || []
      return { list, page: 1, pageSize: list.length || lmt, total: list.length, hasMore: false }
    } catch (e) {
      console.warn('[gds] 本地兜底取数异常:', (e && e.message) || e)
      return empty
    }
  }

  if (!hasCloud()) {
    return fallback ? toLocal(new Error('当前端不支持 wx.cloud')) : empty
  }

  const data = { collection, where: mergedWhere, limit: lmt }
  if (ob && ob.field) data.orderBy = ob
  if (keyword) data.keyword = keyword
  // scope='all' 仅后台用，云函数会校验 admin / owner 角色
  if (scope) data.scope = scope

  try {
    const result = await callDataQuery(data)
    const list = result.list || []
    if (!list.length) return toLocal(new Error('云端返回空数据'))
    markCloud()
    return {
      list,
      page: 1,
      pageSize: lmt,
      total: result.total || list.length,
      hasMore: list.length >= lmt,
    }
  } catch (e) {
    return toLocal(e)
  }
}

/** 取单条详情：云端优先，空/失败回退本地 */
export async function cloudDetail(collection, where, fallback = null) {
  const empty = null
  const toLocal = async (reason) => {
    markLocal(reason)
    if (!fallback) return empty
    try {
      return (await fallback()) || empty
    } catch (e) {
      console.warn('[gds] 本地兜底详情异常:', (e && e.message) || e)
      return empty
    }
  }

  if (!hasCloud()) return fallback ? toLocal(new Error('当前端不支持 wx.cloud')) : empty

  try {
    const r = await callDataQuery({ collection, where, limit: 1 })
    const doc = r.list && r.list[0]
    if (!doc) return toLocal(new Error('云端无此记录'))
    markCloud()
    // 保留原始字段，只补一个 id —— 前端各页都按 id 取，别改别删别重命名字段
    return doc.id ? doc : Object.assign({}, doc, { id: doc._id })
  } catch (e) {
    return toLocal(e)
  }
}
