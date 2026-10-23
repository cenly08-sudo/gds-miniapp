/**
 * 部署云函数到 SCF（直连 SCF API，绕开 cloudbase CLI 的轮询 bug）
 *
 * 用法：
 *   node scripts/deploy-cf.cjs <函数名> [<函数名2> ...]
 *   node scripts/deploy-cf.cjs userProfile
 *
 * 依赖 backend/.env 中的 TENCENTCLOUD_SECRETID / TENCENTCLOUD_SECRETKEY / WECHAT_CLOUD_ENV_ID
 */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const https = require('https')

const BACKEND = path.join(__dirname, '..')
const env = {}
fs.readFileSync(path.join(BACKEND, '.env'), 'utf-8')
  .split('\n')
  .forEach((l) => {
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

  const canonicalHeaders = 'content-type:application/json; charset=utf-8\nhost:' + HOST + '\n'
  const signedHeaders = 'content-type;host'
  const canonicalRequest = 'POST\n/\n\n' + canonicalHeaders + '\n' + signedHeaders + '\n' + sha256(body)

  const credentialScope = date + '/scf/tc3_request'
  const stringToSign =
    'TC3-HMAC-SHA256\n' + now + '\n' + credentialScope + '\n' + sha256(canonicalRequest)

  const kDate = hmac('TC3' + SK, date)
  const kService = hmac(kDate, 'scf')
  const kSigning = hmac(kService, 'tc3_request')
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex')

  const auth =
    'TC3-HMAC-SHA256 Credential=' +
    SID +
    '/' +
    credentialScope +
    ', SignedHeaders=' +
    signedHeaders +
    ', Signature=' +
    signature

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
          'X-TC-Version': '2018-04-16',
          'X-TC-Region': 'ap-shanghai',
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (res) => {
        let c = ''
        res.on('data', (d) => (c += d))
        res.on('end', () => {
          try {
            resolve(JSON.parse(c))
          } catch (e) {
            reject(new Error(c.slice(0, 300)))
          }
        })
      }
    )
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

;(async () => {
  const names = process.argv.slice(2)
  if (!names.length) {
    console.error('用法: node scripts/deploy-cf.cjs <函数名> [...]')
    process.exit(1)
  }

  for (const name of names) {
    const zipPath = path.join(BACKEND, 'dist', 'cloudfunctions', name + '.zip')
    if (!fs.existsSync(zipPath)) {
      console.log(`✗ ${name}: 找不到 ${zipPath}，请先运行 pack-cf.py`)
      continue
    }
    const zip = fs.readFileSync(zipPath)

    // 已存在则更新代码，不存在则先创建
    const list = await call('GetFunction', { FunctionName: name, Namespace: NS })
    let res
    if (list.Response && list.Response.Error) {
      // 最小必填集：多余字段会触发 Stamp / UnknownParameter 之类的校验
      res = await call('CreateFunction', {
        FunctionName: name,
        Namespace: NS,
        Code: { ZipFile: zip.toString('base64') },
        Runtime: 'Nodejs18.15',
        Handler: 'index.main',
        InstallDependency: 'TRUE',
      })
    } else {
      res = await call('UpdateFunctionCode', {
        FunctionName: name,
        Namespace: NS,
        ZipFile: zip.toString('base64'),
        InstallDependency: 'TRUE',
      })
    }
    const e = res.Response && res.Response.Error
    console.log(`${name}: ` + (e ? `✗ ${e.Code} ${e.Message}` : '✓ 已部署'))
  }
})().catch((e) => console.error('ERR', e.message))
