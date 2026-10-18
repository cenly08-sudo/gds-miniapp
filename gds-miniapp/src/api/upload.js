/**
 * 上传 API 层（业务入口）
 *
 * 分工：
 *   utils/upload.js —— 纯能力（选文件 / 压缩 / 取凭证 / 直传 / 缓存），无 UI
 *   api/upload.js   —— 业务语义 + 交互反馈（loading、失败提示、重试引导）
 *
 * 页面里优先用 pickAndUploadImages / uploadSingle 这类「带反馈」的入口，
 * 少写一堆 showLoading / hideLoading / try-catch 样板。
 */

import { USE_UPLOAD } from '@/env'
import * as up from '@/utils/upload'

/** 是否已开启真实上传（页面可据此展示「演示模式」提示） */
export const uploadEnabled = USE_UPLOAD

/* ---- 能力层透传：页面直接 import 自这里，不必再去记 utils 路径 ---- */
export const pickImages = up.pickImages
export const pickAudio = up.pickAudio
export const compressImage = up.compressImage
export const uploadImage = up.uploadImage
export const uploadImages = up.uploadImages
export const uploadAudio = up.uploadAudio
export const buildUrl = up.buildUrl
export const thumbUrl = up.thumbUrl
export const cachedAudioUrl = up.cachedAudioUrl
export const clearAudioCache = up.clearAudioCache
export const extOf = up.extOf
export const isCloudKey = up.isCloudKey

/* ------------------------------------------------------------------ *
 * 带交互反馈的上传
 * ------------------------------------------------------------------ */

function showUploading(percent) {
  uni.showLoading({ title: percent ? `上传中 ${percent}%` : '上传中…', mask: true })
}

function toastFail(message) {
  uni.showToast({ title: message || '上传失败，请重试', icon: 'none', duration: 2500 })
}

/**
 * 批量上传（内部用，已做 loading 与失败汇总）
 * @returns {Promise<string[]>} 成功的地址列表（失败的已剔除并提示）
 */
async function uploadWithFeedback(paths, opts = {}) {
  if (!USE_UPLOAD) return paths.slice()

  showUploading(0)
  let lastTick = 0
  try {
    const { urls, failed } = await up.uploadImages(paths, {
      ...opts,
      onProgress: (p) => {
        // 节流：每 10% 才刷一次 loading 文案，避免频繁重绘
        if (p - lastTick >= 10 || p === 100) {
          lastTick = p
          showUploading(p)
        }
      },
    })
    uni.hideLoading()

    if (failed.length && urls.length) {
      uni.showToast({ title: `${paths.length} 张里 ${failed.length} 张失败`, icon: 'none', duration: 2500 })
    } else if (failed.length && !urls.length) {
      toastFail(failed[0].error && failed[0].error.message)
    }
    return urls
  } catch (e) {
    uni.hideLoading()
    toastFail(e.message)
    return []
  }
}

/**
 * 【最常用】选图 → 上传 → 返回地址数组
 * @param {object} opts { count, onDone }
 * @returns {Promise<string[]>}
 */
export async function pickAndUploadImages({ count = 9 } = {}) {
  const paths = await up.pickImages({ count })
  if (!paths.length) return [] // 用户取消
  return uploadWithFeedback(paths)
}

/**
 * 上传单张（头像 / 空间背景 / 店铺资质）
 * @returns {Promise<string>} 成功返回地址，失败返回 ''
 */
export async function uploadSingle(filePath, opts = {}) {
  if (!filePath) return ''
  if (!USE_UPLOAD) return filePath
  showUploading(0)
  try {
    const url = await up.uploadImage(filePath, {
      ...opts,
      onProgress: (p) => showUploading(p),
    })
    uni.hideLoading()
    return url
  } catch (e) {
    uni.hideLoading()
    toastFail(e.message)
    return ''
  }
}

/**
 * 选音频 → 上传（背景音乐）
 * @returns {Promise<{url, name, size}|null>} 取消返回 null
 */
export async function pickAndUploadAudio() {
  const file = await up.pickAudio()
  if (!file) return null

  if (!USE_UPLOAD) {
    uni.showToast({ title: '演示模式：仅保留本地音频', icon: 'none' })
    return { url: file.path, name: file.name, size: file.size }
  }

  // 客户端先卡一道大小，别等传到一半才被服务端拒绝（浪费用户流量）
  // ⚠️ 钉到 10MB：与微信 mediaCheckAsync 单文件上限对齐（backend cos-sign 同源）。
  const MAX = 10 * 1024 * 1024
  if (file.size > MAX) {
    toastFail(`音频不能超过 ${MAX / 1048576}MB，当前 ${(file.size / 1048576).toFixed(1)}MB`)
    return null
  }

  showUploading(0)
  try {
    const r = await up.uploadAudio(file, { onProgress: (p) => showUploading(p) })
    uni.hideLoading()
    uni.showToast({ title: '音频上传完成', icon: 'success' })
    return r
  } catch (e) {
    uni.hideLoading()
    toastFail(e.message)
    return null
  }
}

/**
 * 把「发布帖子」的图片数组做一次归一
 * 兼容三种来源：本地临时路径（未开启上传）、CDN 地址、历史完整 URL
 * @param {string[]} list
 * @returns {string[]} 可直接入库的地址数组
 */
export function normalizeImages(list = []) {
  return list
    .filter((x) => typeof x === 'string' && x)
    .map((x) => (up.isCloudKey(x) ? up.buildUrl(x) : x))
}

export default {
  uploadEnabled,
  pickImages,
  pickAudio,
  pickAndUploadImages,
  pickAndUploadAudio,
  uploadSingle,
  uploadImage,
  uploadImages,
  uploadAudio,
  normalizeImages,
  buildUrl,
  thumbUrl,
  cachedAudioUrl,
  clearAudioCache,
}
