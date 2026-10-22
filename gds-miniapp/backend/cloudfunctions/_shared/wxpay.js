/**
 * 微信支付 v3 服务端工具（Node 内置 crypto / https，无第三方依赖）
 *
 * 能力：
 *  - buildAuthorization：生成 WECHATPAY2-SHA256-RSA2048 请求头（商户私钥签名）
 *  - jsapiUnifiedOrder：JSAPI 下单，返回 prepay_id
 *  - signJsapiPay：为前端 wx.requestPayment 生成支付参数（RSA 签名）
 *  - verifyAndDecryptNotify：校验回调签名 + AES-256-GCM 解密，拿到 out_trade_no / transaction_id
 *  - getPlatformCerts：拉取平台证书（缓存），用于回调验签
 *
 * 配置来源（优先级）：CloudBase 云函数环境变量 > 同目录 config.js
 *   WXPAY_MCH_ID      商户号
 *   WXPAY_APP_ID      小程序 AppID（下单 appid）
 *   WXPAY_SERIAL_NO   商户 API 证书序列号
 *   WXPAY_PRIVATE_KEY 商户 API 私钥（PEM 文本，去掉头尾换行的单行也可）
 *   WXPAY_API_V3_KEY  APIv3 密钥（32 字节，回调解密用）
 *   WXPAY_NOTIFY_URL  支付结果通知地址（HTTP 触发的云函数公网地址）
 *   WXPAY_PUB_KEY_ID  微信支付公钥 ID（PUB_KEY_ID_开头，新商户验签用，可选）
 *   WXPAY_PUB_KEY     微信支付公钥 PEM 文本（新商户验签用，可选）
 *
 * ⚠️ 未配置（环境变量全空）时 getConfig() 返回 null —— 上层据此走「演示直接标记已支付」，
 *    保证没有商户号时整套下单/支付流程仍可跑通（仅不能真扣款）。
 */
const crypto = require('crypto')
const https = require('https')

const API_BASE = 'https://api.mch.weixin.qq.com'
const CERTS_URL = '/v3/certificates'

let _certCache = null // { serial: publicKeyPem, expire: ts }

/** 读取支付配置；缺关键项返回 null */
function getConfig() {
  const mchId = process.env.WXPAY_MCH_ID
  const appId = process.env.WXPAY_APP_ID
  const serialNo = process.env.WXPAY_SERIAL_NO
  const privateKey = process.env.WXPAY_PRIVATE_KEY
  const apiV3Key = process.env.WXPAY_API_V3_KEY
  const notifyUrl = process.env.WXPAY_NOTIFY_URL
  const pubKeyId = process.env.WXPAY_PUB_KEY_ID
  const pubKey = (process.env.WXPAY_PUB_KEY || '').replace(/\\n/g, '\n')

  // 允许同目录 config.js 兜底（便于本地联调，不入库敏感值则由环境变量覆盖）
  let local = {}
  try {
    local = require('./config.js') || {}
  } catch (e) {
    local = {}
  }

  const cfg = {
    mchId: mchId || local.mchId,
    appId: appId || local.appId,
    serialNo: serialNo || local.serialNo,
    privateKey: (privateKey || local.privateKey || '').replace(/\\n/g, '\n'),
    apiV3Key: apiV3Key || local.apiV3Key,
    notifyUrl: notifyUrl || local.notifyUrl,
    pubKeyId: pubKeyId || local.pubKeyId || '',
    pubKey: pubKey || local.pubKey || '',
  }
  if (!cfg.mchId || !cfg.appId || !cfg.serialNo || !cfg.privateKey || !cfg.apiV3Key) {
    return null
  }
  return cfg
}

/** 生成请求签名头 */
function buildAuthorization(method, urlPath, bodyStr, cfg) {
  const nonceStr = crypto.randomBytes(16).toString('hex')
  const timestamp = Math.floor(Date.now() / 1000)
  const message = `${method}\n${urlPath}\n${timestamp}\n${nonceStr}\n${bodyStr}\n`
  const signature = crypto
    .createSign('RSA-SHA256')
    .update(message)
    .sign(cfg.privateKey, 'base64')
  const auth =
    `WECHATPAY2-SHA256-RSA2048 ` +
    `mchid="${cfg.mchId}",nonce_str="${nonceStr}",` +
    `signature="${signature}",timestamp="${timestamp}",serial_no="${cfg.serialNo}"`
  return auth
}

