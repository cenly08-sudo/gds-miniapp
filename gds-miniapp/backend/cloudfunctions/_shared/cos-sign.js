/**
 * 腾讯云 COS 直传签名（PostObject 表单上传）
 *
 * ★ 单一真源 ★
 *   - Node 后端：backend/utils/cos-sign.js 直接 re-export 本文件
 *   - 微信云函数：cloudfunctions/getUploadToken 通过 pack-cf.py 的 shared 机制
 *     把本文件打进 zip 的 _shared/ 目录，再 require('./_shared/cos-sign')
 *   改签名逻辑只改这里一处。
 *
 * 设计要点：
 * 1. 零依赖 —— 只用 Node 内置 crypto。官方 cos-nodejs-sdk-v5 在
 *    uni-app（WebView/小程序）里根本跑不起来，而签名本身只是 HMAC-SHA1，
 *    没必要为它引一个几百 KB 的包。
 * 2. 永久密钥只留在服务端，前端拿到的是一份「15 分钟内、只能写这一个
 *    key、大小受限」的凭证。即使凭证泄露，危害被锁在极小时空里。
 * 3. key 由服务端生成（含随机串），前端无法指定路径 —— 避免覆盖已有文件。
 *
 * 协议参考：COS PostObject + policy 签名
 *   signKey      = HMAC-SHA1(SecretKey, q-key-time)
 *   stringToSign = "sha1\n" + q-sign-time + "\n" + SHA1(policy) + "\n"
 *   signature    = HMAC-SHA1(signKey, stringToSign)
 */

const crypto = require('crypto')

/** 业务类型白名单：biz -> { 允许后缀, 单文件上限(字节) } */
const BIZ_RULES = {
  img: {
    exts: ['jpg', 'jpeg', 'png', 'webp'],
    maxSize: 5 * 1024 * 1024,
    dir: 'img',
  },
  audio: {
    exts: ['mp3', 'm4a', 'aac', 'wav'],
    // ⚠️ 钉到 10MB：微信 mediaCheckAsync 单文件硬上限就是 10MB，
    // 超过的音频微信机审会直接拒收，所以上传闸口也必须卡在 10MB，
    // 否则用户传了 20MB 的 BGM 却过不了审核（先存后检会失败）。
    maxSize: 10 * 1024 * 1024,
    dir: 'audio',
  },
}

/** 默认凭证有效期（秒）。COS 允许的 policy expiration 上限为 7 天，这里取短值 */
const DEFAULT_EXPIRES = 900

/**
 * 读配置
 * @param {object} [env] 云函数环境（小程序云开发用 wx-server-sdk 的 getWXContext 拿不到
 *                       环境变量，需在云函数控制台「环境变量」里配，进程内以 process.env 暴露）
 */
function readConfig(env) {
  const e = env || (typeof process !== 'undefined' ? process.env : {}) || {}
  return {
    secretId: e.COS_SECRET_ID || '',
    secretKey: e.COS_SECRET_KEY || '',
    bucket: e.COS_BUCKET || '',
    region: e.COS_REGION || '',
    cdnDomain: e.COS_CDN_DOMAIN || '',
  }
}

/** 配置是否完整（缺任一项就没法签发） */
function isConfigured(cfg) {
  const c = cfg || readConfig()
  return !!(c.secretId && c.secretKey && c.bucket && c.region)
}

/**
 * 生成对象 key
 * 形如 ugc/img/2026/10/u2001_3f9a2b7c1d05.jpg
 * —— 服务端决定路径，前端拿不到写别处的权力
 */
function buildKey({ biz, ext, userId }) {
  const rule = BIZ_RULES[biz]
  const d = new Date()
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const rand = crypto.randomBytes(6).toString('hex')
  const uid = String(userId || 'anon').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'anon'
  return `ugc/${rule.dir}/${yyyy}/${mm}/${uid}_${rand}.${ext}`
}

/** 归一化后缀：小写、去掉点、jpeg 归一到 jpg、mpeg 归一到 mp3 */
function normalizeExt(ext) {
  const e = String(ext || '').toLowerCase().replace(/^\./, '')
  if (e === 'jpeg') return 'jpg'
  if (e === 'mpeg') return 'mp3'
  return e
}

/**
 * 校验上传请求参数
 * @returns {{ok: true, biz, ext, maxSize} | {ok: false, message: string}}
 */
function validate({ biz, ext, size }) {
  const rule = BIZ_RULES[biz]
  if (!rule) {
    return { ok: false, message: `不支持的上传类型：${biz || '(空)'}，仅支持 img / audio` }
  }
  const e = normalizeExt(ext)
  if (!rule.exts.includes(e)) {
    return { ok: false, message: `不支持的格式：.${e}，${biz} 仅支持 ${rule.exts.join(' / ')}` }
  }
  if (size && Number(size) > rule.maxSize) {
    return {
      ok: false,
      message: `文件过大：${(Number(size) / 1048576).toFixed(1)}MB，上限 ${rule.maxSize / 1048576}MB`,
    }
  }
  return { ok: true, biz, ext: e, maxSize: rule.maxSize }
}

