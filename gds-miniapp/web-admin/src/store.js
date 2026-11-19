/** 轻量全局状态：登录管理员 + 全局提示 */
import { reactive } from 'vue'
import { getAdmin, getToken } from './api/client'

export const store = reactive({
  admin: getAdmin(),
  token: getToken(),
  page: 'dashboard',
  toast: null, // { type:'ok'|'err', text }
  _toastTimer: null,
})

export function isLogin() {
  return !!(store.token && store.admin)
}

export function showToast(text, type = 'ok') {
  store.toast = { type, text }
  clearTimeout(store._toastTimer)
  store._toastTimer = setTimeout(() => { store.toast = null }, 2600)
}

export function navigate(page) {
  store.page = page
  window.location.hash = '#' + page
}

export function syncFromStorage() {
  store.admin = getAdmin()
  store.token = getToken()
}
