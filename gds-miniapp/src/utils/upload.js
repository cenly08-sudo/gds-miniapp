/**
 * 文件上传工具（对象存储直传）
 *
 * 核心原则：**文件流不经过业务服务器**。
 * 服务端只签一份 15 分钟的临时凭证，手机拿到凭证后直连对象存储上传，
 * GB 级流量永远不落在我们的机器上——这是这个模块存在的全部意义。
 *
 * 两条取凭证通道（按平台自动选择）：
 *   微信端  → 云函数 getUploadToken（免域名备案，密钥放云函数环境变量）
 *   其他端  → 自建后端 POST /upload/policy（支付宝小程序 / APP / H5）
 *
 * 三种运行态：
 *   1. USE_UPLOAD=false（当前默认）→ 只选不传，保留本地临时路径，零依赖
 *   2. USE_UPLOAD=true  + 后端/云函数已配 COS → 真直传，返回 CDN 地址
 *   3. USE_UPLOAD=true  + 未配 COS        → 明确报错提示去哪配，不会静默失败
 *
 * 单位说明：本文件所有 size 均为**字节**，对外提示统一换算成 MB。
 */

import { USE_UPLOAD, BASE_URL, TIMEOUT, UPLOAD_IMG_QUALITY, UPLOAD_CONCURRENCY, COS } from '@/env'
import { getToken } from '@/utils/storage'
import { ensurePrivacyAuthorize } from '@/utils/privacy'
import { cloudCall } from '@/utils/cloud'

/** 后端返回的云端 key 前缀（只有这种才需要拼域名） */
const CLOUD_KEY_PREFIX = 'ugc/'

/** 明确的本地临时路径特征 —— 与 contentWrite 云函数 MEDIA_GUARD 同口径 */
const LOCAL_MEDIA_PATTERNS = [
  /^wxfile:\/\//i,
  /^file:\/\//i,
  /^blob:/i,
  /^data:/i,
  /^https?:\/\/tmp\//i,
  /^https?:\/\/localhost(:\d+)?\//i,
  /^https?:\/\/127\.0\.0\.1(:\d+)?\//i,
  /^\/tmp\//i,
  /^\/private\/var\//i,
  /^\/var\/mobile\//i,
]

/**
 * 是否为「未上传到云端」的本地临时媒体地址。
 * 前端仅供提前提示用（软闸）；真正的拦截在 contentWrite 云函数里（硬闸）。
 */
export function isLocalMediaUrl(url) {
  if (typeof url !== 'string') return false
  const s = url.trim()
  if (!s) return false
  if (LOCAL_MEDIA_PATTERNS.some((re) => re.test(s))) return true
  if (/^\/(?!\/)/.test(s)) return true
  return false
}

/** 对象存储上传超时（大文件比普通接口慢得多，单独给一个宽松值） */
const UPLOAD_TIMEOUT = 120000

/* ------------------------------------------------------------------ *
 * 基础工具
 * ------------------------------------------------------------------ */

