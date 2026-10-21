/**
 * 登录态管理
 * 骨架期：silentLogin 直接返回 mock 用户。
 * 真实阶段（微信）：uni.login 拿 code → 后端 code2session → 返回自定义登录态 token。
 * 支付宝端：my.getAuthCode + 后端换 session。
 */

import { USE_MOCK } from '@/env'
import { setToken, setUserInfo, getToken, getUserInfo, clearToken, clearUserInfo } from '@/utils/storage'
import { loginApi } from '@/api/user'
import { ROLE_PERMISSIONS, ROLE_LABELS } from '@/constants'

/**
 * 静默登录（进入 App 即调用，不弹授权）
 * @returns {Promise<object>} 用户信息
 */
export async function silentLogin() {
  // 已有本地登录态，先用着
  // ⚠️ 修复：缓存的「游客」态不再直接复用 —— 否则点「登录」永远走不到真登录（表现为没反应）
  const cachedToken = getToken()
  const cachedUser = getUserInfo()
  if (cachedToken && cachedUser && cachedUser.role && cachedUser.role !== 'guest') return cachedUser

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
    if (profile) {
      setUserInfo(profile)
      // 通知全局（App.vue 监听后同步 pinia store，避免页面停留游客态）
      if (typeof uni !== 'undefined') uni.$emit('gds:user-logged-in', profile)
    }
    return profile
  } catch (e) {
    console.warn('[gds] 静默登录失败', e)
    return null
  }
}

/** 是否已登录（基于角色，游客=guest 视为未登录） */
export const isLogin = () => {
  const u = getUserInfo()
  return !!(u && u.role && u.role !== 'guest')
}

/** 当前角色 */
export const currentRole = () => {
  const u = getUserInfo()
  return (u && u.role) || 'guest'
}

/** 登录成功后给用户即时反馈（修复「点了登录没反应」的体验黑洞） */
function afterGuardLogin() {
  return silentLogin().then((u) => {
    if (u && u.role && u.role !== 'guest') {
      uni.showToast({ title: '登录成功，请再试一次', icon: 'none', duration: 2000 })
      return true
    }
    uni.showToast({ title: '登录失败，请稍后重试', icon: 'none' })
    return false
  })
}

/**
 * 角色权限守卫：检查当前角色是否拥有某权限点。
 * 无权限时弹提示（游客引导登录，其他角色提示无权限），返回 false。
 * @param {string} perm 权限点：post | review | manageYard | manageMember | dashboard | order | book | interact
 * @returns {boolean} 是否放行
 */
export function requireRole(perm, opts = {}) {
  const role = currentRole()
  const allowed = (ROLE_PERMISSIONS[role] || []).includes(perm)
  if (allowed) return true
  const isGuest = role === 'guest'
  uni.showModal({
    title: opts.title || (isGuest ? '需要登录' : '暂无权限'),
    content: opts.content || (isGuest ? '该功能需要先登录，是否立即登录？' : '当前角色（' + (ROLE_LABELS[role] || '游客') + '）暂无该操作权限'),
    success: ({ confirm }) => {
      if (confirm && isGuest) afterGuardLogin()
    },
  })
  return false
}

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
      if (confirm) afterGuardLogin()
    },
  })
  return false
}
