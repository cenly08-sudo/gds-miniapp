/**
 * 给 payNotify 创建 CloudBase 云接入（HTTP 访问服务）公网路径
 * 用法: node scripts/create-gw-paynotify.cjs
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
const REGION = 'ap-shanghai'
const HOST = 'tcb.tencentcloudapi.com'
const SERVICE = 'tcb'

function sha256(s) { return crypto.createHash('sha256').update(s).digest('hex') }
function hmac(key, s) { return crypto.createHmac('sha256', key).update(s).digest() }

function callTcb(action, payload) {
  const now = Math.floor(Date.now() / 1000)
  const date = new Date(now * 1000).toISOString().slice(0, 10)
  const body = JSON.stringify(payload)
  const canonicalHeaders = `content-type:application/json; charset=utf-8\nhost:${HOST}\n`
  const canonicalRequest = `POST\n/\n\n${canonicalHeaders}\ncontent-type;host\n${sha256(body)}`
  const credentialScope = `${date}/${SERVICE}/tc3_request`
  const stringToSign = `TC3-HMAC-SHA256\n${now}\n${credentialScope}\n${sha256(canonicalRequest)}`
  const signing = hmac(hmac(hmac(`TC3${SECRET_KEY}`, date), SERVICE), 'tc3_request')
  const signature = crypto.createHmac('sha256', signing).update(stringToSign).digest('hex')
  const auth = `TC3-HMAC-SHA256 Credential=${SECRET_ID}/${credentialScope}, SignedHeaders=content-type;host, Signature=${signature}`
  const https = require('https')
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: HOST, path: '/', method: 'POST',
      headers: {
        Authorization: auth, 'Content-Type': 'application/json; charset=utf-8', Host: HOST,
        'X-TC-Action': action, 'X-TC-Timestamp': now, 'X-TC-Version': '2018-06-08', 'X-TC-Region': REGION,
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
  // 1. 查环境是否已有云接入 serviceId
  const envRes = await callTcb('DescribeEnvs', { EnvId: ENV_ID })
  const envInfo = envRes.Response && envRes.Response.EnvList && envRes.Response.EnvList[0]
  if (!envInfo) { console.error('DescribeEnvs 失败:', JSON.stringify(envRes)); process.exit(1) }
  console.log('env 状态:', envInfo.Status, '| serviceId:', envInfo.Source && envInfo.Source.serviceId || '(未开通云接入)')

  // 2. 创建云接入路径 → payNotify（免鉴权）
  const r = await callTcb('CreateCloudBaseGWAPI', {
    EnableUnion: true,
    Path: '/payNotify',
    ServiceId: ENV_ID,
    Type: 6, // 云函数
    Name: 'payNotify',
    AuthSwitch: 2, // 免鉴权
    PathTransmission: 2,
    EnableRegion: true,
    Domain: '*',
  })
  console.log('CreateCloudBaseGWAPI:', JSON.stringify(r, null, 2))

  // 3. 拿到最终域名
  const envRes2 = await callTcb('DescribeEnvs', { EnvId: ENV_ID })
  const src = envRes2.Response.EnvList[0].Source
  console.log('云接入信息:', JSON.stringify(src, null, 2))
}

main().catch(e => { console.error('ERR', e.message); process.exit(1) })
