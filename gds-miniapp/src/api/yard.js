import request from '@/utils/request'
import { USE_MOCK } from '@/env'
import { cloudQuery } from '@/utils/cloud-query'
import { cloudCall } from '@/utils/cloud'

/** 小院列表 @param {object} params { type, keyword, sort, page, pageSize } */
export const getYards = (params) =>
  USE_MOCK ? request({ url: '/yards', data: params }) : cloudQuery('yards', params)

/** 小院详情 */
export const getYardDetail = (id) =>
  USE_MOCK
    ? request({ url: `/yards/${id}` })
    : cloudQuery('yards', { where: { id }, limit: 1 }).then((r) => (r.list && r.list[0]) || null)

/** 查询某时段房态与价格 @param {object} data { period: 'week'|'month'|'year', startDate } */
export const checkAvailability = (id, data) =>
  request({ url: `/yards/${id}/availability`, method: 'POST', data })

/**
 * 房态日历：返回某院子未来 N 天的可预定状态
 * @param {string} id 院子 id
 * @param {number} days 天数（14-180，默认 60）
 * @returns { yardId, yardName, today, days: [{ date, ts, status, weekday }] }
 *   status: available | booked | full | past
 */
export const getYardCalendar = (id, days = 60) =>
  USE_MOCK
    ? request({ url: `/yards/${id}/calendar`, data: { days } })
    : cloudQuery('yard_calendar', { where: { yardId: id }, limit: 1 }).then(
        (r) => (r.list && r.list[0]) || { yardId: id, days: [] }
      )

/** 提交预定（一期：线下收款，后台人工确认） */
export const createBooking = (data) =>
  USE_MOCK ? request({ url: '/bookings', method: 'POST', data }) : cloudCall('createBooking', data)

/** 我的预定（按 openid 过滤，走云函数 myData） */
export const getMyBookings = () => {
  if (USE_MOCK) return request({ url: '/bookings' })
  return cloudCall('myData', { collection: 'bookings' }).then((r) =>
    (r.list || []).map((b) => {
      const { _id, ...rest } = b
      return { ...rest, id: _id }
    })
  )
}

/** 点赞 / 取消点赞 @returns { id, liked, likes } */
export const toggleLike = (id) => request({ url: `/yards/${id}/like`, method: 'POST' })

/** 分享计数 +1 @returns { id, shares } */
export const shareYard = (id) => request({ url: `/yards/${id}/share`, method: 'POST' })

/** 评论列表 */
export const getYardComments = (id) => request({ url: `/yards/${id}/comments` })

/** 发表评论 @returns 新评论对象 */
export const addYardComment = (id, content) =>
  request({ url: `/yards/${id}/comments`, method: 'POST', data: { content } })
