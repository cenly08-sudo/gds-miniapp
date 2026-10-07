/**
 * 登录态管理
 * 骨架期：silentLogin 直接返回 mock 用户。
 * 真实阶段（微信）：uni.login 拿 code → 后端 code2session → 返回自定义登录态 token。
 * 支付宝端：my.getAuthCode + 后端换 session。
 */

import { USE_MOCK } from '@/env'
import { setToken, setUserInfo, getToken, getUserInfo, clearToken, clearUserInfo } from '@/utils/storage'
import { loginApi } from '@/api/user'

/**
 * 静默登录（进入 App 即调用，不弹授权）
 * @returns {Promise<object>} 用户信息
 */
export async function silentLogin() {
  // 已有本地登录态，先用着
  const cachedToken = getToken()
  const cachedUser = getUserInfo()
  if (cachedToken && cachedUser) return cachedUser

  try {
    // mock 阶段：不真正调用 uni.login，loginApi 直接返回假用户
    let code = ''
    if (!USE_MOCK) {
      const res = await new Promise((resolve, reject) =>
        uni.login({ provider: 'weixin', success: resolve, fail: reject })
      )
      code = res.code
    }
    const user = await loginApi({ code })
    if (user && user.token) setToken(user.token)
    const profile = user && user.userInfo ? user.userInfo : user
    if (profile) setUserInfo(profile)
    return profile
  } catch (e) {
    console.warn('[gds] 静默登录失败', e)
    return null
  }
}

/** 是否已登录 */
export const isLogin = () => !!getToken()

/** 退出登录 */
export function logout() {
  clearToken()
  clearUserInfo()
}

/**
 * 需要登录才能继续的操作守卫
 * 未登录时引导去登录（骨架期 mock 用户始终存在，基本不会触发）
 */
export function requireLogin() {
  if (isLogin()) return true
  uni.showModal({
    title: '需要登录',
    content: '该功能需要先登录，是否立即登录？',
    success: ({ confirm }) => {
      if (confirm) silentLogin()
    },
  })
  return false
}
