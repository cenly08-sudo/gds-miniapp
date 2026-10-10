/**
 * 隐私协议首次同意状态管理
 *
 * 微信小程序合规要求：
 * - 用户首次进入"涉及个人信息"的功能（AI 客服、定位、订阅消息等）时
 *   必须先弹隐私协议，用户点击"同意"后才能继续
 * - 同意状态需落本地存储，避免每次都弹
 * - 用户可随时在"设置"中撤回（清掉本地状态）
 */

import { getStorage, setStorage, removeStorage } from '@/utils/storage'

/** 业务 key 常量：哪个功能用哪个 key */
export const PRIVACY_KEYS = {
  CS_CHAT: 'privacy_cs_chat_v1',       // AI 客服首次同意
  // 后续可加：LOCATION / SUBSCRIBE / MUSIC_GEN 等
}

const get = (key) => {
  const v = getStorage(key)
  if (v && typeof v === 'object' && v.accepted === true) return v
  return null
}

const set = (key, extra = {}) => {
  setStorage(key, { accepted: true, acceptedAt: Date.now(), ...extra })
}

/** 是否已同意某项协议 */
export const hasAccepted = (key) => !!get(key)

/** 标记同意 */
export const markAccepted = (key, extra) => set(key, extra)

/** 撤销同意（用户撤回时调） */
export const resetAccepted = (key) => removeStorage(key)

/** 撤销全部（账号注销 / 清除缓存） */
export const resetAll = () => {
  Object.values(PRIVACY_KEYS).forEach(resetAccepted)
}
