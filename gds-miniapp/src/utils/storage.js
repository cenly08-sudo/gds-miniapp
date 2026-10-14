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

/* ---- 发帖草稿（单草稿，向后兼容） ---- */
export const getDraft = () => getStorage('postDraft', null)
export const setDraft = (d) => setStorage('postDraft', d)
export const clearDraft = () => removeStorage('postDraft')

/* ---- 草稿箱（多草稿） ----
 * 结构：[{ id, title, content, images, topicKey, audio, linkedGoods, linkedYard, updatedAt }]
 * 上限 20 条，超出淘汰最旧的
 */
const DRAFT_BOX_KEY = 'postDraftBox'
const DRAFT_MAX = 20

export const getDraftBox = () => getStorage(DRAFT_BOX_KEY, []) || []

/** 保存/更新草稿；不传 id 则新建。返回该草稿 id */
export const saveDraftToBox = (payload, id) => {
  const list = getDraftBox().slice()
  const now = Date.now()
  if (id) {
    const idx = list.findIndex((d) => d.id === id)
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...payload, updatedAt: now }
      setStorage(DRAFT_BOX_KEY, list)
      return id
    }
  }
  const newId = 'd' + now + Math.floor(Math.random() * 1000)
  list.unshift({ ...payload, id: newId, updatedAt: now })
  // 超限淘汰最旧
  const trimmed = list.slice(0, DRAFT_MAX)
  setStorage(DRAFT_BOX_KEY, trimmed)
  return newId
}

export const getDraftById = (id) => getDraftBox().find((d) => d.id === id) || null

export const removeDraftFromBox = (id) => {
  const list = getDraftBox().filter((d) => d.id !== id)
  setStorage(DRAFT_BOX_KEY, list)
}

export const clearDraftBox = () => removeStorage(DRAFT_BOX_KEY)
