/**
 * 用 SCF API 直连校验云函数是否存在 + 触发一次调用
 * 用法：node backend/scripts/probe-cf.cjs <fnName> [action]
 */
const path = require('path')
const fs = require('fs')
const crypto = require('crypto')

const BACKEND = path.join(__dirname, '..')
const env = {}
fs.readFileSync(path.join(BACKEND, '.env'), 'utf-8').split('\n').forEach((l) => {
  const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
  if (m) env[m[1]] = m[2].trim()
})
const ENV_ID = env.WECHAT_CLOUD_ENV_ID
const SECRET_ID = env.TENCENTCLOUD_SECRETID
const SECRET_KEY = env.TENCENTCLOUD_SECRETKEY
const REGION = 'ap-shanghai'
const HOST = 'scf.tencentcloudapi.com'
const VERSION = '2018-04-16'
const SERVICE = 'scf'

function sha256(s) { return crypto.createHash('sha256').update(s).digest('hex') }
function hmac(key, s) { return crypto.createHmac('sha256', key, 'binary').update(s).digest() }

async function callScf(action, payload) {
  const now = Math.floor(Date.now() / 1000)
  const date = new Date(now * 1000).toISOString().slice(0, 10)
  const body = JSON.stringify(payload)
  const hashedPayload = sha256(body)
  const canonicalHeaders = `content-type:application/json; charset=utf-8\nhost:${HOST}\n`
  const signedHeaders = 'content-type;host'
  const canonicalRequest = `POST\n/\n\n${canonicalHeaders}\n${signedHeaders}\n${hashedPayload}`
  const credentialScope = `${date}/${SERVICE}/tc3_request`
  const stringToSign = `TC3-HMAC-SHA256\n${now}\n${credentialScope}\n${sha256(canonicalRequest)}`
  const secretDate = hmac(`TC3${SECRET_KEY}`, date)
  const secretService = hmac(secretDate, SERVICE)
  const secretSigning = hmac(secretService, 'tc3_request')
  const signature = crypto.createHmac('sha256', secretSigning).update(stringToSign).digest('hex')
  const auth = `TC3-HMAC-SHA256 Credential=${SECRET_ID}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`
  const https = require('https')
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: HOST, path: '/', method: 'POST',
      headers: {
        'Authorization': auth,
        'Content-Type': 'application/json; charset=utf-8',
        'Host': HOST,
        'X-TC-Action': action,
        'X-TC-Timestamp': now,
        'X-TC-Version': VERSION,
        'X-TC-Region': REGION,
        'Content-Length': Buffer.byteLength(body),
      },
    }, res => {
      let chunks = ''
      res.on('data', d => chunks += d)
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: JSON.parse(chunks) }) }
        catch (e) { reject(new Error('parse fail: ' + chunks.slice(0, 300))) }
      })
    })
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

;(async () => {
  const fn = process.argv[2] || 'groupBuy'
  const action = process.argv[3] || 'list'

  const get = await callScf('GetFunction', { FunctionName: fn, Namespace: ENV_ID })
  const g = get.data?.Response
  if (g?.Error) {
    console.log(`✗ ${fn} 远端不存在：${g.Error.Code} ${g.Error.Message}`)
    return
  }
  console.log(`✓ ${fn} 存在  Runtime=${g.Runtime} Size=${g.CodeSize || '-'} 更新于=${g.ModTime || '-'}`)

  const payloadStr = JSON.stringify({ action, _probe: true })
  const tryParams = [
    { FunctionName: fn, Namespace: ENV_ID, InvocationType: 'RequestResponse', Payload: payloadStr },
    { FunctionName: fn, Namespace: ENV_ID, InvocationType: 'RequestResponse', ClientContext: payloadStr },
    { FunctionName: fn, Namespace: ENV_ID, InvocationType: 'RequestResponse', LogType: 'Tail', Payload: payloadStr },
  ]
  let inv = null
  for (const p of tryParams) {
    inv = await callScf('Invoke', p)
    const err = inv.data?.Response?.Error
    if (!err) break
    if (!/Payload|ClientContext/.test(err.Message || '')) break
  }
  const i = inv?.data?.Response
  if (i?.Error) { console.log(`✗ 调用失败：${i.Error.Code} ${i.Error.Message}`); return }
  if (i?.Result?.FunctionError) console.log(`  [FunctionError] ${i.Result.FunctionError}`)
  const raw = i?.Result?.RetMsg
  let out = raw
  if (raw) { try { out = JSON.stringify(JSON.parse(raw)) } catch (e) { try { out = Buffer.from(raw, 'base64').toString('utf8') } catch (e2) {} } }
  else out = JSON.stringify(i?.Result)
  console.log(`  invoke/${action} => ${String(out).slice(0, 800)}`)
})().catch(e => { console.error('Fatal', e); process.exit(1) })
