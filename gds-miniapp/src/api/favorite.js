import request from '@/utils/request'
import { USE_MOCK, USE_CLOUD_CONTENT } from '@/env'
import { cloudQuery } from '@/utils/cloud-query'
import { contentWrite } from '@/utils/cloud-write'
import { mockDirect } from '@/utils/mock-direct'

/**
 * 收藏体系（帖子 / 商品 / 房源 三合一）
 * type: 'post' | 'food' | 'yard'
 */

/** 内容域（UGC）上云开关 */
const CONTENT_CLOUD = !USE_MOCK || USE_CLOUD_CONTENT

/**
 * 切换收藏状态
 * @param {string} type 'post' | 'food' | 'yard'
 * @param {string} id 目标 id
 * @param {object} [target] 目标快照（云端冗余存一份，避免列表页再回查）
 */
export const toggleFavorite = (type, id, target = null) =>
  CONTENT_CLOUD
    ? contentWrite('favorite.toggle', { type, id, target })
    : request({ url: `/favorites/${type}/${id}/toggle`, method: 'POST' })

/**
 * 我的收藏列表
 * @param {string} type 'all' | 'post' | 'food' | 'yard'
 */
export const getFavorites = (type = 'all') => {
  // ⚠️ 与 toggleFavorite 同源：读的开关必须和写一致，
  //    否则会出现「收藏成功了但列表里看不到」
  if (!CONTENT_CLOUD) return request({ url: '/favorites', data: { type } })
  // 云端取不到（空库 / 失败）→ 直接用本地 mock 的结构，避免返回空壳
  return cloudQuery('favorites', { where: { type }, limit: 200 }, null).then((r) => {
    const list = r.list || []
    if (!list.length) return mockDirect({ url: '/favorites', data: { type } })
    const out = { posts: [], foods: [], yards: [], total: list.length }
    list.forEach((item) => {
      if (item.targetType === 'post') out.posts.push(item.target)
      else if (item.targetType === 'food') out.foods.push(item.target)
      else if (item.targetType === 'yard') out.yards.push(item.target)
    })
    return out
  })
}
