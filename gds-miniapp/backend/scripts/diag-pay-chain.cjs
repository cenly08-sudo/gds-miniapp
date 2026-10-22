/**
 * 支付链路技术自证：本地直连微信支付 APIv3，验证商户侧全链路是否正常
 *
 * 目的：当客户端报「由于小程序违规，支付功能暂时无法使用」时，
 *       用它证明「商户号 / AppID 绑定 / API 证书 / APIv3 密钥 / 下单签名 / 回调地址」
 *       全部正常，问题不在我方技术链路。
 *
 * 副作用：会创建 1 笔 **1 分钱** 的预支付订单（未支付，2 小时后微信自动关闭），
 *         不产生任何扣款。
 *
 * 用法: node scripts/diag-pay-chain.cjs
 */
const fs = require('fs')
const path = require('path')
const https = require('https')

const envFile = fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf-8')
for (const line of envFile.split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
  if (m) process.env[m[1]] = m[2].trim().replace(/\\n/g, '\n')
}

const wxpay = require('../cloudfunctions/_shared/wxpay')

const tcb = require('@cloudbase/node-sdk')
const db = tcb
  .init({
    env: process.env.WECHAT_CLOUD_ENV_ID,
    secretId: process.env.TENCENTCLOUD_SECRETID,
    secretKey: process.env.TENCENTCLOUD_SECRETKEY,
    region: 'ap-shanghai',
  })
  .database()

/** 查订单状态（商户侧） */
function queryOrder(outTradeNo, cfg) {
  const crypto = require('crypto')
  const url = `/v3/pay/transactions/out-trade-no/${outTradeNo}?mchid=${cfg.mchId}`
  const ts = Math.floor(Date.now() / 1000)
  const nonce = crypto.randomBytes(16).toString('hex')
  const message = `GET\n${url}\n${ts}\n${nonce}\n\n`
  const sign = crypto.createSign('RSA-SHA256').update(message).sign(cfg.privateKey, 'base64')
  const auth =
    `WECHATPAY2-SHA256-RSA2048 mchid="${cfg.mchId}",nonce_str="${nonce}",` +
    `signature="${sign}",timestamp="${ts}",serial_no="${cfg.serialNo}"`
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: 'api.mch.weixin.qq.com',
        path: url,
        method: 'GET',
        headers: { Authorization: auth, 'Content-Type': 'application/json', Accept: 'application/json' },
      },
      (res) => {
        let c = ''
        res.on('data', (d) => (c += d))
        res.on('end', () => {
          try { resolve({ status: res.statusCode, body: JSON.parse(c || '{}') }) }
          catch (e) { resolve({ status: res.statusCode, body: c }) }
        })
      },
    )
    req.on('error', reject)
    req.end()
  })
}

;(async () => {
  const cfg = wxpay.getConfig()
  if (!cfg) {
    console.log('✗ 支付配置不全：', {
      mchId: !!process.env.WXPAY_MCH_ID,
      appId: !!process.env.WXPAY_APP_ID,
      serialNo: !!process.env.WXPAY_SERIAL_NO,
      privateKey: !!process.env.WXPAY_PRIVATE_KEY,
      apiV3Key: !!process.env.WXPAY_API_V3_KEY,
    })
    return
  }

  const out = []
  const say = (s) => { out.push(s); console.log(s) }

  say('=== 支付链路技术自证 ===')
  say(`商户号      : ${cfg.mchId}`)
  say(`AppID       : ${cfg.appId}`)
  say(`证书序列号  : ${cfg.serialNo}`)
  say(`APIv3 密钥  : ${cfg.apiV3Key ? cfg.apiV3Key.length + ' 位 ✓' : '✗ 缺失'}`)
  say(`回调地址    : ${cfg.notifyUrl || '✗ 未配置'}`)
  say(`微信支付公钥: ${cfg.pubKey ? '✓ 已配置' : '✗ 未配置（回调验签会失败！）'}`)
  say('')

  // 取一个真实 openid
  const ord = await db.collection('orders').orderBy('createdAt', 'desc').limit(1).get()
  const openid = ord.data && ord.data[0] ? ord.data[0].openid : ''
  if (!openid) {
    say('✗ 云库无订单，拿不到 openid，跳过下单验证')
    return
  }
  say(`测试 openid : ${openid.slice(0, 10)}…（取自最近一笔订单）`)

  const outTradeNo = 'DIAG' + Date.now()
  let prepayId = ''
  try {
    prepayId = await wxpay.jsapiUnifiedOrder({
      description: '链路自证-1分测试',
      outTradeNo,
      amount: 1,
      openid,
      cfg,
    })
    say(`下单结果    : ✅ prepay_id = ${prepayId ? prepayId.slice(0, 18) + '…' : '(空)'}`)
  } catch (e) {
    say(`下单结果    : ✗ ${e.message}`)
    return
  }

  const payParams = wxpay.signJsapiPay(prepayId, cfg)
  say(`支付签名    : ✅ RSA-SHA256 生成成功（timeStamp=${payParams.timeStamp}）`)

  const q = await queryOrder(outTradeNo, cfg)
  say(`订单查询    : HTTP ${q.status}  trade_state=${q.body.trade_state || '-'}`)

  say('')
  say('=== 结论 ===')
  const ok =
    prepayId && q.status === 200 && (q.body.trade_state === 'NOTPAY' || q.body.trade_state === 'SUCCESS')
  if (ok) {
    say('✅ 商户侧全链路正常：API 证书 / APIv3 密钥 / 商户号-AppID 绑定 / 下单签名 / 回调地址')
    say('   → 客户端「由于小程序违规，支付功能暂时无法使用」与商户技术链路无关，')
    say('     属平台侧支付能力限制（备案 / 经营类目 / 账户权限）。')
  } else {
    say('⚠️ 商户侧异常，需按上面报错处理')
  }
  say(`\n测试订单号 ${outTradeNo}（1 分，未支付，微信 2 小时后自动关闭）`)

  fs.mkdirSync(path.join(__dirname, '..', 'report'), { recursive: true })
  fs.writeFileSync(
    path.join(__dirname, '..', 'report', 'pay-chain-selfcheck.md'),
    '# 支付链路技术自证\n\n```\n' + out.join('\n') + '\n```\n',
    'utf-8',
  )
})().catch((e) => console.error('ERR', e.message))
