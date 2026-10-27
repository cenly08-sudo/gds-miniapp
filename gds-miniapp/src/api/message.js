import request from '@/utils/request'
import { USE_MOCK, USE_CLOUD_CONTENT } from '@/env'
import { cloudQuery } from '@/utils/cloud-query'
import { contentWrite } from '@/utils/cloud-write'
import { mockDirect } from '@/utils/mock-direct'

/** 内容域（UGC）上云开关 */
const CONTENT_CLOUD = !USE_MOCK || USE_CLOUD_CONTENT

/** 消息列表 @param {object} params { page, pageSize } */
export const getNotifications = (params) =>
  CONTENT_CLOUD
    ? cloudQuery('notifications', params, () => mockDirect({ url: '/notifications', data: params }))
    : request({ url: '/notifications', data: params })

/**
 * 未读数量
 *
 * ⚠️ mock 的 /notifications/unread-count 直接返回 { count }，不是列表，
 *    所以云端空/失败时直接原样退回 mock 的返回结构，不能再包一层 list。
 */
export const getUnreadCount = async () => {
  if (!CONTENT_CLOUD) return request({ url: '/notifications/unread-count' })
  const r = await cloudQuery('notifications', { where: { isRead: false }, limit: 100 }, null)
  if ((r.list || []).length) return { count: r.list.length }
  return mockDirect({ url: '/notifications/unread-count' })
}

/** 标记单条已读 */
export const markNotificationRead = (id) =>
  CONTENT_CLOUD
    ? contentWrite('notify.read', { id })
    : request({ url: `/notifications/${id}/read`, method: 'POST' })

/** 全部已读 */
export const markAllRead = () =>
  CONTENT_CLOUD
    ? contentWrite('notify.readAll', {})
    : request({ url: '/notifications/read-all', method: 'POST' })
