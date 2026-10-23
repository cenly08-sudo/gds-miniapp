/**
 * 列出云开发命名空间下所有 SCF 函数（排查「到底有没有部署上去」）
 * 用法：node backend/scripts/list-functions.cjs
 */
const path = require('path')
const fs = require('fs')
const crypto = require('crypto')
const https = require('https')

const BACKEND = path.join(__dirname, '..')
const env = {}
fs.readFileSync(path.join(BACKEND, '.env'), 'utf-8').split('\n').forEach((l) => {
  const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
  if (m) env[m[1]] = m[2].trim()
})
const SID = env.TENCENTCLOUD_SECRETID
const SK = env.TENCENTCLOUD_SECRETKEY
const NS = env.WECHAT_CLOUD_ENV_ID
const HOST = 'scf.tencentcloudapi.com'

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex')
const hmac = (k, s) => crypto.createHmac('sha256', k).update(s).digest()

function call(action, payload) {
  const now = Math.floor(Date.now() / 1000)
  const date = new Date(now * 1000).toISOString().slice(0, 10)
  const body = JSON.stringify(payload)
  const ch = 'content-type:application/json; charset=utf-8\nhost:' + HOST + '\n'
  const sh = 'content-type;host'
  const cr = 'POST\n/\n\n' + ch + '\n' + sh + '\n' + sha256(body)
  const scope = date + '/scf/tc3_request'
  const sts = 'TC3-HMAC-SHA256\n' + now + '\n' + scope + '\n' + sha256(cr)
  const kd = hmac('TC3' + SK, date), ks = hmac(kd, 'scf'), kg = hmac(ks, 'tc3_request')
  const sig = crypto.createHmac('sha256', kg).update(sts).digest('hex')
  const auth = 'TC3-HMAC-SHA256 Credential=' + SID + '/' + scope + ', SignedHeaders=' + sh + ', Signature=' + sig
  return new Promise((res, rej) => {
    const req = https.request({
      hostname: HOST, path: '/', method: 'POST',
      headers: {
        Authorization: auth, 'Content-Type': 'application/json; charset=utf-8', Host: HOST,
        'X-TC-Action': action, 'X-TC-Timestamp': now, 'X-TC-Version': '2018-04-16',
        'X-TC-Region': 'ap-shanghai', 'Content-Length': Buffer.byteLength(body),
      },
    }, (r) => {
      let c = ''
      r.on('data', (d) => (c += d))
      r.on('end', () => { try { res(JSON.parse(c)) } catch (e) { rej(new Error(c.slice(0, 300))) } })
    })
    req.on('error', rej)
    req.write(body)
    req.end()
  })
}

;(async () => {
  const r = await call('ListFunctions', { Namespace: NS, Limit: 100 })
  const R = r.Response
  if (R && R.Error) { console.log('ERR', R.Error.Code, R.Error.Message); return }
  console.log(`env=${NS} count=${R.Functions.length}`)
  R.Functions.forEach((f) => console.log(` - ${f.FunctionName} | ${f.Runtime} | ${f.Status} | ${f.ModTime}`))
})().catch((e) => console.error('ERR', e.message))
