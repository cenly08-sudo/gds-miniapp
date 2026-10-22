/**
 * 试探：给 payNotify 开 SCF 函数 URL（公网 HTTP 访问）
 * 用法: node scripts/try-function-url.cjs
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
const HOST = 'scf.tencentcloudapi.com'
const SERVICE = 'scf'

function sha256(s) { return crypto.createHash('sha256').update(s).digest('hex') }
function hmac(key, s) { return crypto.createHmac('sha256', key).update(s).digest() }

function callScf(action, payload) {
  const now = Math.floor(Date.now() / 1000)
  const date = new Date(now * 1000).toISOString().slice(0, 10)
  const body = JSON.stringify(payload)
  const canonicalHeaders = `content-type:application/json; charset=utf-8\nhost:${HOST}\n`
  const canonicalRequest = `POST\n/\n\n${canonicalHeaders}\ncontent-type;host\n${sha256(body)}`
  const credentialScope = `${date}/${SERVICE}/tc3_request`
  const stringToSign = `TC3-HMAC-SHA256\n${now}\n${credentialScope}\n${sha256(canonicalRequest)}`
  const signature = crypto.createHmac('sha256', hmac(hmac(hmac(`TC3${SECRET_KEY}`, date), SERVICE), 'tc3_request'), stringToSign).digest('hex')
  const auth = `TC3-HMAC-SHA256 Credential=${SECRET_ID}/${credentialScope}, SignedHeaders=content-type;host, Signature=${signature}`
  const https = require('https')
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: HOST, path: '/', method: 'POST',
      headers: {
        Authorization: auth, 'Content-Type': 'application/json; charset=utf-8', Host: HOST,
        'X-TC-Action': action, 'X-TC-Timestamp': now, 'X-TC-Version': '2018-04-16', 'X-TC-Region': REGION,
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
  // 先查是否已开
  const q = await callScf('ListFunctionUrls', { Namespace: ENV_ID, FunctionName: 'payNotify' })
  console.log('ListFunctionUrls:', JSON.stringify(q))
  if (q.Response && q.Response.Error && !/UnknownAction|InvalidAction/i.test(q.Response.Error.Code)) return

  const r = await callScf('CreateFunctionURL', {
    FunctionName: 'payNotify',
    Namespace: ENV_ID,
    AuthType: 'NONE',
    Protocols: ['HTTPS'],
    Qualifier: '$LATEST',
  })
  console.log('CreateFunctionURL:', JSON.stringify(r, null, 2))
}

main().catch(e => { console.error('ERR', e.message); process.exit(1) })
