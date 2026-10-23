/**
 * 通过 SCF 资源接口创建函数（CreateFunction 在云开发命名空间下会报 Stamp 校验错误）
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
  const stringToSign = 'TC3-HMAC-SHA256\n' + now + '\n' + credentialScope + '\n' + sha256(canonicalRequest)
  const kDate = hmac('TC3' + SK, date)
  const kService = hmac(kDate, 'scf')
  const kSigning = hmac(kService, 'tc3_request')
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex')
  const auth =
    'TC3-HMAC-SHA256 Credential=' + SID + '/' + credentialScope + ', SignedHeaders=' + signedHeaders + ', Signature=' + signature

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
            reject(new Error(c.slice(0, 400)))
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
  const target = process.argv[2] || 'userProfile'
  const source = process.argv[3] || 'dataQuery'

  // 1. 用已有函数为模板复制出一个新函数（继承运行时/角色/网络等全部配置）
  const copy = await call('CopyFunction', {
    FunctionName: source,
    NewFunctionName: target,
    Namespace: NS,
    TargetNamespace: NS,
    Description: '个人资料云端持久化',
  })
  const ce = copy.Response && copy.Response.Error
  if (ce) {
    console.log('CopyFunction ✗', ce.Code, ce.Message)
    process.exit(1)
  }
  console.log('CopyFunction ✓ ' + source + ' → ' + target)

  // 2. 复制出来的还是旧代码，立即覆盖为目标 zip
  await new Promise((r) => setTimeout(r, 3000))
  const zip = fs.readFileSync(path.join(BACKEND, 'dist', 'cloudfunctions', target + '.zip'))
  const up = await call('UpdateFunctionCode', {
    FunctionName: target,
    Namespace: NS,
    ZipFile: zip.toString('base64'),
    InstallDependency: 'TRUE',
  })
  const ue = up.Response && up.Response.Error
  console.log('UpdateFunctionCode ' + (ue ? '✗ ' + ue.Code + ' ' + ue.Message : '✓ 代码已更新'))
})().catch((e) => console.error('ERR', e.message))
