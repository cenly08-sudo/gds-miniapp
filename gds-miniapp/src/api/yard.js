import request from '@/utils/request'
import { USE_MOCK, USE_CLOUD, USE_CLOUD_CONTENT } from '@/env'
import { cloudQuery, cloudDetail } from '@/utils/cloud-query'
import { cloudCall } from '@/utils/cloud'
import { contentWrite } from '@/utils/cloud-write'
import { mockList } from '@/utils/mock-direct'
import { normalizeComment, normalizeComments } from '@/utils/comment'

/** 内容域（UGC）上云开关：读与写同域一起切 */
const CONTENT_CLOUD = !USE_MOCK || USE_CLOUD_CONTENT

/** 小院列表 @param {object} params { type, keyword, sort, page, pageSize } */
export const getYards = (params) =>
  CONTENT_CLOUD
    ? cloudQuery('yards', params, () => mockList({ url: '/yards', data: params }))
    : request({ url: '/yards', data: params })

/** 小院详情 */
export const getYardDetail = (id) => {
  if (!CONTENT_CLOUD) return request({ url: `/yards/${id}` })
  return cloudDetail('yards', { id }, () =>
    mockList({ url: '/yards' }).then((l) => l.find((y) => y.id === id) || null)
  )
}

/**
 * 查询某时段房态与价格
 *
 * 一期只走本地 mock：真正的房态二次校验在云函数 createBooking 里做
 * （服务端不采信前端算出的金额），这里只是给用户看的预检。
 */
export const checkAvailability = (id, data) =>
  request({ url: `/yards/${id}/availability`, method: 'POST', data })

/** 房态日历：返回某院子未来 N 天的可预定状态 */
export const getYardCalendar = (id, days = 60) =>
  CONTENT_CLOUD
    ? cloudQuery('yard_calendar', { where: { yardId: id }, limit: 1 }, () =>
        mockList({ url: `/yards/${id}/calendar`, data: { days } })
      ).then((r) => (r.list && r.list[0]) || { yardId: id, days: [] })
    : request({ url: `/yards/${id}/calendar`, data: { days } })

/** 提交预定（一期：线下收款，后台人工确认） */
const useBookingCloud = () => USE_CLOUD && typeof wx !== 'undefined' && !!wx.cloud

export const createBooking = (data) =>
  useBookingCloud() ? cloudCall('createBooking', data) : request({ url: '/bookings', method: 'POST', data })

/** 我的预定（按 openid 过滤，走云函数 myData） */
export const getMyBookings = () => {
  if (!useBookingCloud()) return request({ url: '/bookings' })
  return cloudCall('myData', { collection: 'bookings' }).then((r) =>
    (r.list || []).map((b) => {
      const { _id, ...rest } = b
      return { ...rest, id: _id }
    })
  )
}

/** 点赞 / 取消点赞 @returns { id, liked, likeCount } */
export const toggleLike = (id) =>
  CONTENT_CLOUD ? contentWrite('yard.like', { id }) : request({ url: `/yards/${id}/like`, method: 'POST' })

/** 分享计数 +1 @returns { id, shareCount } */
export const shareYard = (id) =>
  CONTENT_CLOUD ? contentWrite('yard.share', { id }) : request({ url: `/yards/${id}/share`, method: 'POST' })

/** 评论列表 */
export const getYardComments = (id) =>
  CONTENT_CLOUD
    ? cloudQuery('yard_comments', { where: { targetId: id }, limit: 100 }, () =>
        mockList({ url: `/yards/${id}/comments` })
      ).then((r) => normalizeComments(r.list || []))
    : request({ url: `/yards/${id}/comments` }).then(normalizeComments)

/** 发表评论 @returns 新评论对象 */
export const addYardComment = (id, content) =>
  CONTENT_CLOUD
    ? contentWrite('yard.comment', { id, content }).then(normalizeComment)
    : request({ url: `/yards/${id}/comments`, method: 'POST', data: { content } }).then(normalizeComment)
