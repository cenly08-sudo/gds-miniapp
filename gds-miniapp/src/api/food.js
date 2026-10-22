import request from '@/utils/request'
import { USE_MOCK, USE_CLOUD_SHOP } from '@/env'
import { cloudQuery } from '@/utils/cloud-query'
import mockFoods from '@/mock/foods'

/** 商城域上云：全局 mock 也强制商品读写走云库（USE_CLOUD_SHOP） */
const SHOP_CLOUD = !USE_MOCK || USE_CLOUD_SHOP

/* ---------------- 查询诊断（页面展示数据源 / 云端失败原因，避免白屏哑火） ---------------- */
let lastSource = 'cloud' // cloud | local
let lastError = ''

export function getFoodQueryDiag() {
  return { source: lastSource, error: lastError }
}

function noteCloudError(e) {
  lastSource = 'local'
  lastError = (e && (e.errMsg || e.message)) || String(e || 'unknown')
  console.warn('[gds] 商品云查询失败，已降级本地演示数据：', lastError)
}

/** 云端失败降级：按同口径（分类/关键词/排序）过滤本地演示数据，保证页面可用 */
function mockFallback(params = {}) {
  const { category, keyword, sort, limit } = params
  let arr = mockFoods.slice()
  if (category && category !== 'all') arr = arr.filter((f) => f.category === category)
  if (keyword) {
    const k = String(keyword).toLowerCase()
    arr = arr.filter((f) => String(f.name || '').toLowerCase().includes(k))
  }
  if (sort === 'priceAsc') arr.sort((a, b) => a.price - b.price)
  else if (sort === 'priceDesc') arr.sort((a, b) => b.price - a.price)
  else if (sort === 'sales') arr.sort((a, b) => (b.sales || 0) - (a.sales || 0))
  return arr.slice(0, limit || 20)
}

/** 食材列表 @param {object} params { category, keyword, sort, page, pageSize } */
export const getFoods = (params = {}) => {
  if (!SHOP_CLOUD) return request({ url: '/foods', data: params })
  return cloudQuery('foods', params)
    .then((r) => {
      if (lastError) {
        // 曾失败过，但这次成功 → 恢复云端标记
        lastSource = 'cloud'
        lastError = ''
      }
      return r
    })
    .catch((e) => {
      noteCloudError(e)
      const list = mockFallback(params)
      return { list, page: 1, pageSize: list.length, total: list.length, hasMore: false }
    })
}

/** 食材详情 */
export const getFoodDetail = (id) => {
  if (!SHOP_CLOUD) return request({ url: `/foods/${id}` })
  return cloudQuery('foods', { where: { id }, limit: 1 })
    .then((r) => (r.list && r.list[0]) || null)
    .catch((e) => {
      noteCloudError(e)
      return mockFoods.find((f) => f.id === id) || null
    })
}

/**
 * 商品评价 / 晒单
 * @param {string} id 商品 id
 * @param {object} params { filter: 'all' | 'image' }
 * @returns {Promise<{ list: Array, summary: object }>}
 */
export const getFoodReviews = (id, params = {}) =>
  SHOP_CLOUD
    ? cloudQuery('food_reviews', { where: { foodId: id }, limit: 50 })
        .then((r) => ({
          list: r.list || [],
          summary: r.summary || { total: (r.list || []).length },
        }))
        .catch(() => ({ list: [], summary: { total: 0 } }))
    : request({ url: `/foods/${id}/reviews`, data: params })

/** 提交评价（真实环境需登录 + 已购校验） */
export const submitFoodReview = (id, payload) =>
  SHOP_CLOUD
    ? cloudQuery('food_reviews', { method: 'POST', data: { foodId: id, ...payload } })
    : request({ url: `/foods/${id}/reviews`, method: 'POST', data: payload })
