/**
 * 直接调 SCF API 部署云函数（绕开 cloudbase CLI 状态轮询）
 * service: scf, endpoint: scf.tencentcloudapi.com
 * cloudbase CLI 内部也走这个
 */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

/**
 * 读 backend/.env（不依赖 dotenv，也不走 shell source —— 商户私钥是多行值，
 * `set -a; . ./.env` 那种写法会被换行打断报 command not found）
 */
function loadEnvFile() {
  const p = path.join(__dirname, '..', '.env')
  if (!fs.existsSync(p)) return
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/i)
    if (!m) continue
    let v = m[2].trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    if (process.env[m[1]] === undefined) process.env[m[1]] = v
  }
}
loadEnvFile()

/**
 * 环境 ID：默认取 backend/.env 的 WECHAT_CLOUD_ENV_ID。
 * ⚠️ 这里曾经硬编码成最早那个 gds-miniapp-d8g2147h6dc3668fe（已废弃的旧环境），
 *    现在的线上环境是 gengdushe166-...，硬编码会部署到看不到的地方。
 *    命令行 --env=xxx 可覆盖。
 */
const ENV_ID = process.env.WECHAT_CLOUD_ENV_ID || 'gengdushe166-d8go6gztgb6805c4f'
// Never keep cloud credentials in source code. The deploy script already loads
// backend/.env above; fail closed when the required variables are absent.
const SECRET_ID = process.env.TENCENTCLOUD_SECRETID || ''
const SECRET_KEY = process.env.TENCENTCLOUD_SECRETKEY || ''
const REGION = 'ap-shanghai'
const HOST = 'scf.tencentcloudapi.com'
const VERSION = '2018-04-16'  // SCF v20180416
const SERVICE = 'scf'

function sha256(s) { return crypto.createHash('sha256').update(s).digest('hex') }
function hmac(key, s) { return crypto.createHmac('sha256', key).update(s).digest() }

async function callScf(action, payload) {
  if (!SECRET_ID || !SECRET_KEY) {
    throw new Error('Missing TENCENTCLOUD_SECRETID/TENCENTCLOUD_SECRETKEY in backend/.env')
  }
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
      hostname: HOST,
      path: '/',
      method: 'POST',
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
        try {
          const r = JSON.parse(chunks)
          resolve({ status: res.statusCode, data: r })
        } catch (e) { reject(new Error('parse fail: ' + chunks.slice(0, 200))) }
      })
    })
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

async function deployFn(fnName, fnDir) {
  console.log(`\n=== ${fnName} ===`)

  const zipPath = path.join(__dirname, '..', 'dist', 'cloudfunctions', `${fnName}.zip`)
  if (!fs.existsSync(zipPath)) {
    console.error(`  ✗ zip 不存在：${zipPath}`)
    return false
  }
  const zipBuf = fs.readFileSync(zipPath)
  console.log(`  zip: ${(zipBuf.length / 1024).toFixed(1)}KB`)

  // 1. 查函数是否存在（带 Namespace=envId）
  console.log(`  查函数...`)
  const getRes = await callScf('GetFunction', {
    FunctionName: fnName,
    Namespace: ENV_ID,
  })
  console.log(`  GetFunction: ${getRes.status}`, JSON.stringify(getRes.data).slice(0, 200))

  if (getRes.data?.Response?.Error) {
    const code = getRes.data.Response.Error.Code
    if (code === 'ResourceNotFound.FunctionName' || code === 'ResourceNotFound.Function') {
      console.log(`  函数不存在，创建...`)
      const createRes = await callScf('CreateFunction', {
        FunctionName: fnName,
        Namespace: ENV_ID,
        Runtime: 'Nodejs18.15',
        Handler: 'index.main',
        Code: { ZipFile: zipBuf.toString('base64') },
        InstallDependency: 'TRUE',
        MemorySize: 256,
        Timeout: 30,
        Environment: {
          Variables: [{ Key: 'GDS_ENV_ID', Value: ENV_ID }],
        },
        Description: `gds ${fnName}`,
        Role: 'TCB_QcsRole',
        Stamp: 'MINI_QCBASE',
      })
      console.log(`  CreateFunction: ${createRes.status}`, JSON.stringify(createRes.data).slice(0, 300))
      if (createRes.data?.Response?.Error) return false
    } else {
      console.log(`  ⚠️ 其他错误`)
      return false
    }
  } else if (getRes.data?.Response?.FunctionName) {
    console.log(`  函数已存在，更新代码...`)
    const updateRes = await callScf('UpdateFunctionCode', {
      FunctionName: fnName,
      Namespace: ENV_ID,
      ZipFile: zipBuf.toString('base64'),
      InstallDependency: 'TRUE',
    })
    console.log(`  UpdateFunctionCode: ${updateRes.status}`, JSON.stringify(updateRes.data).slice(0, 300))
    if (updateRes.data?.Response?.Error) return false
  } else {
    console.log(`  ⚠️ 未知状态`)
    return false
  }

  return true
}

async function main() {
  const fnDir = path.join(__dirname, '..', 'cloudfunctions')
  // 默认清单；命令行可指定只部署某几个：node scripts/deploy-tcb-direct.js msgSecCheck
  const argFns = process.argv.slice(2).filter((a) => !a.startsWith('--'))
  const fns = argFns.length
    ? argFns
    : ['processShareRebate', 'exportOrders', 'shopApprove', 'createBooking', 'mediaCheck', 'msgSecCheck']
  console.log(`环境：${ENV_ID}`)

  const results = []
  for (const fn of fns) {
    const r = await deployFn(fn, path.join(fnDir, fn))
    results.push({ fn, ok: r })
    await new Promise(r => setTimeout(r, 1500))
  }

  console.log(`\n=== 汇总 ===`)
  for (const r of results) {
    console.log(`  ${r.ok ? '✓' : '✗'} ${r.fn}`)
  }
}

main().catch(e => {
  console.error('Fatal:', e)
  process.exit(1)
})
