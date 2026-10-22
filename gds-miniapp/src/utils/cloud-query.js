/**
 * 走云函数 dataQuery 读取云数据库集合（真实模式 USE_MOCK=false 使用）
 * 返回结构与 mock 的 paginate 对齐：{ list, page, pageSize, total, hasMore }
 * 这样列表页（food-index / yard-index / plaza）无需改动消费逻辑。
 *
 * 兼容两类入参：
 *  - 底层参数：{ where, orderBy:{field,dir}, page, pageSize, limit }
 *  - 业务参数（列表页透传）：{ category, keyword, sort } —— 自动映射为 where / orderBy / keyword
 */
export function cloudQuery(collection, params = {}) {
  const {
    where = {},
    orderBy,
    pageSize = 20,
    limit,
    category,
    keyword,
    sort,
  } = params

  const lmt = limit || pageSize

  // 业务参数 → 查询条件
  const mergedWhere = { ...where }
  if (category && category !== 'all') mergedWhere.category = category

  let ob = orderBy
  if (!ob && sort) {
    if (sort === 'priceAsc') ob = { field: 'price', dir: 'asc' }
    else if (sort === 'priceDesc') ob = { field: 'price', dir: 'desc' }
    else if (sort === 'sales') ob = { field: 'sales', dir: 'desc' }
  }

  return new Promise((resolve, reject) => {
    if (!wx.cloud) {
      reject(new Error('wx.cloud 不可用（真实云库仅微信端支持）'))
      return
    }
    const data = { collection, where: mergedWhere, limit: lmt }
    if (ob && ob.field) data.orderBy = ob
    if (keyword) data.keyword = keyword
    wx.cloud.callFunction({
      name: 'dataQuery',
      data,
      success: (res) => {
        const result = res.result || {}
        const list = result.list || []
        resolve({
          list,
          page: 1,
          pageSize: lmt,
          total: result.total || list.length,
          hasMore: list.length >= lmt,
        })
      },
      fail: (err) => reject(err),
    })
  })
}
