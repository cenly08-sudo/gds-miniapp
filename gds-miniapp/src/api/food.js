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
