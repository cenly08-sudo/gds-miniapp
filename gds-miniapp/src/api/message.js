import request from '@/utils/request'
import { USE_MOCK } from '@/env'
import { cloudQuery } from '@/utils/cloud-query'

/** 消息列表 @param {object} params { page, pageSize } */
export const getNotifications = (params) =>
  USE_MOCK ? request({ url: '/notifications', data: params }) : cloudQuery('notifications', params)

/** 未读数量 */
export const getUnreadCount = () =>
  USE_MOCK ? request({ url: '/notifications/unread-count' }) : cloudQuery('notifications', { where: { isRead: false } }).then((r) => ({ count: (r.list || []).length }))

/** 标记单条已读 */
export const markNotificationRead = (id) =>
  request({ url: `/notifications/${id}/read`, method: 'POST' })

/** 全部已读 */
export const markAllRead = () =>
  request({ url: '/notifications/read-all', method: 'POST' })
