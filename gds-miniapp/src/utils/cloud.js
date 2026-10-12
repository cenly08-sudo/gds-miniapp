/**
 * 云函数调用封装（写操作 / 支付 / 我的数据 走云）
 * 与 cloud-query.js（只读）互补：本封装处理写/支付类调用。
 *
 * 云函数统一返回体约定：
 *   { ok: true, ... }            → 成功，resolve 整个 result
 *   { ok: false, message, code } → 失败，reject（携带 message）
 * （csSync / createBooking / orderX 系列均遵循此约定）
 */
export function cloudCall(name, data = {}) {
  return new Promise((resolve, reject) => {
    if (typeof wx === 'undefined' || !wx.cloud) {
      reject(new Error('wx.cloud 不可用'))
      return
    }
    wx.cloud.callFunction({
      name,
      data,
      success: (res) => {
        const r = res.result || {}
        if (r.ok === false || r.isError) {
          reject(Object.assign(new Error(r.message || '云函数执行失败'), r))
        } else {
          resolve(r)
        }
      },
      fail: (err) => reject(err || new Error('callFunction fail')),
    })
  })
}
