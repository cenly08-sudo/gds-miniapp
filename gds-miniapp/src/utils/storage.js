/**
 * 本地存储封装
 * key 统一加 gds_ 前缀，避免多小程序/多环境串数据。
 */

const PREFIX = 'gds_'

export function setStorage(key, value) {
  try {
    uni.setStorageSync(PREFIX + key, value)
  } catch (e) {
    console.warn('[gds] setStorage 失败', key, e)
  }
}

export function getStorage(key, def = '') {
  try {
    const v = uni.getStorageSync(PREFIX + key)
    return v === '' || v === undefined || v === null ? def : v
  } catch (e) {
    return def
  }
}

export function removeStorage(key) {
  try {
    uni.removeStorageSync(PREFIX + key)
  } catch (e) {
    /* ignore */
  }
}

/* ---- token ---- */
export const getToken = () => getStorage('token', '')
export const setToken = (t) => setStorage('token', t)
export const clearToken = () => removeStorage('token')

/* ---- 用户信息 ---- */
export const getUserInfo = () => getStorage('userInfo', null)
export const setUserInfo = (u) => setStorage('userInfo', u)
export const clearUserInfo = () => removeStorage('userInfo')

/* ---- 发帖草稿 ---- */
export const getDraft = () => getStorage('postDraft', null)
export const setDraft = (d) => setStorage('postDraft', d)
export const clearDraft = () => removeStorage('postDraft')
