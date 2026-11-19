import request from '@/utils/request'
import { USE_MOCK, USE_CLOUD_SHOP } from '@/env'
import { cloudQuery, cloudDetail, getCloudQueryDiag } from '@/utils/cloud-query'
import { LAUNCH_ONLY, LAUNCH_FOOD_IDS } from '@/constants/launch'
import mockFoods from '@/mock/foods'
import { buildReviews, summarizeReviews } from '@/mock/food-reviews'

/** 商城域上云：全局 mock 也强制商品读写走云库（USE_CLOUD_SHOP） */
const SHOP_CLOUD = !USE_MOCK || USE_CLOUD_SHOP

/* ---------------- 查询诊断（页面展示数据源 / 云端失败原因，避免白屏哑火） ---------------- */

/** @deprecated 统一走 utils/cloud-query 的诊断，这里保留别名避免改调用方 */
export function getFoodQueryDiag() {
  return getCloudQueryDiag()
}

/**
 * 云端失败降级：按同口径（分类/关键词/排序）过滤本地演示数据，保证页面可用
 *
 * ⚠️ 云库没灌满种子数据时这条路径会长期生效（线上实测 foods 仅 5 条，
 *    本地 32 条）—— 有兜底页面就有内容，没兜底就是白屏。
 */
function mockFallback(params = {}) {
  const { category, keyword, sort, limit } = params
  let arr = mockFoods.slice()
  if (LAUNCH_ONLY && (!category || category === 'yaoshi' || category === 'all')) {
    arr = arr.filter((f) => f.category !== 'yaoshi' || LAUNCH_FOOD_IDS.includes(f.id))
  }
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
  // 云端空 / 失败 → 本地演示数据（保底不白屏）；云端已有旧商品时也按白名单收口。
  return cloudQuery('foods', params, () => mockFallback(params)).then((res) => {
    if (!LAUNCH_ONLY || !res || !Array.isArray(res.list)) return res
    const list = res.list.filter((f) => f.category !== 'yaoshi' || LAUNCH_FOOD_IDS.includes(f.id))
    return { ...res, list, total: list.length, hasMore: false }
  })
}

/** 食材详情 */
export const getFoodDetail = (id) => {
  if (!SHOP_CLOUD) return request({ url: `/foods/${id}` })
  return cloudDetail('foods', { id }, () => mockFoods.find((f) => f.id === id) || null)
}

/**
 * 商品评价 / 晒单
 * @param {string} id 商品 id
 * @param {object} params { filter: 'all' | 'image' }
 * @returns {Promise<{ list: Array, summary: object }>}
 */
export const getFoodReviews = (id, params = {}) => {
  if (!SHOP_CLOUD) return request({ url: `/foods/${id}/reviews`, data: params })
  return cloudQuery(
    'food_reviews',
    { where: { foodId: id }, limit: 50 },
    () => buildReviews(id, 6)
  ).then((r) => ({
    list: r.list || [],
    summary: r.summary || summarizeReviews(r.list || []),
  }))
}

/** 提交评价（真实环境需登录 + 已购校验） */
export const submitFoodReview = (id, payload) =>
  request({ url: `/foods/${id}/reviews`, method: 'POST', data: payload })