/** 从路径里取后缀，统一小写、不带点。取不到时给默认值 */
export function extOf(path, fallback = 'jpg') {
  const m = String(path || '').match(/\.([a-zA-Z0-9]+)(?:\?|#|$)/)
  return m ? m[1].toLowerCase() : fallback
}

/** 是否是云端 key（需要拼域名），还是本地路径/完整 URL */
export function isCloudKey(v) {
  return typeof v === 'string' && v.indexOf(CLOUD_KEY_PREFIX) === 0
}

/**
 * key / 本地路径 / 完整 URL —— 统一转成可渲染的地址
 * 兼容三种历史数据：完整 URL、云端 key、本地临时路径
 */
export function buildUrl(key) {
  if (!key) return ''
  if (typeof key !== 'string') return ''
  if (isCloudKey(key)) {
    const domain = (COS.CDN_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/$/, '')
    if (domain) return `https://${domain}/${key}`
    if (COS.BUCKET && COS.REGION) {
      return `https://${COS.BUCKET}.cos.${COS.REGION}.myqcloud.com/${key}`
    }
    return key
  }
  return key
}

/** 给图片加 CDN 缩略图参数（列表页用，200px 小图省流量） */
export function thumbUrl(key, width = 200) {
  const url = buildUrl(key)
  if (!url || url.indexOf('myqcloud.com') === -1) return url
  // 万象优图接入后才生效；未开通时 COS 会忽略该参数直接返回原图，不会报错
  return url + (url.indexOf('?') === -1 ? '?' : '&') + `imageMogr2/thumbnail/${width}x`
}

/* ------------------------------------------------------------------ *
 * 文件选择
 * ------------------------------------------------------------------ */

/**
 * 选图片（三端统一）
 *
 * ⚠️ chooseImage 是**隐私接口**（相册读取 + 摄像头），提审前必须：
 *   ① 后台《用户隐私保护指引》声明「相册」「摄像头」；
 *   ② manifest.json → mp-weixin 打开 __usePrivacyCheck__。
 * 所以这里先过一次平台级授权，没同意就别调（调了也是 fail）。
 *
 * @param {object} opts { count, sourceType }
 * @returns {Promise<string[]>} 本地临时路径数组
 */
export async function pickImages({ count = 9, sourceType = ['album', 'camera'] } = {}) {
  const allowed = await ensurePrivacyAuthorize()
  if (!allowed) return []
  return new Promise((resolve, reject) => {
    uni.chooseImage({
      count,
      sizeType: ['compressed'], // 先让系统压一道，能省掉一半以上流量
      sourceType,
      success: (res) => resolve(res.tempFilePaths || []),
      fail: (err) => {
        // 用户主动取消不算失败，别弹错误
        const msg = (err && err.errMsg) || ''
        if (msg.indexOf('cancel') > -1) resolve([])
        else reject(new Error('选择图片失败'))
      },
    })
  })
}

/**
 * 选音频文件（只能是文件，不能是「媒体」——小程序没有选音频的媒体 API）
 *
 * ⚠️ wx.chooseMessageFile 是**隐私接口**（选中的文件），调用前必须先过平台级授权；
 * 非微信端 / 老基础库 / 已同意时 ensurePrivacyAuthorize() 直接放行，无额外弹窗。
 * @returns {Promise<{path, name, size}|null>}
 */
export async function pickAudio() {
  const allowed = await ensurePrivacyAuthorize()
  if (!allowed) return null

  // #ifdef MP-WEIXIN
  return new Promise((resolve, reject) => {
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['mp3', 'm4a', 'aac', 'wav'],
      success: (res) => {
        const f = (res.tempFiles || [])[0]
        if (!f) return resolve(null)
        resolve({ path: f.path, name: f.name || '', size: f.size || 0 })
      },
      fail: (err) => {
        const msg = (err && err.errMsg) || ''
        if (msg.indexOf('cancel') > -1) resolve(null)
        else reject(new Error('选择音频失败（需从微信聊天记录中选择文件）'))
      },
    })
  })
  // #endif

  // #ifdef H5
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'audio/mpeg,audio/mp4,audio/aac,audio/wav,.mp3,.m4a,.aac,.wav'
    input.onchange = () => {
      const f = input.files && input.files[0]
      if (!f) return resolve(null)
      resolve({ path: URL.createObjectURL(f), name: f.name, size: f.size })
    }
    input.click()
  })
  // #endif

  // #ifdef APP-PLUS || MP-ALIPAY
  return Promise.reject(
    new Error('当前端暂不支持选音频文件，请改用微信端上传，或用「原创录制」入口'),
  )
  // #endif
}

/* ------------------------------------------------------------------ *
 * 压缩
 * ------------------------------------------------------------------ */

