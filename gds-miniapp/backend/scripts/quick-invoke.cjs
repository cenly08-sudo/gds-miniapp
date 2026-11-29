require('dotenv').config({ path: require('path').join(__dirname, '../.env') })
/**
 * 触发已上线的 seedTestData（灌库）+ dataQuery 验证
 * 微信云开发函数走 TCB 服务 InvokeCloudFunction（非 SCF InvokeFunction）
 * 参数 FunctionArg=JSON 串；返回 Result.RetMsg=base64
 */
const crypto = require('crypto')
const ENV_ID = 'gds-miniapp-d8g2147h6dc3668fe'
const SECRET_ID = process.env.TENCENTCLOUD_SECRETID
const SECRET_KEY = process.env.TENCENTCLOUD_SECRETKEY
if (!SECRET_ID || !SECRET_KEY) throw new Error('缺少 TENCENTCLOUD_SECRETID/SECRETKEY，请在 backend/.env 配置')
const REGION = 'ap-shanghai', HOST = 'tcb.tencentcloudapi.com', VERSION = '2018-06-08', SERVICE = 'tcb'

function sha256(s) { return crypto.createHash('sha256').update(s).digest('hex') }
function hmac(k, s) { return crypto.createHmac('sha256', k).update(s).digest() }

async function callTcb(action, payload) {
  const now = Math.floor(Date.now() / 1000)
  const date = new Date(now * 1000).toISOString().slice(0, 10)
  const body = JSON.stringify(payload)
  const hashed = sha256(body)
  const ch = `content-type:application/json; charset=utf-8\nhost:${HOST}\n`
  const cr = `POST\n/\n\n${ch}\ncontent-type;host\n${hashed}`
  const scope = `${date}/${SERVICE}/tc3_request`
  const sts = `TC3-HMAC-SHA256\n${now}\n${scope}\n${sha256(cr)}`
  const sd = hmac(`TC3${SECRET_KEY}`, date), ss = hmac(sd, SERVICE), sk = hmac(ss, 'tc3_request')
  const sig = crypto.createHmac('sha256', sk).update(sts).digest('hex')
  const auth = `TC3-HMAC-SHA256 Credential=${SECRET_ID}/${scope}, SignedHeaders=content-type;host, Signature=${sig}`
  const https = require('https')
  return new Promise((res, rej) => {
    const req = https.request({ hostname: HOST, path: '/', method: 'POST', headers: {
      Authorization: auth, 'Content-Type': 'application/json; charset=utf-8', Host: HOST,
      'X-TC-Action': action, 'X-TC-Timestamp': now, 'X-TC-Version': VERSION, 'X-TC-Region': REGION,
      'Content-Length': Buffer.byteLength(body),
    } }, r => { let c = ''; r.on('data', d => c += d); r.on('end', () => {
      try { res({ status: r.statusCode, data: JSON.parse(c) }) } catch (e) { rej(new Error('parse: ' + c.slice(0, 300))) }
    }) })
    req.on('error', rej); req.write(body); req.end()
  })
}

async function invokeFn(fn, event = {}) {
  const res = await callTcb('InvokeCloudFunction', {
    EnvId: ENV_ID, FunctionName: fn, FunctionArg: JSON.stringify(event),
  })
  const r = res.data?.Response
  if (r?.Error) return { error: r.Error }
  const ret = r?.Result?.RetMsg
  if (!ret) return r?.Result || {}
  try { return JSON.parse(Buffer.from(ret, 'base64').toString('utf8')) } catch (e) { return ret }
}

;(async () => {
  console.log('=== seedTestData 灌库 ===')
  console.log(JSON.stringify(await invokeFn('seedTestData', {}), null, 2))
  console.log('=== dataQuery 验证 ===')
  for (const col of ['foods', 'yards', 'posts']) {
    const q = await invokeFn('dataQuery', { collection: col, limit: 100 })
    console.log(`  ${col}: total=${q?.total} sample=${q?.list?.[0]?.name || q?.list?.[0]?.title || '-'}`)
  }
})().catch(e => { console.error('Fatal', e); process.exit(1) })
