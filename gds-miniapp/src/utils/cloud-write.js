/**
 * 内容域 UGC 写操作封装（走云函数 contentWrite）
 *
 * 与 cloud-query.js 互补：那边只读，这边只写。
 * 所有 UGC 写操作都必须经过服务端二次校验 —— 前端 checkText 只是体验层，
 * 改个包就能绕过，真正的拦截点在云函数里。
 *
 * 非微信端（H5 / APP）没有 wx.cloud，直接 reject：
 * 宁可提示「当前端暂不支持」，也不要静默写进本地 mock 造成数据分叉。
 */
import { cloudCall } from '@/utils/cloud'
import { hasCloud } from '@/utils/cloud-query'

export function canWriteCloud() {
  return hasCloud()
}

/**
 * @param {string} action 见 backend/cloudfunctions/contentWrite/index.js 的 HANDLERS
 * @param {object} payload 业务参数
 * @returns {Promise<{ok:true,...}>}
 */
export function contentWrite(action, payload = {}) {
  if (!hasCloud()) {
    return Promise.reject(new Error('当前端不支持云开发写入（wx.cloud 不可用）'))
  }
  return cloudCall('contentWrite', Object.assign({ action }, payload))
}
