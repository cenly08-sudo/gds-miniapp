/**
 * 腾讯云 SCF 直连工具（TC3 签名）
 *
 * 背景：cloudbase CLI 在轮询云函数状态时经常性卡死，所有部署/调用脚本
 *       都改成直连 SCF API（见 deploy-tcb-direct.js）。这里把签名与调用
 *       抽出来复用，避免每个脚本都抄一遍。
 *
 * 提供：
 *   callScf(action, payload)        —— 任意 SCF OpenAPI
 *   invokeFn(fnName, payloadObj)    —— 同步调用云函数并返回解析后的 result
 *   setFnTimeout(fnName, seconds)   —— 调整某个函数的执行超时
 */
const path = require('path')
const fs = require('fs')
const crypto = require('crypto')

const BACKEND = path.join(__dirname, '..')

function loadEnv() {
  const env = {}
  const fp = path.join(BACKEND, '.env')
  if (!fs.existsSync(fp)) throw new Error('缺少 backend/.env')
  fs.readFileSync(fp, 'utf-8').split('\n').forEach((l) => {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) env[m[1]] = m[2].trim()
  })
  return env
}

const ENV = loadEnv()
const ENV_ID = ENV.WECHAT_CLOUD_ENV_ID
const SECRET_ID = ENV.TENCENTCLOUD_SECRETID
const SECRET_KEY = ENV.TENCENTCLOUD_SECRETKEY
const REGION = 'ap-shanghai'
const HOST = 'scf.tencentcloudapi.com'
const VERSION = '2018-04-16'
const SERVICE = 'scf'

function sha256(s) {
  return crypto.createHash('sha256').update(s).digest('hex')
}
function hmac(key, s) {
  return crypto.createHmac('sha256', key, 'binary').update(s).digest()
}

function callScf(action, payload) {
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
      }
    )
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

/**
 * 同步调用云函数，返回 { ok, error, result, raw }
 * ⚠️ SCF Invoke 的参数名在不同版本 API 下可能是 Payload 或 ClientContext，
 *    这里按 Payload → ClientContext 顺序兜底（deploy-tcb-direct 同款处理）。
 */
async function invokeFn(fnName, payloadObj = {}) {
  const payloadStr = JSON.stringify(payloadObj)
  const tries = [
    { FunctionName: fnName, Namespace: ENV_ID, InvocationType: 'RequestResponse', Payload: payloadStr },
    { FunctionName: fnName, Namespace: ENV_ID, InvocationType: 'RequestResponse', ClientContext: payloadStr },
  ]
  let inv = null
  for (const p of tries) {
    inv = await callScf('Invoke', p)
    const err = inv.data && inv.data.Response && inv.data.Response.Error
    if (!err) break
    if (!/Payload|ClientContext/.test(err.Message || '')) break
  }
  const resp = (inv && inv.data && inv.data.Response) || {}
  if (resp.Error) return { ok: false, error: `${resp.Error.Code} ${resp.Error.Message}` }
  const r = resp.Result || {}
  if (r.FunctionError) {
    // 云函数内部抛异常：RetMsg 里是错误堆栈
    return { ok: false, error: String(r.FunctionError), raw: decode(r.RetMsg) }
  }
  const out = decode(r.RetMsg)
  let result = out
  try {
    result = JSON.parse(out)
  } catch (e) {
    /* 非 JSON 输出原样返回 */
  }
  return { ok: true, result, raw: out }
}

/** RetMsg 可能是纯文本，也可能是 base64 */
function decode(raw) {
  if (!raw) return ''
  try {
    const buf = Buffer.from(raw, 'base64')
    const s = buf.toString('utf8')
    // 只在解码后像 JSON / 可读文本时才用（避免把普通字符串误判）
    if (s && /^[\{\[]|[\x20-\x7e\u4e00-\u9fa5]/.test(s) && !/[\x00-\x08]/.test(s)) return s
  } catch (e) {
    /* ignore */
  }
  return String(raw)
}

/** 调整云函数执行超时（灌数据这类批量写需要更长窗口） */
async function setFnTimeout(fnName, seconds = 60) {
  const res = await callScf('UpdateFunctionConfiguration', {
    FunctionName: fnName,
    Namespace: ENV_ID,
    Timeout: seconds,
    MemorySize: 256,
  })
  const err = res.data && res.data.Response && res.data.Response.Error
  return { ok: !err, error: err ? `${err.Code} ${err.Message}` : '' }
}

module.exports = { callScf, invokeFn, setFnTimeout, ENV_ID, ENV }
