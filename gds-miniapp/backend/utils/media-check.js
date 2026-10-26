/**
 * 内容安全 —— 图片 / 音频异步审核
 *
 * 为什么必须是异步的：微信的 security.mediaCheckAsync 是「提交后 30 分钟内回调」，
 * 没有同步返回结果的接口，也没有主动查询接口。所以业务上只能走「先存后检」：
 *   文件先落库（状态 pending）→ 提交审核 → 立即返回成功给用户
 *   → 回调到达再决定放行（pass）还是下架（risky）
 *
 * 千万别写成「等审核结果回来再告诉用户发布成功」——图片音频审核慢，
 * 同步等待会让用户卡在 loading 上几十秒。
 *
 * 零依赖：只用 Node 内置 https + crypto。腾讯云 SDK 在云函数与小程序端都跑不起来，
 * 而这里要的只是几个 HTTP 调用。
 *
 * 两条通道：
 *   1. 自建 Node 后端 → 本文件（需要公网可访问的回调地址 + 已备案域名）
 *   2. 微信云函数   → cloudfunctions/mediaCheck（走 cloud.openapi，免 access_token 自管）
 *      两份实现共用同一套状态口径（见 SUGGEST / LABEL_TEXT）
 */

const https = require('https')
const crypto = require('crypto')

/** 稳定版 access_token（多实例不会互踢，避免集群里互相顶掉 token） */
const STABLE_TOKEN_API = 'https://api.weixin.qq.com/cgi-bin/stable_token'
/** 异步审核提交接口 */
const MEDIA_CHECK_API = 'https://api.weixin.qq.com/wxa/media_check_async'
/**
 * 同步文本审核接口（返回即为结论，无需等回调）
 *
 * ⚠️ 踩过的坑：地址**没有 /v1 后缀**。官方文档是
 *    https://api.weixin.qq.com/wxa/msg_sec_check?access_token=xxx
 *    带 /v1 会返回 errcode 找不到接口，从而被 fail-closed 逻辑当成
 *    「内容安全服务不可用」，所有帖子发不出去。
 *  版本不是靠路径区分的，而是靠 body：
 *    只传 content                     → v1（老口径）
 *    传 content + version:2 + openid  → v2（多一层用户维度，推荐）
 */
const MSG_SEC_CHECK_API = 'https://api.weixin.qq.com/wxa/msg_sec_check'

/** media_type：1 音频、2 图片（微信只支持这两类） */
const MEDIA_TYPE = { audio: 1, image: 2 }

/**
 * scene 场景值，影响审核模型的敏感度侧重
 * 1 资料（昵称/头像）2 评论 3 论坛 4 社交日志
 */
const SCENE = { profile: 1, comment: 2, forum: 3, social: 4 }

/** 审核结论：pass 放行 / risky 下架 / review 转人工 */
const SUGGEST = { PASS: 'pass', RISKY: 'risky', REVIEW: 'review' }

/** 微信违规标签 → 中文说明（用于后台展示，方便管理员知道为什么被拦） */
const LABEL_TEXT = {
  100: '正常',
  10001: '广告',
  20001: '时政',
  20002: '色情',
  20003: '辱骂',
  20006: '违法犯罪',
  20008: '欺诈',
  20012: '低俗',
  20013: '版权',
  21000: '其他',
}

/** 读配置（全部走环境变量，绝不硬编码） */
function readConfig(env = process.env) {
  return {
    appid: env.WX_APPID || '',
    secret: env.WX_SECRET || '',
    /** 小程序「消息推送」里填的 Token，用于校验回调请求真的来自微信 */
    callbackToken: env.WX_CALLBACK_TOKEN || '',
    /** 默认场景：3 = 论坛（帖子/评论类 UGC 用这个） */
    scene: Number(env.MEDIA_CHECK_SCENE || SCENE.forum),
    /** 回调用：命中 risky 时是否同时删除对象存储里的原文件 */
    deleteOnRisky: String(env.MEDIA_CHECK_DELETE_ON_RISKY || 'false') === 'true',
  }
}

