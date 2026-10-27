/**
 * 探针：查看线上云开发数据库各集合的当前条数
 *
 * 用途：判断「云库到底有没有种子数据」——这决定了内容域（帖子/评论/收藏）
 *      能不能安全地从本地 mock 切到云端。空库直接切 = 页面全白。
 *
 * 走 SCF API Invoke（Namespace = 云环境 ID），与 deploy-tcb-direct 同源。
 *
 * 用法：node scripts/probe-cloud-state.cjs [集合名...]
 */
const path = require('path')
const fs = require('fs')
const crypto = require('crypto')

const BACKEND = path.join(__dirname, '..')
const env = {}
try {
  fs.readFileSync(path.join(BACKEND, '.env'), 'utf-8')
    .split(/\r?\n/)
    .forEach((l) => {
      const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i)
      if (!m) return
      let v = m[2].trim()
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
      env[m[1]] = v
    })
} catch (e) {
  /* .env 缺失则用环境变量 */
}

const ENV_ID = env.WECHAT_CLOUD_ENV_ID || process.env.WECHAT_CLOUD_ENV_ID || 'gengdushe166-d8go6gztgb6805c4f'
const SECRET_ID = env.TENCENTCLOUD_SECRETID || process.env.TENCENTCLOUD_SECRETID
const SECRET_KEY = env.TENCENTCLOUD_SECRETKEY || process.env.TENCENTCLOUD_SECRETKEY
const REGION = 'ap-shanghai'
const HOST = 'scf.tencentcloudapi.com'
const VERSION = '2018-04-16'
const SERVICE = 'scf'

function sha256(s) {
  return crypto.createHash('sha256').update(s).digest('hex')
}
function hmac(key, s) {
  return crypto.createHmac('sha256', key).update(s).digest()
}

async function callScf(action, payload) {
  if (!SECRET_ID || !SECRET_KEY) throw new Error('缺少 TENCENTCLOUD_SECRETID / SECRETKEY')
  const now = Math.floor(Date.now() / 1000)
  const date = new Date(now * 1000).toISOString().slice(0, 10)
  const body = JSON.stringify(payload)
  const canonicalHeaders = `content-type:application/json; charset=utf-8\nhost:${HOST}\n`
  const signedHeaders = 'content-type;host'
  const canonicalRequest = `POST\n/\n\n${canonicalHeaders}\n${signedHeaders}\n${sha256(body)}`
  const credentialScope = `${date}/${SERVICE}/tc3_request`
  const stringToSign = `TC3-HMAC-SHA256\n${now}\n${credentialScope}\n${sha256(canonicalRequest)}`
  const sd = hmac(`TC3${SECRET_KEY}`, date)
  const ss = hmac(sd, SERVICE)
  const sk = hmac(ss, 'tc3_request')
  const signature = crypto.createHmac('sha256', sk).update(stringToSign).digest('hex')
  const auth = `TC3-HMAC-SHA256 Credential=${SECRET_ID}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`

  const https = require('https')
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: HOST,
        path: '/',
        method: 'POST',
        headers: {
          Authorization: auth,
          'Content-Type': 'application/json; charset=utf-8',
          Host: HOST,
          'X-TC-Action': action,
          'X-TC-Timestamp': now,
          'X-TC-Version': VERSION,
          'X-TC-Region': REGION,
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (res) => {
        let chunks = ''
        res.on('data', (d) => (chunks += d))
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, data: JSON.parse(chunks) })
          } catch (e) {
            reject(new Error('parse fail: ' + chunks.slice(0, 300)))
          }
        })
      },
    )
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

/** SCF Invoke 返回的 RetMsg 可能是原文，也可能是 base64 */
function decodeRetMsg(raw) {
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch (e) {
    try {
      return JSON.parse(Buffer.from(raw, 'base64').toString('utf8'))
    } catch (e2) {
      return null
    }
  }
}

async function main() {
  const names = process.argv.slice(2)
  const list = names.length
    ? names
    : ['foods', 'yards', 'posts', 'favorites', 'food_reviews', 'notifications', 'bookings', 'orders']
  console.log('云环境:', ENV_ID)
  console.log('---')
  for (const name of list) {
    try {
      // SCF Invoke 的参数名在不同版本 API 上不一致（Payload / ClientContext），逐个试
      const variants = [
        { Payload: JSON.stringify({ collection: name, limit: 100 }) },
        { ClientContext: JSON.stringify({ collection: name, limit: 100 }) },
      ]
      let inv = null
      for (const extra of variants) {
        inv = await callScf('Invoke', {
          FunctionName: 'dataQuery',
          Namespace: ENV_ID,
          InvocationType: 'RequestResponse',
          ...extra,
        })
        const e = inv.data && inv.data.Response && inv.data.Response.Error
        if (!e) break
        if (!/Payload|ClientContext/.test(e.Message || '')) break
      }
      const r = (inv.data && inv.data.Response) || {}
      if (r.Error) {
        console.log(`${name.padEnd(16)} ERROR  ${r.Error.Code}: ${r.Error.Message}`)
        continue
      }
      if (r.Result && r.Result.FunctionError) {
        console.log(`${name.padEnd(16)} FunctionError ${r.Result.FunctionError}`)
      }
      const decoded = decodeRetMsg(r.Result && r.Result.RetMsg)
      if (decoded && decoded.ok) {
        console.log(`${name.padEnd(16)} OK     total=${decoded.total}`)
      } else {
        console.log(
          `${name.padEnd(16)} ${decoded ? 'FAIL' : 'NO-BODY'}  ${(decoded && decoded.message) || JSON.stringify(r.Result || {}).slice(0, 120)}`
        )
      }
    } catch (e) {
      console.log(`${name.padEnd(16)} 异常 ${e.message}`)
    }
  }
}

main().catch((e) => {
  console.error('Fatal', e.message)
  process.exit(1)
})
