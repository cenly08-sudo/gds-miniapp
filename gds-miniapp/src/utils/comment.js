/**
 * 评论字段归一化
 *
 * 背景：云函数 addComment / mock 数据 / 展示组件三方的字段口径不一致——
 *  - 云端 posts_comments / yards_comments 集合写的是 authorName / authorAvatar
 *  - mock 数据与展示组件（帖子详情、院子评论弹层）用的是 userName / avatar
 * 结果云端模式下评论头像、昵称空白。
 *
 * 这里作为评论数据的统一出口：保留云端原字段，同时补齐展示字段，
 * 兼容 mock / 云端 / 新旧历史数据，避免任何一条链路漏改导致空白。
 */

const DEFAULT_NAME = '耕读者'

/** 把任意来源的评论对象归一成展示组件可直接消费的结构 */
export function normalizeComment(input) {
  if (!input || typeof input !== 'object') return input
  const c = { ...input }

  const name = c.userName || c.authorName || c.nickname || c.nickName
  const avatar = c.avatar || c.authorAvatar || c.userAvatar || c.headImgUrl

  if (name) {
    c.userName = name
    c.authorName = c.authorName || name
  }
  if (avatar) {
    c.avatar = avatar
    c.authorAvatar = c.authorAvatar || avatar
  }

  // 组件侧不再需要兜底，缺省值在这里统一给
  if (!c.userName) c.userName = DEFAULT_NAME
  if (!c.authorName) c.authorName = c.userName
  if (!c.avatar) c.avatar = ''

  return c
}

/** 归一化评论列表 */
export function normalizeComments(list) {
  return Array.isArray(list) ? list.map(normalizeComment) : []
}
