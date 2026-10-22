/**
 * 验证 payNotify 兜底链路（验签失败 → 解密 + 官方查单二次确认）
 *
 * 3 项断言：
 *  A. 用真实 APIv3 密钥加密的 resource 能被解密，且解出正确 out_trade_no
 *  B. 用错误密钥加密的 resource 必然解密失败（证明伪造回调无法穿透兜底）
 *  C. queryOrder 能调通官方查单接口，返回真实 trade_state
 *
 * 不产生任何扣款，不写业务订单。
 * 用法: node scripts/verify-notify-fallback.cjs
 */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const envFile = fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf-8')
for (const line of envFile.split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
  if (m) process.env[m[1]] = m[2].trim().replace(/\\n/g, '\n')
}

const wxpay = require('../cloudfunctions/_shared/wxpay')

/** 模拟微信侧加密 resource（AES-256-GCM，密钥 = APIv3 key） */
function encryptResource(apiV3Key, plainObj, associatedData = 'transaction') {
  const key = Buffer.from(apiV3Key, 'utf8')
  const nonce = crypto.randomBytes(12).toString('base64') // 微信的 nonce 是 base64 字符串
  const iv = Buffer.from(nonce, 'base64')
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(associatedData, 'utf8'))
  const enc = Buffer.concat([cipher.update(JSON.stringify(plainObj), 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  return {
    algorithm: 'AEAD_AES_256_GCM',
    nonce,
    associated_data: associatedData,
    ciphertext: Buffer.concat([enc, authTag]).toString('base64'),
  }
}

;(async () => {
  const cfg = wxpay.getConfig()
  if (!cfg) {
    console.log('✗ 支付配置不全')
    return
  }
  const out = []
  const say = (s) => { out.push(s); console.log(s) }

  say('=== payNotify 兜底链路验证 ===')
  say(`商户号        : ${cfg.mchId}`)
  say(`APIv3 密钥    : ${cfg.apiV3Key ? cfg.apiV3Key.length + ' 位 ✓' : '✗ 缺失'}`)
  say(`微信支付公钥  : ${cfg.pubKey ? '✓ 已配置' : '✗ 未配置 → 将走兜底链路'}`)
  say('')

  const tradeNo = 'FBK' + Date.now()
  const transactionId = '4200000000000000000000000000'
  const payload = {
    out_trade_no: tradeNo,
    transaction_id: transactionId,
    trade_state: 'SUCCESS',
    amount: { total: 1, currency: 'CNY' },
  }

  // ===== A. 真密文可解密 =====
  const good = encryptResource(cfg.apiV3Key, payload)
  const rawBody = JSON.stringify({
    id: 'EV-TEST',
    event_type: 'TRANSACTION.SUCCESS',
    resource_type: 'encrypt-resource',
    resource: good,
  })
  const d = wxpay.decryptNotifyResource(rawBody, cfg)
  const aOk = d.ok && d.outTradeNo === tradeNo && d.tradeState === 'SUCCESS'
  say(`[A] 真实密钥加密 → 解密: ${aOk ? '✅ 成功' : '✗ 失败 ' + d.reason}`)
  if (aOk) say(`    解出 out_trade_no=${d.outTradeNo}  trade_state=${d.tradeState}`)

  // ===== B. 伪造密文无法解密（安全边界）=====
  const badKey = crypto.randomBytes(32).toString('hex').slice(0, 32) // 32 位假密钥
  const bad = encryptResource(badKey, { ...payload, amount: { total: 999999 } })
  const badBody = JSON.stringify({ id: 'EV-FAKE', event_type: 'TRANSACTION.SUCCESS', resource: bad })
  const bd = wxpay.decryptNotifyResource(badBody, cfg)
  const bOk = !bd.ok
  say(`[B] 伪造密钥加密 → 解密: ${bOk ? '✅ 正确拒绝' : '✗ 危险！伪造报文被接受'}`)
  say(`    拒绝原因: ${bd.reason}`)

  // ===== C. 官方查单接口连通性 =====
  // 取一个真实存在的未支付订单号（上一轮自证生成的，或云库最近一笔）
  let probeNo = ''
  try {
    const tcb = require('@cloudbase/node-sdk')
    const db = tcb
      .init({
        env: process.env.WECHAT_CLOUD_ENV_ID,
        secretId: process.env.TENCENTCLOUD_SECRETID,
        secretKey: process.env.TENCENTCLOUD_SECRETKEY,
        region: 'ap-shanghai',
      })
      .database()
    const r = await db.collection('orders').orderBy('createdAt', 'desc').limit(5).get()
    const list = r.data || []
    // 优先取真实业务订单号（GD…），其次任意有 orderNo 的记录
    probeNo =
      (list.find((o) => o.orderNo && o.orderNo.startsWith('GD')) || list.find((o) => o.orderNo) || {}).orderNo || ''
  } catch (e) {
    say('    (云库读取跳过: ' + e.message + ')')
  }

  let cOk = false
  let cNote = ''
  if (probeNo) {
    try {
      const q = await wxpay.queryOrder({ outTradeNo: probeNo, cfg })
      cOk = !!q.trade_state
      cNote = `trade_state=${q.trade_state}  amount=${JSON.stringify(q.amount || {})}`
    } catch (e) {
      cNote = '查单异常: ' + e.message
    }
    say(`[C] 官方查单接口: ${cOk ? '✅ 连通' : '✗ 失败'}`)
    say(`    订单 ${probeNo} → ${cNote}`)
  } else {
    say('[C] 官方查单接口: ⚠️ 无可用探针订单号，跳过')
  }

  say('')
  say('=== 结论 ===')
  const pass = aOk && bOk
  say(pass
    ? '✅ 兜底链路可用：真报文能解密落账，伪造报文被 authTag 拦截'
    : '⚠️ 兜底链路存在缺陷，需修复')
  say('   安全边界：resource 由 APIv3 密钥(AES-256-GCM)加密，无密钥方无法通过 authTag 校验；')
  say('   落账前再叠加官方查单接口二次确认，二者一致才置为 paid。')

  fs.mkdirSync(path.join(__dirname, '..', 'report'), { recursive: true })
  fs.writeFileSync(
    path.join(__dirname, '..', 'report', 'notify-fallback-verify.md'),
    '# payNotify 兜底链路验证\n\n```\n' + out.join('\n') + '\n```\n',
    'utf-8',
  )
})().catch((e) => console.error('ERR', e.message))
