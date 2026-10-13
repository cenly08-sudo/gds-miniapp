import request from '@/utils/request'
import { USE_MOCK } from '@/env'
import { cloudQuery } from '@/utils/cloud-query'

/**
 * 全局搜索：跨 帖子 / 院子 / 商品 聚合
 * @param {object} params { keyword }
 * @returns {Promise<{posts:Array,yards:Array,foods:Array}>}
 */
export const globalSearch = ({ keyword }) => {
  if (USE_MOCK) return request({ url: '/search', data: { keyword } })
  return Promise.all([
    cloudQuery('posts', { keyword, limit: 20 }),
    cloudQuery('yards', { keyword, limit: 20 }),
    cloudQuery('foods', { keyword, limit: 20 }),
  ]).then(([p, y, f]) => ({
    posts: p.list || [],
    yards: y.list || [],
    foods: f.list || [],
  }))
}
