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

/* ================================================================== *
 * 平台级《用户隐私保护指引》授权（提审硬门槛）
 *
 * 上面那套是「业务弹窗同意状态」，下面是**微信平台级**的隐私授权，两码事：
 * 2023-09 起，只要用了隐私接口，就必须在
 *   小程序后台 → 设置 → 服务内容声明 → 用户隐私保护指引
 * 里声明，否则接口被平台直接禁用，提审也会被以「未声明隐私接口」打回。
 *
 * ⚠️ 两类信息要分清，都必须在后台指引里如实写明，别互相混淆：
 *
 * ① 微信隐私接口 —— 必须在后台勾选对应「使用用户信息类型」才解锁。
 *    已全量扫过 src，实际调用的是下面 4 类（旧注释只列了 2 个，已更正）：
 *    - uni.chooseImage (sourceType 含 camera) → 选中的照片或视频 / 摄像头
 *    - uni.saveImageToPhotosAlbum            → 相册（仅写入）权限（分享海报）
 *    - wx.chooseMessageFile（utils/upload.js 选 BGM 音频）→ 选中的文件
 *    - uni.setClipboardData（客服/关于/我的/订单/团长页）→ 剪切板
 *
 * ② 业务处理的用户信息 —— 用户主动填写或登录后产生，**不走微信隐私接口**，
 *    但仍属于「处理用户信息」，指引正文须逐项写明目的：
 *    - 微信昵称头像、登录标识（当前 mock 为本地用户，真实环境 uni.login + code2session）
 *    - 手机号、收货地址（订单确认页 / 院子预定 / 团长与店铺申请表单手填，
 *      代码内无 getPhoneNumber / chooseAddress）
 *    - 订单信息、发布内容（广场 UGC）
 *
 * 未用到的别乱勾：位置信息（src 内无 getLocation / chooseLocation / <map>）、
 * 通讯录、麦克风、摄像头录像、设备信息、身份证、邮箱、各类传感器等。
 * ⚠️ 后续若接入真实定位、手机号快捷授权或录音，须同步回来补勾并更新指引正文。
 *
 * 生效条件（缺一不可）：
 *   ① 后台填《用户隐私保护指引》并审核通过
 *   ② src/manifest.json → mp-weixin → "__usePrivacyCheck__": true（已开）
 *
 * 逐项用途与可直接粘贴的指引正文见 docs/用户隐私保护指引-正文.md
 * ================================================================== */

/**
 * 确保用户已同意平台隐私保护指引
 * 在调用隐私接口**之前** await 它；返回 false 就不要调接口（调了也会 fail）
 * @returns {Promise<boolean>}
 */
export function ensurePrivacyAuthorize() {
  // 非微信端（H5 / APP）没有这套机制
  if (typeof wx === 'undefined') return Promise.resolve(true)
  // 老基础库（< 2.32.3）不支持，放行，由接口自身的授权逻辑兜底
  if (typeof wx.getPrivacySetting !== 'function') return Promise.resolve(true)

  return new Promise((resolve) => {
    wx.getPrivacySetting({
      success: (res) => {
        if (!res || !res.needAuthorization) return resolve(true) // 已同意 / 后台未启用
        if (typeof wx.requirePrivacyAuthorize !== 'function') return resolve(true)
        // 微信原生弹窗，同意一次后所有已声明的隐私接口都能调
        wx.requirePrivacyAuthorize({
          success: () => resolve(true),
          fail: () => {
            uni.showToast({ title: '需先同意隐私保护指引', icon: 'none' })
            resolve(false)
          },
        })
      },
      fail: () => resolve(true), // 查询失败不该卡死功能，交给接口自己的授权弹窗
    })
  })
}

/** 打开《用户隐私保护指引》原文（弹窗里放「查看指引」入口用） */
export function openPrivacyContract() {
  if (typeof wx === 'undefined' || typeof wx.openPrivacyContract !== 'function') return
  wx.openPrivacyContract({ fail: () => {} })
}
