/**
 * 小程序账号综合状态诊断（认证 / 交易管理 / 待发货订单）
 * 用法: node scripts/check-mp-status.cjs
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

const REALNAME = { '-1': '未认证', 1: '未认证', 2: '已认证', 3: '认证中', 4: '认证失败' }

;(async () => {
  const tk = await post('api.weixin.qq.com', '/cgi-bin/stable_token', {
    grant_type: 'client_credential',
    appid: env.WX_APPID,
    secret: env.WX_SECRET,
    force_refresh: false,
  })
  if (!tk.access_token) return console.log('取 token 失败:', JSON.stringify(tk))
  const t = tk.access_token
  const q = `access_token=${t}`

  const info = await post('api.weixin.qq.com', `/cgi-bin/account/getaccountbasicinfo?${q}`, { appid: env.WX_APPID })
  console.log('=== 账号基本信息 ===')
  if (info.errcode) {
    console.log('查询失败:', JSON.stringify(info))
  } else {
    console.log('昵称        :', info.nickname || info.wx_verify_info?.nickname)
    console.log('账号类型    :', info.account_type)
    console.log('主体类型    :', info.principal_type)
    console.log('realname    :', info.realname_status, '→', REALNAME[info.realname_status] || '未知')
    console.log('主体名称    :', info.principal_name || '-')
    if (info.wx_verify_info) {
      console.log('认证信息    :', JSON.stringify(info.wx_verify_info).slice(0, 400))
    }
    console.log('原始字段    :', Object.keys(info).join(','))
  }

  const now = Math.floor(Date.now() / 1000)
  const list = await post('api.weixin.qq.com', `/wxa/sec/order/get_order_list?${q}`, {
    pay_time_range: { begin_time: now - 30 * 86400, end_time: now },
    order_state: 2,
  })
  console.log('\n=== 待发货订单（order_state=2，近30天）===')
  console.log(JSON.stringify(list).slice(0, 800))

  // 违规记录（如接口存在）
  const vio = await post('api.weixin.qq.com', `/wxa/sec/violation/getviolationlist?${q}`, { page_no: 1, page_size: 10 })
  console.log('\n=== 违规记录 ===')
  console.log(JSON.stringify(vio).slice(0, 600))
})().catch(e => console.error('ERR', e.message))
