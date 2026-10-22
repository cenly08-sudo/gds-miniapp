/** 临时调试：查云接入配置 + 函数调用日志 */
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
const REGION = 'ap-shanghai'

function sha256(s) { return crypto.createHash('sha256').update(s).digest('hex') }
function hmac(key, s) { return crypto.createHmac('sha256', key).update(s).digest() }

function callApi(host, service, version, action, payload) {
  const now = Math.floor(Date.now() / 1000)
  const date = new Date(now * 1000).toISOString().slice(0, 10)
  const body = JSON.stringify(payload)
  const canonicalHeaders = `content-type:application/json; charset=utf-8\nhost:${host}\n`
  const canonicalRequest = `POST\n/\n\n${canonicalHeaders}\ncontent-type;host\n${sha256(body)}`
  const credentialScope = `${date}/${service}/tc3_request`
  const stringToSign = `TC3-HMAC-SHA256\n${now}\n${credentialScope}\n${sha256(canonicalRequest)}`
  const signing = hmac(hmac(hmac(`TC3${SECRET_KEY}`, date), service), 'tc3_request')
  const signature = crypto.createHmac('sha256', signing).update(stringToSign).digest('hex')
  const auth = `TC3-HMAC-SHA256 Credential=${SECRET_ID}/${credentialScope}, SignedHeaders=content-type;host, Signature=${signature}`
  const https = require('https')
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: host, path: '/', method: 'POST',
      headers: {
        Authorization: auth, 'Content-Type': 'application/json; charset=utf-8', Host: host,
        'X-TC-Action': action, 'X-TC-Timestamp': now, 'X-TC-Version': version, 'X-TC-Region': REGION,
        'Content-Length': Buffer.byteLength(body),
      },
    }, res => {
      let chunks = ''
      res.on('data', d => (chunks += d))
      res.on('end', () => { try { resolve(JSON.parse(chunks)) } catch (e) { reject(new Error(chunks.slice(0, 300))) } })
    })
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

async function main() {
  const mode = process.argv[2] || 'gw'
  if (mode === 'gw') {
    const r = await callApi('tcb.tencentcloudapi.com', 'tcb', '2018-06-08', 'DescribeCloudBaseGWAPI', { ServiceId: ENV_ID, Domain: '*' })
    console.log(JSON.stringify(r, null, 2))
  } else if (mode === 'env') {
    const r = await callApi('tcb.tencentcloudapi.com', 'tcb', '2018-06-08', 'DescribeEnvs', { EnvId: ENV_ID })
    console.log(JSON.stringify(r, null, 2))
  } else if (mode === 'fix') {
    // 删掉 Type=6 的错误配置，重建为 Type=1（事件函数）
    const list = await callApi('tcb.tencentcloudapi.com', 'tcb', '2018-06-08', 'DescribeCloudBaseGWAPI', { ServiceId: ENV_ID, Domain: '*' })
    const apis = (list.Response.APISet || []).filter(a => a.Path === '/payNotify')
    for (const a of apis) {
      const del = await callApi('tcb.tencentcloudapi.com', 'tcb', '2018-06-08', 'DeleteCloudBaseGWAPI', { ServiceId: ENV_ID, APIId: a.APIId })
      console.log('DELETE', a.APIId, 'Type=' + a.Type, '→', JSON.stringify(del.Response))
    }
    const cr = await callApi('tcb.tencentcloudapi.com', 'tcb', '2018-06-08', 'CreateCloudBaseGWAPI', {
      ServiceId: ENV_ID, Path: '/payNotify', Type: 1, Name: 'payNotify', AuthSwitch: 2, EnableUnion: true,
    })
    console.log('CREATE Type=1:', JSON.stringify(cr.Response))
  } else if (mode === 'log') {
    const r = await callApi('scf.tencentcloudapi.com', 'scf', '2018-04-16', 'GetFunctionLogs', {
      FunctionName: 'payNotify', Namespace: ENV_ID, Limit: 5, Order: 'desc', OrderBy: 'start_time',
    })
    console.log(JSON.stringify(r, null, 2))
  }
}
main().catch(e => { console.error('ERR', e.message); process.exit(1) })
