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

/**
 * 编辑已发布的帖子
 *
 * ⚠️ 只更新内容类字段：title / content / images / topicKey / audio / 挂链。
 *    作者、点赞数、审核结论等一律不在这条链路上改 —— 那是别的接口的事，
 *    混在 PUT 里会出现「改标题顺便把自己的帖子刷成已通过」这种越权口子。
 */
export const updatePost = (id, data) => request({ url: `/posts/${id}`, method: 'PUT', data })

/** 点赞 / 取消点赞 */
export const toggleLike = (id) => request({ url: `/posts/${id}/like`, method: 'POST' })

/** 评论列表 */
export const getComments = (id) => request({ url: `/posts/${id}/comments` })

/** 发表评论 */
export const addComment = (id, content) =>
  request({ url: `/posts/${id}/comments`, method: 'POST', data: { content } })

/** 分享回调（用于服务端计数入池判定） */
export const reportShare = (id) => request({ url: `/posts/${id}/share`, method: 'POST' })

/** 单帖热度：浏览 + 点赞×2 + 分享×3 */
const heatOf = (p) => (p.views || 0) + (p.likes || 0) * 2 + (p.shares || 0) * 3

/** 由帖子 / 院子原始列表聚合出三大榜单
 * - posts：按热度降序
 * - authors：按 authorId 聚合（总热度 + 作品数 + 总赞）
 * - yards：按互动综合指数（赞 + 分享×2 + 评论×5）降序
 */
function aggregateRankings(posts = [], yards = []) {
  const postRank = posts
    .slice()
    .sort((a, b) => heatOf(b) - heatOf(a))
    .map((x, i) => ({ ...x, rank: i + 1, heat: heatOf(x) }))

  const amap = {}
  posts.forEach((x) => {
    const k = x.authorId
    if (!amap[k]) {
      amap[k] = {
        authorId: k,
        authorName: x.authorName,
        authorAvatar: x.authorAvatar,
        authorLevel: x.authorLevel,
        heat: 0,
        likes: 0,
        posts: 0,
      }
    }
    amap[k].heat += heatOf(x)
    amap[k].likes += x.likes || 0
    amap[k].posts += 1
  })
  const authorRank = Object.values(amap)
    .sort((a, b) => b.heat - a.heat)
    .map((x, i) => ({ ...x, rank: i + 1 }))

  const yardHeat = (y) => (y.likeCount || 0) + (y.shareCount || 0) * 2 + (y.commentCount || 0) * 5
  const yardRank = yards
    .slice()
    .sort((a, b) => yardHeat(b) - yardHeat(a))
    .map((x, i) => ({ ...x, rank: i + 1, heat: yardHeat(x) }))

  return { posts: postRank, authors: authorRank, yards: yardRank }
}

/** 耕读榜单（帖子 / 作者 / 院子 TOP 排行） */
export const getRankings = () => {
  if (USE_MOCK) return request({ url: '/rankings' })
  // 真实云模式：拉全量后客户端聚合（对齐 mock 返回结构）
  return Promise.all([
    cloudQuery('posts', { limit: 1000 }),
    cloudQuery('yards', { limit: 1000 }),
  ]).then(([pr, yr]) => aggregateRankings(pr.list || [], yr.list || []))
}
