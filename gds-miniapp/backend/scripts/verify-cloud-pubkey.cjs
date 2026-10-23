/**
 * 验证云端云函数是否已加载「微信支付公钥」
 *
 * 原理：发一个必然失败的回调（假签名 + 无法解密的 resource），让 payNotify 落
 * fallback_decrypt_fail 诊断日志，日志里的 verifyReason 会暴露它走的是哪条路：
 *   - "signature verify failed"  → ✅ 已用公钥验签，云端环境变量生效
 *   - "no platform cert…"        → ❌ 未加载到公钥，仍在找平台证书
 *
 * 用法: node scripts/verify-cloud-pubkey.cjs
 */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const https = require('https')

const envFile = fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf-8')
for (const line of envFile.split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
  if (m) process.env[m[1]] = m[2].trim().replace(/\\n/g, '\n')
}

const NOTIFY_URL = process.env.WXPAY_NOTIFY_URL
const MARK = 'PUBPROBE' + Date.now()

const tcb = require('@cloudbase/node-sdk')
const db = tcb
  .init({
    env: process.env.WECHAT_CLOUD_ENV_ID,
    secretId: process.env.TENCENTCLOUD_SECRETID,
    secretKey: process.env.TENCENTCLOUD_SECRETKEY,
    region: 'ap-shanghai',
  })
  .database()

function post(url, bodyStr, headers) {
  return new Promise((resolve, reject) => {
    const u = new URL(url)
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(bodyStr), ...headers },
        timeout: 15000,
      },
      (res) => {
        let c = ''
        res.on('data', (d) => (c += d))
        res.on('end', () => resolve({ status: res.statusCode, text: c.slice(0, 300) }))
      },
    )
    req.on('timeout', () => req.destroy(new Error('timeout')))
    req.on('error', reject)
    req.write(bodyStr)
    req.end()
  })
}

/**
 * 两个探针依次发送，诊断日志里会留下各自的 verifyReason：
 *   探针 A（正确 ID） → "signature verify failed"      证明云端已加载公钥并做签名比对
 *   探针 B（伪造 ID） → "serial XXX 与配置公钥 ID 不符"  证明云端已加载公钥 ID 并做序列号校验
 * 两者同时命中，才算云端配置完全生效。
 */
async function probe(label, serial) {
  const body = JSON.stringify({
    id: label + '-' + Date.now(),
    event_type: 'TRANSACTION.SUCCESS',
    resource_type: 'encrypt-resource',
    resource: {
      algorithm: 'AEAD_AES_256_GCM',
      ciphertext: crypto.randomBytes(32).toString('base64'), // 假密文，解密必失败
      nonce: crypto.randomBytes(12).toString('base64'),
      associated_data: 'transaction',
    },
  })
  const headers = {
    'Wechatpay-Serial': serial,
    'Wechatpay-Signature': crypto.randomBytes(64).toString('base64'),
    'Wechatpay-Timestamp': String(Math.floor(Date.now() / 1000)),
    'Wechatpay-Nonce': crypto.randomBytes(16).toString('hex'),
  }
  const t0 = Date.now()
  const resp = await post(NOTIFY_URL, body, headers)
  await new Promise((r) => setTimeout(r, 3000))
  const dg = await db.collection('diag').orderBy('at', 'desc').limit(20).get()
  const hit = (dg.data || []).find(
    (d) => d.kind === 'fallback_decrypt_fail' && d.at >= t0 - 2000,
  )
  return { status: resp.status, reason: hit ? hit.verifyReason : '(未捕获)' }
}

;(async () => {
  console.log('=== 云端公钥 + 公钥ID 加载状态探测 ===')
  console.log(`回调地址: ${NOTIFY_URL}`)
  console.log(`本地 pubKeyId: ${process.env.WXPAY_PUB_KEY_ID || '(空)'}`)
  console.log('')

  console.log('[探针 A] 使用正确的公钥 ID …')
  const a = await probe('PUBPROBE-A', process.env.WXPAY_PUB_KEY_ID || 'PUB_KEY_ID_UNKNOWN')
  console.log(`  响应 HTTP ${a.status}`)
  console.log(`  verifyReason: ${a.reason}`)

  console.log('')
  console.log('[探针 B] 使用伪造的公钥 ID …')
  const b = await probe('PUBPROBE-B', 'PUB_KEY_ID_9999999999999999999999999999')
  console.log(`  响应 HTTP ${b.status}`)
  console.log(`  verifyReason: ${b.reason}`)

  console.log('')
  console.log('=== 判定 ===')
  const pubKeyLoaded = /signature verify failed/.test(a.reason)
  const idLoaded = /与配置公钥 ID 不符/.test(b.reason)
  console.log(`  ${pubKeyLoaded ? '✅' : '❌'} 云端已加载微信支付公钥（探针A 走到签名比对）`)
  console.log(`  ${idLoaded ? '✅' : '❌'} 云端已加载公钥 ID 并做序列号校验（探针B 被拦截）`)
  console.log('')
  console.log(
    pubKeyLoaded && idLoaded
      ? '✅ 云端支付验签配置完全生效：公钥 + 公钥ID 双到位'
      : '⚠️ 云端配置未完全生效，需检查云函数环境变量并重部署',
  )
})().catch((e) => console.error('ERR', e.message))