/**
 * 图片压缩
 * uni.compressImage 只吃 quality，尺寸控制靠 chooseImage 的 compressed 兜底。
 * 任何一步失败都降级返回原图 —— 压缩是优化，不是前置条件，绝不能因此传不上去。
 */
export function compressImage(src, quality = UPLOAD_IMG_QUALITY) {
  return new Promise((resolve) => {
    // #ifdef H5
    // H5 交给后端/CDN 处理，本地不做（浏览器端压缩要过 canvas，收益不抵复杂度）
    resolve(src)
    // #endif

    // #ifndef H5
    try {
      uni.compressImage({
        src,
        quality,
        success: (res) => resolve(res.tempFilePath || src),
        fail: () => resolve(src),
      })
    } catch (e) {
      resolve(src)
    }
    // #endif
  })
}

/* ------------------------------------------------------------------ *
 * 取上传凭证
 * ------------------------------------------------------------------ */

/** 走自建后端（支付宝 / APP / H5，以及微信端云函数不可用时的回落） */
function ticketFromBackend({ biz, ext, size }) {
  return new Promise((resolve, reject) => {
    const token = getToken()
    uni.request({
      url: BASE_URL + '/upload/policy',
      method: 'POST',
      timeout: TIMEOUT,
      header: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      data: { biz, ext, size },
      success: (res) => {
        const body = res.data || {}
        if (res.statusCode === 200 && body.code === 0 && body.data && body.data.key) {
          resolve(body.data)
          return
        }
        const err = new Error(body.message || `取上传凭证失败（HTTP ${res.statusCode}）`)
        err.code = body.code || res.statusCode
        reject(err)
      },
      fail: () => reject(new Error('网络异常，无法获取上传凭证')),
    })
  })
}

/**
 * 取上传凭证：微信端优先云函数，其余走自建后端
 * @returns {Promise<{url, key, formData, fileUrl, expiresAt}>}
 */
async function getTicket({ biz, ext, size }) {
  // #ifdef MP-WEIXIN
  try {
    const r = await cloudCall('getUploadToken', { biz, ext, size })
    if (r && r.data && r.data.key) return r.data
  } catch (e) {
    // 微信真机不能回落到 localhost 后端：这会把真正的云函数错误掩盖成“网络异常”。
    // 直接保留云函数错误，用户才能按域名/环境/函数配置定位。
    const detail = e && (e.message || e.errMsg)
    const err = new Error(`微信上传凭证失败：${detail || '云函数调用失败'}`)
    err.code = e && e.code ? e.code : 'UPLOAD_TOKEN_FAILED'
    err.detail = e
    throw err
  }
  // #endif

  return ticketFromBackend({ biz, ext, size })
}

/* ------------------------------------------------------------------ *
 * 直传到对象存储
 * ------------------------------------------------------------------ */

/**
 * 把本地文件 PUT 到对象存储
 * uni.uploadFile 本质是 POST + multipart/form-data，正好对上 COS 的
 * PostObject 协议，三端（含 H5/APP）表现一致，不需要任何 SDK。
 */
function putToStorage({ filePath, ticket, onProgress }) {
  return new Promise((resolve, reject) => {
    const task = uni.uploadFile({
      url: ticket.url,
      filePath,
      name: 'file', // COS PostObject 协议硬性要求，不能改
      formData: ticket.formData,
      timeout: UPLOAD_TIMEOUT,
      success: (res) => {
        // COS PostObject 成功返回 204 No Content（部分场景 200）
        if (res.statusCode === 204 || res.statusCode === 200) {
          resolve({ key: ticket.key, url: ticket.fileUrl })
        } else {
          const err = new Error(`上传被拒绝（HTTP ${res.statusCode}）`)
          err.code = res.statusCode
          err.detail = res.data
          reject(err)
        }
      },
      fail: (err) => {
        const e = new Error('上传失败，请检查网络后重试')
        e.detail = err
        reject(e)
      },
    })

    if (task && typeof task.onProgressUpdate === 'function' && onProgress) {
      task.onProgressUpdate((p) => {
        try {
          onProgress(Math.min(99, Math.round(p.progress || 0)))
        } catch (e) {
          /* 进度回调出错不影响上传本身 */
        }
      })
    }
  })
}

