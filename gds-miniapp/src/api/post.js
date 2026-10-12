import request from '@/utils/request'
import { USE_MOCK } from '@/env'
import { cloudQuery } from '@/utils/cloud-query'

/**
 * 帖子列表
 * @param {object} params { sort: 'hot'|'new', topic, keyword, plaza: boolean, authorId, page, pageSize }
 */
export const getPosts = (params) =>
  USE_MOCK ? request({ url: '/posts', data: params }) : cloudQuery('posts', params)

/** 帖子详情 */
export const getPostDetail = (id) =>
  USE_MOCK
    ? request({ url: `/posts/${id}` })
    : cloudQuery('posts', { where: { id }, limit: 1 }).then((r) => (r.list && r.list[0]) || null)

/** 发布帖子 */
export const createPost = (data) => request({ url: '/posts', method: 'POST', data })

/** 点赞 / 取消点赞 */
export const toggleLike = (id) => request({ url: `/posts/${id}/like`, method: 'POST' })

/** 评论列表 */
export const getComments = (id) => request({ url: `/posts/${id}/comments` })

/** 发表评论 */
export const addComment = (id, content) =>
  request({ url: `/posts/${id}/comments`, method: 'POST', data: { content } })

/** 分享回调（用于服务端计数入池判定） */
export const reportShare = (id) => request({ url: `/posts/${id}/share`, method: 'POST' })
