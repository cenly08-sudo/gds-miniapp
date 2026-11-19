/**
 * 云函数调用封装（写操作 / 支付 / 我的数据 走云）
 * 与 cloud-query.js（只读）互补：本封装处理写/支付类调用。
 *
 * 云函数统一返回体约定：
 *   { ok: true, ... }            → 成功，resolve 整个 result
 *   { ok: false, message, code } → 失败，reject（携带 message）
 * （csSync / createBooking / orderX 系列均遵循此约定）
 */
import { CLOUD_ENV } from '@/env'

export function cloudCall(name, data = {}) {
  return new Promise((resolve, reject) => {
    if (typeof wx === 'undefined' || !wx.cloud) {
      reject(new Error('微信云开发不可用，请重新打开小程序'))
      return
    }
    // 某些真机冷启动时 App.vue 的 onLaunch 与页面初始化存在时序差，
    // 上传页先到一步会导致 callFunction 直接失败。这里再兜底初始化一次。
    try {
      if (!wx.cloud.inited) {
        wx.cloud.init({ env: CLOUD_ENV, traceUser: false })
      }
    } catch (e) {
      reject(new Error(`微信云开发初始化失败：${e.errMsg || e.message || e}`))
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
