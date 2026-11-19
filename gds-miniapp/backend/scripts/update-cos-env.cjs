/**
 * 把 COS 直传配置合并进 getUploadToken 云函数环境变量（不覆盖其它变量）
 * 用法: node scripts/update-cos-env.cjs
 *
 * 背景：云开发环境（企业主体）和 COS 桶（个人账号 1329086304）不同账号，
 * 但 COS 签名只需要「密钥和桶同账号」即可，云函数只是拿环境变量里的密钥算签名，
 * 与它运行在哪个环境无关。密钥绝不写进前端代码。
 */
const fs = require('fs')
const path = require('path')
const { scf } = require('tencentcloud-sdk-nodejs-scf')

const envFile = fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf-8')
const env = {}
for (const line of envFile.split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
  if (m) env[m[1]] = m[2].trim()
}

const ENV_ID = env.WECHAT_CLOUD_ENV_ID
const REGION = 'ap-shanghai'
const FN = 'getUploadToken'

const COS_VARS = {
  COS_SECRET_ID: env.COS_SECRET_ID,
  COS_SECRET_KEY: env.COS_SECRET_KEY,
  COS_BUCKET: env.COS_BUCKET,
  COS_REGION: env.COS_REGION,
  COS_CDN_DOMAIN: env.COS_CDN_DOMAIN || '',
}

const miss = Object.entries(COS_VARS).filter(([k, v]) => ['COS_SECRET_ID', 'COS_SECRET_KEY', 'COS_BUCKET', 'COS_REGION'].includes(k) && !v).map(([k]) => k)
if (miss.length) {
  console.error('✗ .env 缺少：' + miss.join(', '))
  process.exit(1)
}

const ScfClient = scf.v20180416.Client
const client = new ScfClient({
  credential: { secretId: env.TENCENTCLOUD_SECRETID, secretKey: env.TENCENTCLOUD_SECRETKEY },
  region: REGION,
})

async function main() {
  console.log(`=== ${FN} (ns=${ENV_ID}) ===`)
  let current = []
  try {
    const res = await client.GetFunction({ FunctionName: FN, Namespace: ENV_ID })
    current = (res.Environment && res.Environment.Variables) || []
    console.log(`  现有变量: ${current.map(v => v.Key).join(', ') || '(无)'}`)
  } catch (e) {
    console.error(`  ✗ GetFunction 失败: ${e.message || e}`)
    process.exit(1)
  }

  const map = {}
  for (const v of current) map[v.Key] = v.Value
  Object.assign(map, COS_VARS)
  const merged = Object.entries(map).map(([Key, Value]) => ({ Key, Value }))
  console.log(`  合并后: ${merged.map(v => v.Key).join(', ')}`)

  try {
    await client.UpdateFunctionConfiguration({
      FunctionName: FN,
      Namespace: ENV_ID,
      Environment: { Variables: merged },
    })
    console.log('  ✓ COS 环境变量已写入（代码无需重部署即生效）')
  } catch (e) {
    console.error(`  ✗ UpdateFunctionConfiguration 失败: ${e.message || e}`)
    process.exit(1)
  }
}

main()
