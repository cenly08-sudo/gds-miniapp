/**
 * 把微信支付密钥（含 APIv3）合并进云函数环境变量（不覆盖其它变量）
 * 用法: node scripts/update-wxpay-env.cjs
 */
const fs = require('fs')
const path = require('path')
const { scf } = require('tencentcloud-sdk-nodejs-scf')

// 读 backend/.env
const envFile = fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf-8')
const env = {}
for (const line of envFile.split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
  if (m) env[m[1]] = m[2].trim()
}

const ENV_ID = env.WECHAT_CLOUD_ENV_ID
const REGION = 'ap-shanghai'
const FNS = ['orderPay', 'payNotify']

// 要写入的支付变量（保留 GDS_ENV_ID 等其它变量）
const PAY_VARS = {
  WXPAY_MCH_ID: env.WXPAY_MCH_ID,
  WXPAY_APP_ID: env.WXPAY_APP_ID,
  WXPAY_SERIAL_NO: env.WXPAY_SERIAL_NO,
  WXPAY_API_V3_KEY: env.WXPAY_API_V3_KEY,
  WXPAY_NOTIFY_URL: env.WXPAY_NOTIFY_URL,
  WXPAY_PUB_KEY_ID: env.WXPAY_PUB_KEY_ID || '',
  WXPAY_PUB_KEY: env.WXPAY_PUB_KEY || '',
  WXPAY_PRIVATE_KEY: env.WXPAY_PRIVATE_KEY,
}

if (!PAY_VARS.WXPAY_API_V3_KEY) {
  console.error('✗ .env 里 WXPAY_API_V3_KEY 为空')
  process.exit(1)
}

const ScfClient = scf.v20180416.Client
const client = new ScfClient({
  credential: { secretId: env.TENCENTCLOUD_SECRETID, secretKey: env.TENCENTCLOUD_SECRETKEY },
  region: REGION,
})

async function main() {
  for (const fn of FNS) {
    console.log(`\n=== ${fn} (ns=${ENV_ID}) ===`)
    let current = {}
    try {
      const res = await client.GetFunction({ FunctionName: fn, Namespace: ENV_ID })
      current = (res.Environment && res.Environment.Variables) || []
      console.log(`  现有变量: ${current.map(v => v.Key).join(', ') || '(无)'}`)
    } catch (e) {
      console.error(`  ✗ GetFunction 失败: ${e.message || e}`)
      continue
    }

    // 合并：现有 + 支付变量（支付变量优先）
    const map = {}
    for (const v of current) map[v.Key] = v.Value
    delete map.WXPAY_APIV3_KEY // 清掉早前写错名的变量
    Object.assign(map, PAY_VARS)
    const merged = Object.entries(map).map(([Key, Value]) => ({ Key, Value }))
    console.log(`  合并后: ${merged.map(v => v.Key).join(', ')}`)

    try {
      await client.UpdateFunctionConfiguration({
        FunctionName: fn,
        Namespace: ENV_ID,
        Environment: { Variables: merged },
      })
      console.log(`  ✓ 环境变量已更新`)
    } catch (e) {
      console.error(`  ✗ UpdateFunctionConfiguration 失败: ${e.message || e}`)
    }
  }
  console.log('\n完成')
}

main()
