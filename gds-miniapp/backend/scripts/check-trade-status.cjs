/**
 * 查询小程序交易/发货管理接入状态（官方接口）
 * - /wxa/sec/order/is_trade_managed                          是否已开通发货信息管理服务
 * - /wxa/sec/order/is_trade_management_confirmation_completed 是否完成交易结算管理确认
 */
const fs = require('fs')
const path = require('path')
const https = require('https')

const envFile = fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf-8')
const env = {}
for (const line of envFile.split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
  if (m) env[m[1]] = m[2].trim()
}

function post(host, p, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : ''
    const req = https.request({
      hostname: host, path: p, method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) },
    }, res => {
      let c = ''
      res.on('data', d => (c += d))
      res.on('end', () => { try { resolve(JSON.parse(c)) } catch (e) { reject(new Error(c.slice(0, 300))) } })
    })
    req.on('error', reject)
    if (data) req.write(data)
    req.end()
  })
}

;(async () => {
  const tk = await post('api.weixin.qq.com', '/cgi-bin/stable_token', {
    grant_type: 'client_credential',
    appid: env.WX_APPID,
    secret: env.WX_SECRET,
    force_refresh: false,
  })
  if (!tk.access_token) {
    console.log('取 token 失败:', JSON.stringify(tk))
    return
  }
  const t = tk.access_token
  const body = { appid: env.WX_APPID }
  console.log('APPID:', env.WX_APPID)
  const a = await post('api.weixin.qq.com', `/wxa/sec/order/is_trade_managed?access_token=${t}`, body)
  console.log('① 是否已开通发货信息管理服务:', JSON.stringify(a))
  const b = await post('api.weixin.qq.com', `/wxa/sec/order/is_trade_management_confirmation_completed?access_token=${t}`, body)
  console.log('② 是否完成交易结算管理确认:', JSON.stringify(b))
})().catch(e => console.error('ERR', e.message))
