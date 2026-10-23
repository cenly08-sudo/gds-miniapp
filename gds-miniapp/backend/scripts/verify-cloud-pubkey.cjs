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

;(async () => {
  console.log('=== 云端公钥加载状态探测 ===')
  console.log(`回调地址: ${NOTIFY_URL}`)
  console.log(`探针标记: ${MARK}`)
  console.log('')

  const body = JSON.stringify({
    id: MARK,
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
    'Wechatpay-Serial': 'PUB_KEY_ID_PROBE_0001',
    'Wechatpay-Signature': crypto.randomBytes(64).toString('base64'),
    'Wechatpay-Timestamp': String(Math.floor(Date.now() / 1000)),
    'Wechatpay-Nonce': crypto.randomBytes(16).toString('hex'),
  }

  console.log('发送探针回调…')
  const resp = await post(NOTIFY_URL, body, headers)
  console.log(`响应: HTTP ${resp.status}  ${resp.text}`)
  console.log('')

  await new Promise((r) => setTimeout(r, 3000))

  const dg = await db.collection('diag').orderBy('at', 'desc').limit(10).get()
  const hit = (dg.data || []).find((d) => d.at > Date.now() - 60000 && d.kind === 'fallback_decrypt_fail')

  console.log('=== 判定 ===')
  if (!hit) {
    console.log('⚠️ 未捕获到诊断日志，最近记录：')
    ;(dg.data || []).slice(0, 5).forEach((d) => console.log('  ' + d.kind + '  ' + new Date(d.at).toLocaleString('zh-CN')))
    return
  }
  const reason = hit.verifyReason || ''
  console.log(`云端 verifyReason: ${reason}`)
  console.log('')
  const loaded = /signature verify failed/.test(reason)
  const fallback = /no platform cert|平台证书/.test(reason)
  if (loaded) {
    console.log('✅ 云端已加载微信支付公钥，回调走「公钥验签」链路')
  } else if (fallback) {
    console.log('❌ 云端未加载到公钥，仍在找平台证书 → 环境变量未生效，需重新部署')
  } else {
    console.log('⚠️ 未知原因: ' + reason)
  }
})().catch((e) => console.error('ERR', e.message))
