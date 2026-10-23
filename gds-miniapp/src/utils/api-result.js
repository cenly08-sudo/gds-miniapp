/**
 * 统一接口返回值的「业务错误」处理
 *
 * 为什么需要：
 *   云函数 / mock 的失败统一返回 `{ ok:false, message }`，而不是抛异常。
 *   页面里只写 try/catch 会形同虚设 —— 失败走进 `res.xxx` 的解构里，
 *   报的是「Cannot read properties of undefined」这种看不懂的错，
 *   而不是服务端给的「该商品不在团购清单里」。
 *
 * 用法：const r = await unwrap(groupDetail(id), '加载失败')
 */
export function unwrap(res, fallback = '操作失败') {
  if (!res) throw new Error(fallback)
  if (res.ok === false) throw new Error(res.message || fallback)
  return res
}

/** 只判成功与否，用于不关心返回体只有「成功/失败」两态的回调 */
export function assertOk(res, fallback = '操作失败') {
  unwrap(res, fallback)
  return true
}
