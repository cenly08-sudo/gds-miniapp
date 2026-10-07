/**
 * 统一请求封装
 * - 统一带 token
 * - 统一错误码处理（401 清登录态）
 * - 骨架期走 mock（USE_MOCK = true），接后端后自动切到 uni.request
 *
 * 后端约定返回体：{ code: 0, data: any, message: '' }
 * code === 0 / 200 视为成功。
 */

import { BASE_URL, TIMEOUT, USE_MOCK, MOCK_DELAY } from '@/env'
import { getToken, clearToken } from '@/utils/storage'
import mockDispatch from '@/mock'

let toastLock = false
function toastOnce(msg) {
  if (toastLock) return
  toastLock = true
  uni.showToast({ title: msg, icon: 'none' })
  setTimeout(() => (toastLock = false), 1500)
}

/** 真实网络请求 */
function realRequest({ url, method = 'GET', data = {}, header = {} }) {
  return new Promise((resolve, reject) => {
    const token = getToken()
    uni.request({
      url: BASE_URL + url,
      method,
      data,
      timeout: TIMEOUT,
      header: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...header,
      },
      success(res) {
        const { statusCode, data: body } = res
        if (statusCode === 401) {
          clearToken()
          toastOnce('登录已过期，请重新进入')
          reject({ code: 401, message: '登录已过期' })
          return
        }
        if (statusCode < 200 || statusCode >= 300) {
          reject({ code: statusCode, message: (body && body.message) || '请求失败' })
          return
        }
        // 兼容两种返回：包了 { code, data } 或直接返回业务数据
        if (body && typeof body === 'object' && 'code' in body) {
          if (body.code === 0 || body.code === 200) resolve(body.data)
          else reject({ code: body.code, message: body.message || '请求失败' })
        } else {
          resolve(body)
        }
      },
      fail(err) {
        reject({ code: -1, message: '网络异常，请稍后重试', detail: err })
      },
    })
  })
}

/** mock 请求 */
function mockRequest(options) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      try {
        const result = mockDispatch(options)
        if (result && result.__error) reject(result)
        else resolve(result)
      } catch (e) {
        console.error('[gds] mock 处理异常', e)
        reject({ code: -2, message: 'mock 处理异常', detail: e })
      }
    }, MOCK_DELAY)
  })
}

export default function request(options) {
  if (USE_MOCK) return mockRequest(options)
  return realRequest(options)
}

/** 便捷方法 */
export const get = (url, data) => request({ url, method: 'GET', data })
export const post = (url, data) => request({ url, method: 'POST', data })
export const put = (url, data) => request({ url, method: 'PUT', data })
export const del = (url, data) => request({ url, method: 'DELETE', data })