function httpsRequest(method, urlPath, body, cfg, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const bodyStr = body ? JSON.stringify(body) : ''
    const auth = buildAuthorization(method, urlPath, bodyStr, cfg)
    const url = new URL(API_BASE + urlPath)
    const headers = {
      Authorization: auth,
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': 'gds-miniapp/1.0',
      ...extraHeaders,
    }
    if (bodyStr) headers['Content-Length'] = Buffer.byteLength(bodyStr)
    const req = https.request(
      {
        hostname: url.hostname,
        path: url.pathname + url.search,
        method,
        headers,
        timeout: 10000,
      },
      (res) => {
        let data = ''
        res.on('data', (d) => (data += d))
        res.on('end', () => {
          try {
            const json = data ? JSON.parse(data) : {}
            if (res.statusCode >= 200 && res.statusCode < 300) resolve(json)
            else reject(Object.assign(new Error(json.message || 'wx pay api error'), { code: res.statusCode, detail: json }))
          } catch (e) {
            reject(new Error('parse error: ' + data.slice(0, 200)))
          }
        })
      }
    )
    req.on('timeout', () => req.destroy(new Error('wx pay timeout')))
    req.on('error', reject)
    if (bodyStr) req.write(bodyStr)
    req.end()
  })
}

/** JSAPI 下单，返回 prepay_id
 *  注意：amount 传的是「分」（orders.totalAmount 已是分），微信 v3 要求 total 也是分，不要再乘 100
 */
async function jsapiUnifiedOrder({ description, outTradeNo, amount, openid, cfg }) {
  const total = Math.round(Number(amount) || 0)
  if (!(total >= 1)) throw new Error(`支付金额非法：${amount}（单位：分）`)
  const body = {
    appid: cfg.appId,
    mchid: cfg.mchId,
    description,
    out_trade_no: outTradeNo,
    notify_url: cfg.notifyUrl,
    amount: { total, currency: 'CNY' },
    payer: { openid },
  }
  const res = await httpsRequest('POST', '/v3/pay/transactions/jsapi', body, cfg)
  return res.prepay_id
}

/**
 * 主动查单（商户端调用，不需要回调验签）
 * GET /v3/pay/transactions/out-trade-no/{out_trade_no}
 * 返回官方订单真实状态，可作为「回调验签失败」时的可信兜底数据源。
 * @returns {Promise<{trade_state:string, transaction_id?:string, amount?:{total:number}}>}
 */
async function queryOrder({ outTradeNo, cfg }) {
  if (!outTradeNo) throw new Error('queryOrder: outTradeNo 为空')
  const urlPath = `/v3/pay/transactions/out-trade-no/${encodeURIComponent(outTradeNo)}?mchid=${encodeURIComponent(cfg.mchId)}`
  return await httpsRequest('GET', urlPath, null, cfg)
}

/**
 * 只解密回调 resource，不做验签。
 * 安全性说明：resource 由 APIv3 密钥做 AES-256-GCM 加密，伪造方没有 APIv3 密钥，
 * GCM 的 authTag 校验必然失败。因此「能解密成功」本身即可证明该报文由微信侧生成。
 * @returns {{ok:boolean, outTradeNo?:string, transactionId?:string, tradeState?:string, reason?:string}}
 */
function decryptNotifyResource(rawBody, cfg) {
  try {
    const payload = JSON.parse(rawBody)
    const resource = payload.resource || {}
    if (!resource.ciphertext) return { ok: false, reason: '无 resource.ciphertext（可能不是标准回调）' }
    const plain = decryptAesGcm(cfg.apiV3Key, resource.nonce, resource.ciphertext, resource.associated_data || '')
    const d = JSON.parse(plain)
    return {
      ok: true,
      outTradeNo: d.out_trade_no,
      transactionId: d.transaction_id,
      tradeState: d.trade_state,
    }
  } catch (e) {
    return { ok: false, reason: 'resource 解密失败：' + e.message }
  }
}

/** 为 wx.requestPayment 生成前端支付参数 */
function signJsapiPay(prepayId, cfg) {
  const appId = cfg.appId
  const timeStamp = String(Math.floor(Date.now() / 1000))
  const nonceStr = crypto.randomBytes(16).toString('hex')
  const pack = `prepay_id=${prepayId}`
  const message = `${appId}\n${timeStamp}\n${nonceStr}\n${pack}\n`
  const paySign = crypto.createSign('RSA-SHA256').update(message).sign(cfg.privateKey, 'base64')
  return { appId, timeStamp, nonceStr, package: pack, signType: 'RSA', paySign }
}