/* ------------------------------------------------------------------ *
 * 对外主流程
 * ------------------------------------------------------------------ */

/**
 * 上传单张图片
 * @param {string} filePath 本地临时路径
 * @param {object} opts { compress, onProgress, userId }
 * @returns {Promise<string>} 可直接渲染/入库的地址（本地路径 或 CDN URL）
 */
export async function uploadImage(filePath, opts = {}) {
  if (!filePath) throw new Error('文件路径为空')

  // 未开启真上传：保持骨架期行为，原样返回本地路径
  if (!USE_UPLOAD) return filePath

  const { compress = true, onProgress } = opts
  const local = compress ? await compressImage(filePath) : filePath
  const ext = extOf(local, 'jpg')

  let ticket = await getTicket({ biz: 'img', ext })
  try {
    const r = await putToStorage({ filePath: local, ticket, onProgress })
    return r.url
  } catch (e) {
    // 凭证过期（用户选完图磨蹭太久）时重取一次再试，别让用户白等一场
    if (e.code === 403 || e.code === 401) {
      console.warn('[gds-upload] 凭证可能已过期，重取后重试一次')
      ticket = await getTicket({ biz: 'img', ext })
      const r = await putToStorage({ filePath: local, ticket, onProgress })
      return r.url
    }
    throw e
  }
}

/**
 * 批量上传图片（受控并发）
 * 用 allSettled 而非 all —— 一张失败不该让整批都白传
 * @returns {Promise<{urls: string[], failed: Array<{path, error}>}>}
 */
export async function uploadImages(paths = [], opts = {}) {
  if (!paths.length) return { urls: [], failed: [] }
  if (!USE_UPLOAD) return { urls: paths.slice(), failed: [] }

  const concurrency = Math.max(1, Number(opts.concurrency) || UPLOAD_CONCURRENCY)
  const results = new Array(paths.length)
  const failed = []
  let cursor = 0

  async function worker() {
    while (cursor < paths.length) {
      const i = cursor
      cursor += 1
      try {
        results[i] = await uploadImage(paths[i], opts)
      } catch (e) {
        results[i] = null
        failed.push({ path: paths[i], error: e })
      }
      if (opts.onProgress) {
        const done = results.filter((x) => x !== undefined).length
        opts.onProgress(Math.round((done / paths.length) * 100))
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, paths.length) }, () => worker()),
  )

  // 保持顺序，剔除失败项（位置由成功项左移补上）
  const urls = results.filter((x) => !!x)
  return { urls, failed }
}

/**
 * 上传音频
 * @returns {Promise<{url, name, size}>}
 */
export async function uploadAudio(file, opts = {}) {
  const path = typeof file === 'string' ? file : file && file.path
  if (!path) throw new Error('音频路径为空')

  if (!USE_UPLOAD) {
    return { url: path, name: (file && file.name) || '', size: (file && file.size) || 0 }
  }

  const ext = extOf(path, 'mp3')
  const size = (file && file.size) || 0
  const ticket = await getTicket({ biz: 'audio', ext, size })
  const r = await putToStorage({ filePath: path, ticket, onProgress: opts.onProgress })
  return { url: r.url, name: (file && file.name) || '', size }
}

/* ------------------------------------------------------------------ *
 * 音频本地缓存
 * 背景音乐是循环播放的，在线播会持续吃 CDN 流量 —— 一个用户听 10 分钟
 * 能跑掉几十 MB。下载到本地缓存后重复播放零流量，这是省钱的关键一步。
 * ------------------------------------------------------------------ */

const AUDIO_CACHE_KEY = 'gds_audio_cache_v1'

/** 下载失败的地址记在内存里，避免每次点播放都白等一次超时 */
const failedAudioUrls = new Set()

