import request from '@/utils/request'
import { USE_MOCK } from '@/env'
import { cloudQuery } from '@/utils/cloud-query'
import { mockDirect } from '@/utils/mock-direct'

/**
 * 全局搜索：跨 帖子 / 院子 / 商品 聚合
 * @param {object} params { keyword }
 * @returns {Promise<{posts:Array,yards:Array,foods:Array}>}
 */
export const globalSearch = async ({ keyword }) => {
  if (USE_MOCK) return request({ url: '/search', data: { keyword } })

  const [p, y, f] = await Promise.all([
    cloudQuery('posts', { keyword, limit: 20 }, null),
    cloudQuery('yards', { keyword, limit: 20 }, null),
    cloudQuery('foods', { keyword, limit: 20 }, null),
  ])

  const res = {
    posts: p.list || [],
    yards: y.list || [],
    foods: f.list || [],
  }
  // 三路全空（云库未灌数据 / 云端异常）→ 退回本地演示搜索，别让用户搜了个寂寞
  if (!res.posts.length && !res.yards.length && !res.foods.length) {
    return mockDirect({ url: '/search', data: { keyword } })
  }
  return res
}
