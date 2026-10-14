import request from '@/utils/request'
import { USE_MOCK } from '@/env'
import { cloudQuery } from '@/utils/cloud-query'

/**
 * 收藏体系（帖子 / 商品 / 房源 三合一）
 * type: 'post' | 'food' | 'yard'
 */

/** 切换收藏状态 */
export const toggleFavorite = (type, id) =>
  request({ url: `/favorites/${type}/${id}/toggle`, method: 'POST' })

/**
 * 我的收藏列表
 * @param {string} type 'all' | 'post' | 'food' | 'yard'
 */
export const getFavorites = (type = 'all') =>
  USE_MOCK
    ? request({ url: '/favorites', data: { type } })
    : cloudQuery('favorites', { where: { type }, limit: 200 }).then((r) => {
        const list = r.list || []
        const out = { posts: [], foods: [], yards: [], total: list.length }
        list.forEach((item) => {
          if (item.targetType === 'post') out.posts.push(item.target)
          else if (item.targetType === 'food') out.foods.push(item.target)
          else if (item.targetType === 'yard') out.yards.push(item.target)
        })
        return out
      })
