import request from '@/utils/request'
import { USE_MOCK, USE_CLOUD_SHOP } from '@/env'
import { cloudQuery } from '@/utils/cloud-query'

/** 商城域上云：全局 mock 也强制商品读写走云库（USE_CLOUD_SHOP） */
const SHOP_CLOUD = !USE_MOCK || USE_CLOUD_SHOP

/** 食材列表 @param {object} params { category, keyword, sort, page, pageSize } */
export const getFoods = (params) =>
  SHOP_CLOUD ? cloudQuery('foods', params) : request({ url: '/foods', data: params })

/** 食材详情 */
export const getFoodDetail = (id) =>
  SHOP_CLOUD
    ? cloudQuery('foods', { where: { id }, limit: 1 }).then((r) => (r.list && r.list[0]) || null)
    : request({ url: `/foods/${id}` })

/**
 * 商品评价 / 晒单
 * @param {string} id 商品 id
 * @param {object} params { filter: 'all' | 'image' }
 * @returns {Promise<{ list: Array, summary: object }>}
 */
export const getFoodReviews = (id, params = {}) =>
  SHOP_CLOUD
    ? cloudQuery('food_reviews', { where: { foodId: id }, limit: 50 }).then((r) => ({
        list: (r.list || []),
        summary: (r.summary || { total: (r.list || []).length }),
      }))
    : request({ url: `/foods/${id}/reviews`, data: params })

/** 提交评价（真实环境需登录 + 已购校验） */
export const submitFoodReview = (id, payload) =>
  SHOP_CLOUD
    ? cloudQuery('food_reviews', { method: 'POST', data: { foodId: id, ...payload } })
    : request({ url: `/foods/${id}/reviews`, method: 'POST', data: payload })
