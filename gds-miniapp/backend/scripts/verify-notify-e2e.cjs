/**
 * 端到端验证 payNotify 兜底链路（打真实云端回调地址）
 *
 * 模拟攻击场景：伪造一个「支付成功」的回调通知（假签名 + 真密钥加密的 resource），
 * 声称某笔未支付订单已付款。断言：
 *   ✅ 云端返回 200「查单未支付」
 *   ✅ 云库中该订单 status 仍为 unpaid（未被误置为 paid）
 *
 * 这是兜底链路最关键的安全验证：证明「验签降级」不等于「放弃校验」。
 *
 * 用法: node scripts/verify-notify-e2e.cjs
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

const NOTIFY_URL = process.env.WXPAY_NOTIFY_URL || ''
const tcb = require('@cloudbase/node-sdk')
const db = tcb
  .init({
    env: process.env.WECHAT_CLOUD_ENV_ID,
    secretId: process.env.TENCENTCLOUD_SECRETID,
    secretKey: process.env.TENCENTCLOUD_SECRETKEY,
    region: 'ap-shanghai',
  })
  .database()

function encryptResource(apiV3Key, plainObj, associatedData = 'transaction') {
  const key = Buffer.from(apiV3Key, 'utf8')
  const nonce = crypto.randomBytes(12).toString('base64')
  const cipher = crypto.createCipheriv('aes-256-gcm', key, Buffer.from(nonce, 'base64'))
  cipher.setAAD(Buffer.from(associatedData, 'utf8'))
  const enc = Buffer.concat([cipher.update(JSON.stringify(plainObj), 'utf8'), cipher.final()])
  return {
    algorithm: 'AEAD_AES_256_GCM',
    nonce,
    associated_data: associatedData,
    ciphertext: Buffer.concat([enc, cipher.getAuthTag()]).toString('base64'),
  }
}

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
        res.on('end', () => resolve({ status: res.statusCode, text: c.slice(0, 400) }))
      },
    )
    req.on('timeout', () => req.destroy(new Error('timeout')))
    req.on('error', reject)
    req.write(bodyStr)
    req.end()
  })
}

;(async () => {
  if (!NOTIFY_URL) return console.log('✗ 未配置 WXPAY_NOTIFY_URL')

  // 取一笔真实存在、且当前未支付的订单
  const r = await db.collection('orders').where({ status: 'unpaid' }).orderBy('createdAt', 'desc').limit(1).get()
  const order = r.data && r.data[0]
  if (!order) return console.log('⚠️ 云库无 unpaid 订单，无法验证')
  const orderNo = order.orderNo
  const before = order.status

  console.log('=== 伪造「支付成功」回调攻击测试 ===')
  console.log(`回调地址  : ${NOTIFY_URL}`)
  console.log(`目标订单  : ${orderNo}（当前 status=${before}, ${order.totalAmount} 分）`)
  console.log('')

  // 构造：假签名（必然验签失败） + 真密钥加密的 resource（能通过解密，模拟最危险的情况）
  const payload = {
    appid: process.env.WXPAY_APP_ID,
    mchid: process.env.WXPAY_MCH_ID,
    out_trade_no: orderNo,
    transaction_id: '4200000000000000000000FAKE',
    trade_state: 'SUCCESS',
    trade_state_desc: '支付成功',
    amount: { total: Number(order.totalAmount) || 1, currency: 'CNY', payer_total: Number(order.totalAmount) || 1 },
    success_time: new Date().toISOString().replace('T', ' ').slice(0, 19) + '+08:00',
  }
  const body = JSON.stringify({
    id: 'EV-FAKE-TEST-' + Date.now(),
    create_time: new Date().toISOString().replace('T', ' ').slice(0, 19) + '+08:00',
    event_type: 'TRANSACTION.SUCCESS',
    resource_type: 'encrypt-resource',
    summary: '支付成功',
    resource: encryptResource(process.env.WXPAY_API_V3_KEY, payload),
  })

  const fakeHeaders = {
    // 用真实公钥 ID（攻击者已知 ID 的最危险场景），但签名是伪造的
    'Wechatpay-Serial': process.env.WXPAY_PUB_KEY_ID || 'FAKE_SERIAL_NOT_EXIST',
    'Wechatpay-Signature': crypto.randomBytes(64).toString('base64'), // 假签名
    'Wechatpay-Timestamp': String(Math.floor(Date.now() / 1000)),
    'Wechatpay-Nonce': crypto.randomBytes(16).toString('hex'),
  }

  console.log('发送伪造回调（假签名 + 声称 trade_state=SUCCESS）…')
  let resp
  try {
    resp = await post(NOTIFY_URL, body, fakeHeaders)
  } catch (e) {
    return console.log('✗ 请求失败: ' + e.message)
  }
  console.log(`云端响应  : HTTP ${resp.status}  ${resp.text}`)
  console.log('')

  // 等待云函数落库
  await new Promise((r) => setTimeout(r, 2500))
  const r2 = await db.collection('orders').where({ orderNo }).limit(1).get()
  const after = r2.data && r2.data[0] ? r2.data[0].status : '(丢失)'

  console.log('=== 断言 ===')
  const safe = after === 'unpaid'
  console.log(`${safe ? '✅' : '❌'} 订单未被误置为 paid（${before} → ${after}）`)
  console.log(`${resp.status === 200 ? '✅' : '⚠️ '} 云端返回 HTTP ${resp.status}（200=已妥善处理，不会引发重试风暴）`)

  // 检查诊断日志
  try {
    const dg = await db.collection('diag').where({ kind: 'fallback_notpaid' }).orderBy('at', 'desc').limit(3).get()
    if (dg.data && dg.data.length) {
      console.log('\n诊断日志（最近 3 条 fallback_notpaid）:')
      dg.data.forEach((d) =>
        console.log(`  ${new Date(d.at).toLocaleString('zh-CN')}  ${d.orderNo}  tradeState=${d.tradeState}`),
      )
    }
  } catch (e) {
    console.log('(诊断日志读取跳过)')
  }

  console.log('\n' + (safe ? '✅ 兜底链路安全：验签降级后仍由官方查单把关，伪造回调无法刷单' : '❌ 存在刷单风险，必须修复'))
})().catch((e) => console.error('ERR', e.message))
