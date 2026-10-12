/**
 * 走云函数 dataQuery 读取云数据库集合（真实模式 USE_MOCK=false 使用）
 * 返回结构与 mock 的 paginate 对齐：{ list, page, pageSize, total, hasMore }
 * 这样列表页（food-index / yard-index / plaza）无需改动消费逻辑。
 */
export function cloudQuery(collection, { where = {}, orderBy, page = 1, pageSize = 20, limit } = {}) {
  const lmt = limit || pageSize
  return new Promise((resolve, reject) => {
    if (!wx.cloud) {
      reject(new Error('wx.cloud 不可用（真实云库仅微信端支持）'))
      return
    }
    wx.cloud.callFunction({
      name: 'dataQuery',
      data: { collection, where, orderBy, limit: lmt },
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
