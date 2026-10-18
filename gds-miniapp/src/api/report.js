import request from '@/utils/request'
import { USE_MOCK } from '@/env'

/* ------------------------------------------------------------------ *
 * 举报 / 屏蔽 API
 * ------------------------------------------------------------------ */

/** 提交举报 */
export const submitReport = (data) =>
  request({ url: '/reports', method: 'POST', data })

/** 举报列表（admin） */
export const getReports = (params) =>
  USE_MOCK
    ? request({ url: '/reports', data: params })
    : request({ url: '/reports', data: params })

/** 处理举报（admin） */
export const handleReport = (id, data) =>
  request({ url: `/reports/${id}/handle`, method: 'POST', data })

/** 屏蔽某用户 */
export const blockUser = (userId) =>
  request({ url: '/users/me/block', method: 'POST', data: { userId } })

/** 取消屏蔽 */
export const unblockUser = (userId) =>
  request({ url: `/users/me/block/${userId}`, method: 'DELETE' })

/** 我的屏蔽名单 */
export const getMyBlocks = () =>
  request({ url: '/users/me/blocks' })
