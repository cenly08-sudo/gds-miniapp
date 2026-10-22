/** 查云开发环境信息（是否绑定小程序 AppID） */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const envFile = fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf-8')
const env = {}
for (const line of envFile.split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
  if (m) env[m[1]] = m[2].trim()
}
const SECRET_ID = env.TENCENTCLOUD_SECRETID
const SECRET_KEY = env.TENCENTCLOUD_SECRETKEY
const ENV_ID = env.WECHAT_CLOUD_ENV_ID

function sha256(s) { return crypto.createHash('sha256').update(s).digest('hex') }
function hmac(key, s) { return crypto.createHmac('sha256', key).update(s).digest() }

function callApi(host, service, version, action, payload) {
  const now = Math.floor(Date.now() / 1000)
  const date = new Date(now * 1000).toISOString().slice(0, 10)
  const body = JSON.stringify(payload)
  const ch = `content-type:application/json; charset=utf-8\nhost:${host}\n`
  const cr = `POST\n/\n\n${ch}\ncontent-type;host\n${sha256(body)}`
  const cs = `${date}/${service}/tc3_request`
  const sts = `TC3-HMAC-SHA256\n${now}\n${cs}\n${sha256(cr)}`
  const sg = hmac(hmac(hmac(`TC3${SECRET_KEY}`, date), service), 'tc3_request')
  const sig = crypto.createHmac('sha256', sg).update(sts).digest('hex')
  const auth = `TC3-HMAC-SHA256 Credential=${SECRET_ID}/${cs}, SignedHeaders=content-type;host, Signature=${sig}`
  const https = require('https')
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: host, path: '/', method: 'POST',
      headers: {
        Authorization: auth, 'Content-Type': 'application/json; charset=utf-8', Host: host,
        'X-TC-Action': action, 'X-TC-Timestamp': now, 'X-TC-Version': version, 'X-TC-Region': 'ap-shanghai',
        'Content-Length': Buffer.byteLength(body),
      },
    }, res => {
      let c = ''
      res.on('data', d => (c += d))
      res.on('end', () => { try { resolve(JSON.parse(c)) } catch (e) { reject(new Error(c.slice(0, 300))) } })
    })
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

async function main() {
  const r = await callApi('tcb.tencentcloudapi.com', 'tcb', '2018-06-08', 'DescribeEnvs', { EnvId: ENV_ID })
  const list = (r.Response && r.Response.EnvList) || []
  console.log('env 数量:', list.length)
  for (const e of list) {
    console.log('---')
    console.log('EnvId:', e.EnvId)
    console.log('Alias:', e.Alias, '| Status:', e.Status, '| Source:', e.Source, '| PackageType:', e.PackageType)
    console.log('WxAppId:', e.WxAppId || '(空)', '| AppId:', e.AppId)
    console.log('Region:', e.Region, '| CreateTime:', e.CreateTime)
    console.log('全部字段:', Object.keys(e).join(','))
    console.log('Meta:', JSON.stringify(e.Meta))
    console.log('PlatformId:', JSON.stringify(e.PlatformId))
    console.log('EnvType:', JSON.stringify(e.EnvType), '| EnvStatus:', JSON.stringify(e.EnvStatus))
  }
  if (!list.length) console.log('原始响应:', JSON.stringify(r).slice(0, 600))
}
main().catch(e => { console.error('ERR', e.message); process.exit(1) })
