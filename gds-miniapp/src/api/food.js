import request from '@/utils/request'
import { USE_MOCK } from '@/env'
import { cloudQuery } from '@/utils/cloud-query'

/** 食材列表 @param {object} params { category, keyword, sort, page, pageSize } */
export const getFoods = (params) =>
  USE_MOCK ? request({ url: '/foods', data: params }) : cloudQuery('foods', params)

/** 食材详情 */
export const getFoodDetail = (id) =>
  USE_MOCK
    ? request({ url: `/foods/${id}` })
    : cloudQuery('foods', { where: { id }, limit: 1 }).then((r) => (r.list && r.list[0]) || null)

/**
 * 商品评价 / 晒单
 * @param {string} id 商品 id
 * @param {object} params { filter: 'all' | 'image' }
 * @returns {Promise<{ list: Array, summary: object }>}
 */
export const getFoodReviews = (id, params = {}) =>
  USE_MOCK
    ? request({ url: `/foods/${id}/reviews`, data: params })
    : cloudQuery('food_reviews', { where: { foodId: id }, limit: 50 }).then((r) => ({
        list: (r.list || []),
        summary: (r.summary || { total: (r.list || []).length }),
      }))

/** 提交评价（真实环境需登录 + 已购校验） */
export const submitFoodReview = (id, payload) =>
  USE_MOCK
    ? request({ url: `/foods/${id}/reviews`, method: 'POST', data: payload })
    : cloudQuery('food_reviews', { method: 'POST', data: { foodId: id, ...payload } })
