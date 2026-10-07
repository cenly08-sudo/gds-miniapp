import request from '@/utils/request'

/** 食材列表 @param {object} params { category, keyword, sort, page, pageSize } */
export const getFoods = (params) => request({ url: '/foods', data: params })

/** 食材详情 */
export const getFoodDetail = (id) => request({ url: `/foods/${id}` })
