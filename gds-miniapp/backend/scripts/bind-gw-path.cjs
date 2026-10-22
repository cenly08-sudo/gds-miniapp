/**
 * 临时给云函数绑一条云接入（免鉴权）路径，用于联调取证。
 * 用法: MSYS_NO_PATHCONV=1 node bind-gw-path.cjs /oc-tmp orderCreate
 * ⚠️ 用完必须删: MSYS_NO_PATHCONV=1 node delete-gw-path.cjs /oc-tmp
 */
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
const TARGET_PATH = process.argv[2] || '/tmp-gw'
const FUNC_NAME = process.argv[3] || 'dataQuery'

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
  const list = await callApi('tcb.tencentcloudapi.com', 'tcb', '2018-06-08', 'DescribeCloudBaseGWAPI', { ServiceId: ENV_ID, Domain: '*' })
  const exist = (list.Response.APISet || []).find(x => x.Path === TARGET_PATH)
  if (exist) {
    await callApi('tcb.tencentcloudapi.com', 'tcb', '2018-06-08', 'DeleteCloudBaseGWAPI', { ServiceId: ENV_ID, APIId: exist.APIId })
  }
  // Type=1 事件函数（Type=6 是 HTTP 函数，会 400）
  const cr = await callApi('tcb.tencentcloudapi.com', 'tcb', '2018-06-08', 'CreateCloudBaseGWAPI', {
    ServiceId: ENV_ID, Path: TARGET_PATH, Type: 1, Name: FUNC_NAME, AuthSwitch: 2, EnableUnion: true,
  })
  const r = cr.Response || {}
  console.log('CREATE', TARGET_PATH, '→', FUNC_NAME, r.Error ? JSON.stringify(r.Error) : `OK id=${r.APIId}`)
}
main().catch(e => { console.error('ERR', e.message); process.exit(1) })
