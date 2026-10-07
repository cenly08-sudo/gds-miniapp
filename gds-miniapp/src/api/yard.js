import request from '@/utils/request'

/** 小院列表 @param {object} params { type, keyword, sort, page, pageSize } */
export const getYards = (params) => request({ url: '/yards', data: params })

/** 小院详情 */
export const getYardDetail = (id) => request({ url: `/yards/${id}` })

/** 查询某时段房态与价格 @param {object} data { period: 'week'|'month'|'year', startDate } */
export const checkAvailability = (id, data) =>
  request({ url: `/yards/${id}/availability`, method: 'POST', data })

/** 提交预定（一期：线下收款，后台人工确认） */
export const createBooking = (data) => request({ url: '/bookings', method: 'POST', data })

/** 我的预定 */
export const getMyBookings = () => request({ url: '/bookings' })

/** 点赞 / 取消点赞 @returns { id, liked, likes } */
export const toggleLike = (id) => request({ url: `/yards/${id}/like`, method: 'POST' })

/** 分享计数 +1 @returns { id, shares } */
export const shareYard = (id) => request({ url: `/yards/${id}/share`, method: 'POST' })

/** 评论列表 */
export const getYardComments = (id) => request({ url: `/yards/${id}/comments` })

/** 发表评论 @returns 新评论对象 */
export const addYardComment = (id, content) =>
  request({ url: `/yards/${id}/comments`, method: 'POST', data: { content } })