/** 拉取并缓存平台证书（用于回调验签） */
async function getPlatformCerts(cfg) {
  if (_certCache && _certCache.expire > Date.now()) return _certCache
  const res = await httpsRequest('GET', CERTS_URL, null, cfg)
  const certs = res.data || []
  // 取有效且最新的
  let best = null
  for (const c of certs) {
    const expire = new Date(c.expire_time).getTime()
    const cert = `-----BEGIN CERTIFICATE-----\n${c.encrypt_certificate.ciphertext}\n-----END CERTIFICATE-----`
    // 证书明文用 APIv3 key 解密
    const decrypted = decryptAesGcm(
      cfg.apiV3Key,
      c.encrypt_certificate.nonce,
      c.encrypt_certificate.ciphertext,
      c.encrypt_certificate.associated_data || ''
    )
    if (!best || expire > best.expire) best = { serial: c.serial_no, publicKey: decrypted, expire }
  }
  _certCache = best
  return best
}

/** AES-256-GCM 解密（微信支付 v3 资源解密 / 证书解密） */
function decryptAesGcm(apiV3Key, nonce, ciphertextB64, associatedData = '') {
  const key = Buffer.from(apiV3Key, 'utf8')
  const data = Buffer.from(ciphertextB64, 'base64')
  const authTag = data.slice(data.length - 16)
  const cipherData = data.slice(0, data.length - 16)
  // 微信支付 resource.nonce 为 base64 字符串，需解码为原始字节
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(nonce, 'base64'))
  decipher.setAuthTag(authTag)
  if (associatedData) decipher.setAAD(Buffer.from(associatedData, 'utf8'))
  let plain = decipher.update(cipherData)
  plain = Buffer.concat([plain, decipher.final()])
  return plain.toString('utf8')
}

/**
 * 按回调头的序列号选验签公钥：
 *  - 新商户（2024起）回调 serial 为 PUB_KEY_ID_xxx → 用商户平台「微信支付公钥」
 *  - 旧商户回调 serial 为证书序列号 → 拉平台证书 /v3/certificates
 */
async function pickVerifyKey(headers, cfg) {
  const serial = headers['wechatpay-serial'] || ''
  if (cfg.pubKey && (serial.startsWith('PUB_KEY_ID_') || !serial)) {
    if (cfg.pubKeyId && serial && serial !== cfg.pubKeyId) {
      return { ok: false, reason: `serial ${serial} 与配置公钥 ID 不符` }
    }
    return { ok: true, serial: cfg.pubKeyId || serial, publicKey: cfg.pubKey }
  }
  const cert = await getPlatformCerts(cfg)
  if (!cert) return { ok: false, reason: 'no platform cert（新商户请在商户平台-API安全申请「微信支付公钥」并配置 WXPAY_PUB_KEY）' }
  return { ok: true, serial: cert.serial, publicKey: cert.publicKey }
}

/**
 * 校验回调签名并解密
 * @param {object} headers 含 Wechatpay-Signature / Wechatpay-Timestamp / Wechatpay-Nonce / Wechatpay-Serial
 * @param {string} rawBody 原始 JSON 字符串
 * @returns {{ ok:boolean, outTradeNo?, transactionId?, reason? }}
 */
async function verifyAndDecryptNotify(headers, rawBody, cfg) {
  try {
    const key = await pickVerifyKey(headers, cfg)
    if (!key.ok) return { ok: false, reason: key.reason }
    const msg =
      `${headers['wechatpay-timestamp']}\n${headers['wechatpay-nonce']}\n${rawBody}\n`
    const valid = crypto
      .createVerify('RSA-SHA256')
      .update(msg)
      .verify(key.publicKey, headers['wechatpay-signature'], 'base64')
    if (!valid) return { ok: false, reason: 'signature verify failed' }

    const payload = JSON.parse(rawBody)
    const resource = payload.resource || {}
    const plain = decryptAesGcm(cfg.apiV3Key, resource.nonce, resource.ciphertext, resource.associated_data || '')
    const decrypted = JSON.parse(plain)
    return {
      ok: true,
      outTradeNo: decrypted.out_trade_no,
      transactionId: decrypted.transaction_id,
      tradeState: decrypted.trade_state,
    }
  } catch (e) {
    return { ok: false, reason: e.message }
  }
}

module.exports = {
  getConfig,
  buildAuthorization,
  jsapiUnifiedOrder,
  signJsapiPay,
  queryOrder,
  getPlatformCerts,
  decryptAesGcm,
  verifyAndDecryptNotify,
  decryptNotifyResource,
  API_BASE,
}