/** 是否已配置（未配置时全链路降级为「转人工」，不阻断业务） */
function isConfigured(cfg) {
  const c = cfg || readConfig()
  return Boolean(c.appid && c.secret)
}

/** key → 公网可访问 URL（微信必须能从公网拉到这个文件） */
function buildMediaUrl(fileKey) {
  const { buildFileUrl } = require('../cloudfunctions/_shared/cos-sign')
  return buildFileUrl(fileKey)
}

/* ------------------------------------------------------------------ *
 * access_token 缓存
 * 微信侧 5 分钟内有配额限制，务必缓存；提前 5 分钟过期以防边界失效
 * ------------------------------------------------------------------ */
let tokenCache = { token: '', expiresAt: 0 }
let tokenInflight = null // 并发去重：多个请求同时发现过期时，只发一次

async function getAccessToken(cfg) {
  const c = cfg || readConfig()
  if (!c.appid || !c.secret) {
    const err = new Error('未配置 WX_APPID / WX_SECRET')
    err.code = 'WX_NOT_CONFIGURED'
    throw err
  }
  if (tokenCache.token && tokenCache.expiresAt > Date.now() + 5 * 60 * 1000) {
    return tokenCache.token
  }
  if (tokenInflight) return tokenInflight

  tokenInflight = (async () => {
    try {
      const res = await requestJson(STABLE_TOKEN_API, {
        method: 'POST',
        body: {
          grant_type: 'client_credential',
          appid: c.appid,
          secret: c.secret,
          // false：命中缓存就复用，避免频繁刷新把配额吃光
          force_refresh: false,
        },
      })
      if (!res.access_token) {
        const err = new Error(`取 access_token 失败：${res.errcode || ''} ${res.errmsg || JSON.stringify(res)}`)
        err.code = 'WX_TOKEN_FAILED'
        err.detail = res
        throw err
      }
      tokenCache = {
        token: res.access_token,
        // expires_in 单位秒；留 5 分钟余量
        expiresAt: Date.now() + (Number(res.expires_in) || 7200) * 1000,
      }
      return tokenCache.token
    } finally {
      tokenInflight = null
    }
  })()
  return tokenInflight
}

/** 提交异步审核 → 拿 trace_id（后续靠回调把结果对回来） */
async function submitMediaCheck({ mediaUrl, mediaType, openid, scene, cfg }) {
  const c = cfg || readConfig()
  if (!mediaUrl) {
    const err = new Error('mediaUrl 不能为空')
    err.code = 'BAD_MEDIA_URL'
    throw err
  }
  const type = typeof mediaType === 'number' ? mediaType : MEDIA_TYPE[mediaType]
  if (!type) {
    const err = new Error(`不支持的 mediaType：${mediaType}（应为 audio/image 或 1/2）`)
    err.code = 'BAD_MEDIA_TYPE'
    throw err
  }

  const token = await getAccessToken(c)
  const res = await requestJson(`${MEDIA_CHECK_API}?access_token=${token}`, {
    method: 'POST',
    body: {
      media_url: mediaUrl,
      media_type: type,
      version: 2,
      scene: scene || c.scene,
      openid: openid || '',
    },
  })

  if (res.errcode !== 0) {
    const err = new Error(`提交审核失败：${res.errcode} ${res.errmsg}`)
    err.code = 'MEDIA_CHECK_FAILED'
    err.detail = res
    throw err
  }
  return { traceId: res.trace_id, mediaType: type }
}

