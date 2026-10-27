import request from '@/utils/request'
import { USE_MOCK, USE_CLOUD_CONTENT } from '@/env'
import { cloudQuery } from '@/utils/cloud-query'
import { contentWrite } from '@/utils/cloud-write'
import { mockDirect } from '@/utils/mock-direct'

/* ------------------------------------------------------------------ *
 * 举报 / 屏蔽 API
 *
 * 读：mock 模式走本地；上云后走 reports 集合，云端空/失败退回本地。
 * 写：上云后统一走云函数 contentWrite（服务端绑定 openid + 文本二次过审），
 *     不落本地 mock，避免「本地有、云端没有」的数据分叉。
 * ------------------------------------------------------------------ */

const CONTENT_CLOUD = !USE_MOCK || USE_CLOUD_CONTENT

/** 提交举报 */
export const submitReport = (data) =>
  CONTENT_CLOUD
    ? contentWrite('report.submit', data)
    : request({ url: '/reports', method: 'POST', data })

/** 举报列表（admin） */
export const getReports = (params) =>
  CONTENT_CLOUD
    ? cloudQuery('reports', params, () => mockDirect({ url: '/reports', data: params }))
    : request({ url: '/reports', data: params })

/** 处理举报（admin） */
export const handleReport = (id, data) =>
  CONTENT_CLOUD
    ? contentWrite('report.handle', { id, ...data })
    : request({ url: `/reports/${id}/handle`, method: 'POST', data })

/** 屏蔽某用户 */
export const blockUser = (userId) =>
  CONTENT_CLOUD
    ? contentWrite('user.block', { userId })
    : request({ url: '/users/me/block', method: 'POST', data: { userId } })

/** 取消屏蔽 */
export const unblockUser = (userId) =>
  CONTENT_CLOUD
    ? contentWrite('user.unblock', { userId })
    : request({ url: `/users/me/block/${userId}`, method: 'DELETE' })

/** 我的屏蔽名单 */
export const getMyBlocks = () =>
  CONTENT_CLOUD
    ? cloudQuery('user_blocks', { where: {}, limit: 200 }, () =>
      mockDirect({ url: '/users/me/blocks' })
    ).then((r) => r.list || [])
    : request({ url: '/users/me/blocks' })