/**
 * 签发 PostObject 直传凭证
 *
 * @param {object} opts
 * @param {'img'|'audio'} opts.biz   业务类型
 * @param {string} opts.ext          文件后缀（jpg / mp3 ...）
 * @param {number} [opts.size]       文件字节数（服务端预校验，可选）
 * @param {string} [opts.userId]     用户标识，用于拼 key 前缀
 * @param {object} [opts.config]     覆盖配置（云函数里从环境变量读）
 * @param {number} [opts.expiresIn]  有效期（秒），默认 900
 *
 * @returns {object} 前端 uni.uploadFile 直接可用的参数包
 *   { url, key, formData, expiresAt, fileUrl }
 */
function signPostPolicy(opts = {}) {
  const cfg = opts.config || readConfig()
  if (!isConfigured(cfg)) {
    const miss = ['secretId', 'secretKey', 'bucket', 'region'].filter((k) => !cfg[k])
    const err = new Error(
      `COS 未配置，缺少：${miss.join(' / ')}。请在 .env（或云函数环境变量）中补齐 ` +
        'COS_SECRET_ID / COS_SECRET_KEY / COS_BUCKET / COS_REGION 后重试。',
    )
    err.code = 'COS_NOT_CONFIGURED'
    throw err
  }

  const v = validate(opts)
  if (!v.ok) {
    const err = new Error(v.message)
    err.code = 'INVALID_PARAM'
    throw err
  }

  const expiresIn = Number(opts.expiresIn) || DEFAULT_EXPIRES
  const now = Math.floor(Date.now() / 1000)
  const exp = now + expiresIn
  const keyTime = `${now};${exp}`

  const key = buildKey({ biz: v.biz, ext: v.ext, userId: opts.userId })

  // policy：把「写哪个桶、写哪个 key、多大」写死。服务端签了字，前端改不动——
  // 改了任何一个字段，签名就对不上，COS 直接拒绝。
  const policyObj = {
    expiration: new Date(exp * 1000).toISOString(),
    conditions: [
      { bucket: cfg.bucket },
      ['eq', '$key', key],
      ['content-length-range', 0, opts.size ? Math.max(Number(opts.size), 1024) : v.maxSize],
      // ⚠️ 腾讯云 PostObject 强制要求：这三项必须出现在 policy.conditions 里，
      //    否则报 InvalidPolicyDocument: policy condition q-sign-time is required。
      //    注意 policy 里叫 q-sign-time，form-data 里叫 q-key-time，值都是 keyTime。
      { 'q-sign-algorithm': 'sha1' },
      { 'q-ak': cfg.secretId },
      { 'q-sign-time': keyTime },
    ],
  }
  // PostObject 签名（与请求签名 V5 不同，别套 sha1\nkeytime\n... 那套多行格式）：
  //   SignKey      = HexLower(HMAC-SHA1(SecretKey, KeyTime))
  //   StringToSign = HexLower(SHA1(Policy JSON 原文))   ← 注意是 JSON 原文，不是 base64
  //   Signature    = HexLower(HMAC-SHA1(SignKey, StringToSign))
  // 2026-11-18 实测：COS 返回的期望 StringToSign 就是 SHA1(json)，
  // 旧实现错用 base64 + 多行格式，一直报 SignatureDoesNotMatch（USE_UPLOAD=false 时没暴露）。
  const policyJson = JSON.stringify(policyObj)
  const policy = Buffer.from(policyJson, 'utf8').toString('base64')

  const signKey = crypto.createHmac('sha1', cfg.secretKey).update(keyTime).digest('hex')
  const stringToSign = crypto.createHash('sha1').update(policyJson).digest('hex')
  const signature = crypto.createHmac('sha1', signKey).update(stringToSign).digest('hex')

  return {
    // 上传目标：虚拟主机风格的桶域名
    url: `https://${cfg.bucket}.cos.${cfg.region}.myqcloud.com/`,
    key,
    expiresAt: exp * 1000,
    // 前端 uni.uploadFile 的 formData 原样带上即可，无需任何签名逻辑
    formData: {
      key,
      policy,
      'q-sign-algorithm': 'sha1',
      'q-ak': cfg.secretId,
      'q-sign-time': keyTime,
      'q-key-time': keyTime,
      'q-header-list': '',
      'q-url-param-list': '',
      'q-signature': signature,
    },
    // 入库用：key 存库，URL 由前端/后端拼 CDN 域名
    fileUrl: buildFileUrl(key, cfg),
  }
}

/** key -> 可访问 URL（优先 CDN 域名，回落 COS 默认域名） */
function buildFileUrl(key, cfg) {
  if (!key) return ''
  if (/^https?:\/\//.test(key)) return key
  const c = cfg || readConfig()
  if (c.cdnDomain) {
    const host = c.cdnDomain.replace(/^https?:\/\//, '').replace(/\/$/, '')
    return `https://${host}/${key}`
  }
  if (c.bucket && c.region) {
    return `https://${c.bucket}.cos.${c.region}.myqcloud.com/${key}`
  }
  return key
}

module.exports = {
  BIZ_RULES,
  DEFAULT_EXPIRES,
  readConfig,
  isConfigured,
  buildKey,
  buildFileUrl,
  validate,
  signPostPolicy,
}