/** 批量提交（帖子有多张图时用）；并发 3，一张失败不拖垮整批 */
async function submitBatch(items, { openid, scene, cfg } = {}) {
  const queue = items.slice()
  const results = []
  const worker = async () => {
    while (queue.length) {
      const it = queue.shift()
      try {
        const r = await submitMediaCheck({ ...it, openid, scene, cfg })
        results.push({ ...it, ok: true, traceId: r.traceId })
      } catch (e) {
        results.push({ ...it, ok: false, error: e.message, code: e.code })
      }
    }
  }
  await Promise.all([worker(), worker(), worker()])
  return results
}

/* ------------------------------------------------------------------ *
 * 文本同步审核（msgSecCheck）
 *
 * 与 mediaCheckAsync 不同：这是同步接口，request 完立刻返回 result，
 * 所以可以直接作为「发布前服务端二次校验」的拦截点（见 gap1）。
 *
 * 策略（与前端一致，fail-closed）：
 *   - 命中 risky  → 不通过，拦截发布
 *   - 接口报错/未配置 → 按「未审内容不放行」处理（error=true），由调用方决定给 503
 *   - 未配置 WX     → skipped=true，放行（与图片/音频「未配转人工」的降级口径一致）
 * ------------------------------------------------------------------ */
async function submitTextCheck({ content, openid, scene, cfg } = {}) {
  const c = cfg || readConfig()
  const text = (content || '').trim()
  if (!text) return { pass: true, skipped: true }

  if (!isConfigured(c)) {
    return { pass: true, skipped: true, reason: '未配置 WX_APPID / WX_SECRET，跳过服务端文本审核' }
  }

  try {
    const token = await getAccessToken(c)
    // 有 openid 才走 v2（v2 必须要 openid，传空串会被微信判参数错误）；
    // 没有 openid 就老老实实走 v1，只传 content —— 宁可用老口径，也别让参数错误
    // 被 fail-closed 当成「内容违规」把正常内容拦掉
    const body = openid
      ? { content: text, version: 2, scene: scene || c.scene, openid }
      : { content: text }
    const res = await requestJson(`${MSG_SEC_CHECK_API}?access_token=${token}`, {
      method: 'POST',
      body,
    })

    if (res.errcode !== 0) {
      // 87014 = 内容含违规信息。这是**结论**不是故障，必须和「接口挂了」区分开：
      // 同样是 pass:false，但 error=false，调用方据此返回 422（内容违规）而不是 503（服务不可用），
      // 否则用户会看到「服务暂时不可用，请稍后重试」，实际上是自己写的内容有问题。
      if (res.errcode === 87014) {
        return { pass: false, suggest: SUGGEST.RISKY, labelText: '内容含违规信息' }
      }
      // 其余错误码 → fail-closed：不让未审内容过
      console.error('[gds-security] msgSecCheck 调用失败，fail-closed:', res.errcode, res.errmsg)
      return { pass: false, error: true, code: res.errcode, errmsg: res.errmsg }
    }

    const result = res.result || {}
    const suggest = String(result.suggest || '').toLowerCase()
    const label = Number(result.label) || 0
    return {
      pass: suggest !== 'risky',
      label,
      labelText: LABEL_TEXT[label] || (label ? '其他' : ''),
      suggest,
      prob: Number(result.prob || 0),
    }
  } catch (e) {
    console.error('[gds-security] msgSecCheck 异常，fail-closed:', e.message)
    return { pass: false, error: true, message: e.message }
  }
}

/* ------------------------------------------------------------------ *
 * 回调解析
 * ------------------------------------------------------------------ */

/** 极简 XML 解析：微信回调整体扁平，够用且零依赖 */
function parseXml(xml, depth = 0) {
  const out = {}
  if (depth > 6 || typeof xml !== 'string') return out
  const re = /<([A-Za-z_][\w]*)>([\s\S]*?)<\/\1>/g
  let m
  while ((m = re.exec(xml))) {
    let val = m[2]
    // 去 CDATA 包裹
    const cdata = val.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/)
    if (cdata) val = cdata[1]
    else if (/<[A-Za-z_][\w]*>/.test(val)) {
      out[m[1]] = parseXml(val, depth + 1)
      continue
    }
    out[m[1]] = val
  }
  return out
}

