/**
 * 直连本地 mock 引擎（不受 USE_MOCK 开关影响）
 *
 * 为什么需要它：
 *   utils/request.js 里 USE_MOCK=false 时 request() 会走真实网络打到
 *   BASE_URL（api.gengdushe.com 目前是占位域名，根本不存在）。
 *   而「云端失败兜底」这条路径恰恰要在 USE_MOCK=false 时也能拿本地演示数据，
 *   所以兜底不能直接调 request()，必须绕开开关直接进 mock 引擎。
 *
 * 返回结构与 request() 一致：业务数据 或 { __error: true, code, message }
 */
import mockDispatch from '@/mock'

export function mockDirect(options) {
  return Promise.resolve().then(() => mockDispatch(options))
}

/** 只取列表：失败时退化为空数组，保证页面不炸 */
export async function mockList(options) {
  try {
    const r = await mockDirect(options)
    if (r && r.__error) return []
    if (Array.isArray(r)) return r
    if (r && Array.isArray(r.list)) return r.list
    return []
  } catch (e) {
    console.warn('[gds] mock 兜底取数失败:', (e && e.message) || e)
    return []
  }
}
