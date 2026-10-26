/**
 * 支付闸门巡检 / 设置（直连腾讯云 SCF API，绕开 cloudbase CLI）
 *
 * 用法：
 *   node scripts/pay-gate.js                 # 只查，不改
 *   node scripts/pay-gate.js --apply         # 把 PAY_GATE_MODE 设为 off
 *   node scripts/pay-gate.js --mode=on       # 与 --apply 配合，切到指定档位（off|whitelist|on）
 *   node scripts/pay-gate.js --fn=orderPay   # 指定云函数（默认 orderPay）
 *
 * 背景：orderPay 里 `process.env.PAY_GATE_MODE` 未设置时默认 on（向后兼容），
 * 备案期间必须显式设为 off，否则体验成员点支付会走到演示/真支付分支。
 */
const fs = require('fs')
const path = require('path')
const crypto = require('https') && require('crypto')
const https = require('https')

// ---- 读 .env（不打印密钥）----
function loadEnv() {
  const p = path.join(__dirname, '..', '.env')
  if (!fs.existsSync(p)) return
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line)
    if (!m) continue
    if (process.env[m[1]] === undefined) process.env[m[1]] = m[2].trim()
  }
}
loadEnv()

const args = process.argv.slice(2)
const arg = (k, d) => {
  const hit = args.find((a) => a.startsWith(`--${k}=`))
  return hit ? hit.split('=')[1] : d
}
const APPLY = args.includes('--apply')
const MODE = arg('mode', 'off')
const FN = arg('fn', 'orderPay')
// 新环境（公司主体，2026-10-21 迁移）
const ENV_ID = process.env.WECHAT_CLOUD_ENV_ID || arg('env', 'gengdushe166-d8go6gztgb6805c4f')
const SECRET_ID = process.env.TENCENTCLOUD_SECRETID
const SECRET_KEY = process.env.TENCENTCLOUD_SECRETKEY
const REGION = 'ap-shanghai'
const HOST = 'scf.tencentcloudapi.com'
const VERSION = '2018-04-16'
const SERVICE = 'scf'

if (!SECRET_ID || !SECRET_KEY) {
  console.error('缺少 TENCENTCLOUD_SECRETID / TENCENTCLOUD_SECRETKEY（检查 backend/.env）')
  process.exit(1)
}

function sha256(s) { return crypto.createHash('sha256').update(s).digest('hex') }
function hmac(key, s) { return crypto.createHmac('sha256', key).update(s).digest() }

function callScf(action, payload) {
  const now = Math.floor(Date.now() / 1000)
  const date = new Date(now * 1000).toISOString().slice(0, 10)
  const body = JSON.stringify(payload)
  const canonicalHeaders = `content-type:application/json; charset=utf-8\nhost:${HOST}\n`
  const signedHeaders = 'content-type;host'
  const canonicalRequest = `POST\n/\n\n${canonicalHeaders}\n${signedHeaders}\n${sha256(body)}`
  const credentialScope = `${date}/${SERVICE}/tc3_request`
  const stringToSign = `TC3-HMAC-SHA256\n${now}\n${credentialScope}\n${sha256(canonicalRequest)}`
  const secretDate = hmac(`TC3${SECRET_KEY}`, date)
  const secretService = hmac(secretDate, SERVICE)
  const secretSigning = hmac(secretService, 'tc3_request')
  const signature = crypto.createHmac('sha256', secretSigning).update(stringToSign).digest('hex')
  const auth = `TC3-HMAC-SHA256 Credential=${SECRET_ID}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`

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
    }, (res) => {
      let chunks = ''
      res.on('data', (d) => (chunks += d))
      res.on('end', () => {
        try { resolve(JSON.parse(chunks)) } catch (e) { reject(new Error('parse fail: ' + chunks.slice(0, 300))) }
      })
    })
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

async function getFn() {
  const r = await callScf('GetFunction', { FunctionName: FN, Namespace: ENV_ID })
  const resp = r.Response || {}
  if (resp.Error) return { err: resp.Error }
  return {
    name: resp.FunctionName,
    runtime: resp.Runtime,
    env: (resp.Environment && resp.Environment.Variables) || [],
    modTime: resp.ModTime,
  }
}

async function setEnv(vars) {
  const r = await callScf('UpdateFunctionConfiguration', {
    FunctionName: FN,
    Namespace: ENV_ID,
    Environment: { Variables: vars },
  })
  return r.Response || {}
}

function show(info) {
  console.log(`\n云函数：${info.name}（${info.runtime}）  环境：${ENV_ID}`)
  console.log(`更新时间：${info.modTime}`)
  console.log('环境变量：')
  if (!info.env.length) console.log('  （空）')
  for (const v of info.env) console.log(`  ${v.Key} = ${v.Value}`)
  const gate = info.env.find((v) => v.Key === 'PAY_GATE_MODE')
  const mode = gate ? String(gate.Value).trim().toLowerCase() : '(未设置 → 代码默认 on)'
  console.log(`\nPAY_GATE_MODE = ${mode}`)
  return gate ? mode : null
}

async function main() {
  const info = await getFn()
  if (info.err) {
    console.error('GetFunction 失败：', info.err.Code, info.err.Message)
    process.exit(2)
  }
  const cur = show(info)

  if (!APPLY) {
    console.log(cur === 'off'
      ? '\n✅ 已是 off，无需改动'
      : `\n⚠️ 不是 off${cur === null ? '（未设置，代码默认 on）' : ''}。加 --apply 可设为 off`)
    return
  }

  const vars = info.env.filter((v) => v.Key !== 'PAY_GATE_MODE')
  vars.push({ Key: 'PAY_GATE_MODE', Value: MODE })
  console.log(`\n设置 PAY_GATE_MODE=${MODE} ...`)
  const r = await setEnv(vars)
  if (r.Error) {
    console.error('设置失败：', r.Error.Code, r.Error.Message)
    process.exit(3)
  }
  await new Promise((s) => setTimeout(s, 2500))
  const after = await getFn()
  if (after.err) { console.error('回读失败：', after.err.Code); process.exit(4) }
  const cur2 = show(after)
  console.log(cur2 === MODE ? `\n✅ 已确认生效：PAY_GATE_MODE=${cur2}` : `\n❌ 回读不一致：${cur2}`)
}

main().catch((e) => { console.error('Fatal:', e.message); process.exit(1) })