/**
 * 校验回调签名（消息推送的 URL 上会带 signature / timestamp / nonce）
 * 算法：sha1( sort([token, timestamp, nonce]).join('') )
 */
function verifyCallbackSignature({ signature, timestamp, nonce, token }) {
  if (!token) return { ok: true, skipped: true } // 没配 token 就不校验（开发期）
  if (!signature || !timestamp || !nonce) return { ok: false, reason: '缺少签名参数' }
  const str = [token, String(timestamp), String(nonce)].sort().join('')
  const calc = crypto.createHash('sha1').update(str).digest('hex')
  return { ok: calc === signature, reason: calc === signature ? '' : '签名不匹配' }
}

/**
 * 解析审核结果回调
 * @returns {{traceId, suggest, label, labelText, errcode, errmsg, raw}}
 */
function parseCallback(xml) {
  const root = parseXml(xml).xml || {}
  const detail = root.detail && typeof root.detail === 'object' ? root.detail : {}
  const result = root.result && typeof root.result === 'object' ? root.result : {}

  // v2 版本优先看 detail，老版本看 result
  const suggest = String(detail.suggest || result.suggest || '').toLowerCase()
  const label = String(detail.label || result.label || '')
  const labelNum = Number(label) || 0

  return {
    traceId: root.trace_id || '',
    appid: root.appid || '',
    event: root.Event || '',
    suggest: normalizeSuggest(suggest),
    label,
    labelText: LABEL_TEXT[labelNum] || (labelNum ? '其他' : ''),
    // detail.errcode 是本条内容模型的错误码，root.errcode 是整体
    errcode: Number(root.errcode || 0),
    errmsg: root.errmsg || '',
    detailErrcode: Number(detail.errcode || 0),
    prob: Number(detail.prob || 0),
    raw: root,
  }
}

/** 兜底：未知结论一律转人工，绝不默认放行 */
function normalizeSuggest(s) {
  if (s === SUGGEST.PASS || s === SUGGEST.RISKY || s === SUGGEST.REVIEW) return s
  return SUGGEST.REVIEW
}

/* ------------------------------------------------------------------ *
 * HTTP（零依赖）
 * ------------------------------------------------------------------ */
function requestJson(url, { method = 'GET', body, timeout = 10000 } = {}) {
  return new Promise((resolve, reject) => {
    let u
    try {
      u = new URL(url)
    } catch (e) {
      return reject(new Error(`非法 URL：${url}`))
    }
    const payload = body ? JSON.stringify(body) : null
    const req = https.request(
      {
        hostname: u.hostname,
        port: u.port || 443,
        path: u.pathname + u.search,
        method,
        timeout,
        headers: payload
          ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
          : {},
      },
      (res) => {
        let raw = ''
        res.setEncoding('utf8')
        res.on('data', (c) => (raw += c))
        res.on('end', () => {
          try {
            resolve(JSON.parse(raw))
          } catch (e) {
            reject(new Error(`微信接口返回的不是 JSON（HTTP ${res.statusCode}）：${raw.slice(0, 200)}`))
          }
        })
      }
    )
    req.on('timeout', () => req.destroy(new Error('请求微信接口超时')))
    req.on('error', reject)
    if (payload) req.write(payload)
    req.end()
  })
}

/** 仅供测试：重置 token 缓存 */
function _resetTokenCache() {
  tokenCache = { token: '', expiresAt: 0 }
  tokenInflight = null
}

module.exports = {
  MEDIA_TYPE,
  SCENE,
  SUGGEST,
  LABEL_TEXT,
  readConfig,
  isConfigured,
  buildMediaUrl,
  getAccessToken,
  submitMediaCheck,
  submitTextCheck,
  submitBatch,
  parseXml,
  parseCallback,
  verifyCallbackSignature,
  normalizeSuggest,
  _resetTokenCache,
}