function readAudioCache() {
  try {
    return uni.getStorageSync(AUDIO_CACHE_KEY) || {}
  } catch (e) {
    return {}
  }
}

function writeAudioCache(map) {
  try {
    uni.setStorageSync(AUDIO_CACHE_KEY, map)
  } catch (e) {
    /* 写不进就算了，不值得因此报错 */
  }
}

function downloadFile(url) {
  return new Promise((resolve, reject) => {
    uni.downloadFile({
      url,
      timeout: 15000,
      success: (res) => {
        if (res.statusCode === 200 && res.tempFilePath) resolve(res.tempFilePath)
        else reject(new Error(`下载失败（HTTP ${res.statusCode}）`))
      },
      fail: () => reject(new Error('下载失败')),
    })
  })
}

function saveToLocal(tempFilePath) {
  return new Promise((resolve) => {
    // #ifdef MP-WEIXIN || APP-PLUS
    try {
      uni.saveFile({
        tempFilePath,
        success: (res) => resolve(res.savedFilePath || ''),
        fail: () => resolve(''),
      })
    } catch (e) {
      resolve('')
    }
    // #endif

    // #ifndef MP-WEIXIN || APP-PLUS
    // H5 / 支付宝端没有这套文件系统，直接用临时路径（浏览器会走 HTTP 缓存）
    resolve(tempFilePath)
    // #endif
  })
}

/**
 * 取音频的可播放地址，优先本地缓存
 * 任何一步失败都降级为在线地址 —— 播不出来比费流量严重得多
 * @param {string} url 远端地址
 * @returns {Promise<string>} 可给 InnerAudioContext 用的地址
 */
export async function cachedAudioUrl(url) {
  if (!url) return ''
  // 本地路径 / 非 http 地址，无需缓存
  if (!/^https?:\/\//.test(url)) return url
  // 之前下载失败过的地址，直接走在线播放，不再反复等超时
  if (failedAudioUrls.has(url)) return url

  const map = readAudioCache()
  const hit = map[url]
  if (hit) {
    const alive = await new Promise((resolve) => {
      // #ifdef MP-WEIXIN || APP-PLUS
      try {
        uni.getSavedFileInfo({
          filePath: hit,
          success: () => resolve(true),
          fail: () => resolve(false),
        })
      } catch (e) {
        resolve(false)
      }
      // #endif
      // #ifndef MP-WEIXIN || APP-PLUS
      resolve(false)
      // #endif
    })
    if (alive) return hit
    delete map[url]
  }

  try {
    const temp = await downloadFile(url)
    const saved = await saveToLocal(temp)
    if (saved) {
      map[url] = saved
      writeAudioCache(map)
      return saved
    }
    return temp || url
  } catch (e) {
    console.warn('[gds-upload] 音频缓存失败，降级在线播放：', e.message)
    failedAudioUrls.add(url)
    return url
  }
}

/** 清空音频缓存（设置页「清理缓存」用） */
export function clearAudioCache() {
  failedAudioUrls.clear()
  try {
    // 顺手把已保存的本地文件也删掉，否则存储空间只增不减
    const map = readAudioCache()
    // #ifdef MP-WEIXIN || APP-PLUS
    Object.keys(map).forEach((url) => {
      const p = map[url]
      if (!p || !/^(wxfile|file):/.test(p)) return
      try {
        uni.removeSavedFile({ filePath: p, fail: () => {} })
      } catch (err) {
        /* ignore */
      }
    })
    // #endif
    uni.removeStorageSync(AUDIO_CACHE_KEY)
  } catch (e) {
    /* ignore */
  }
}

export default {
  pickImages,
  pickAudio,
  compressImage,
  uploadImage,
  uploadImages,
  uploadAudio,
  buildUrl,
  thumbUrl,
  cachedAudioUrl,
  clearAudioCache,
  extOf,
  isCloudKey,
}
