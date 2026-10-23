/**
 * 设置云函数环境变量（保留现有变量，只覆盖指定的键）
 *
 * 用法:
 *   node scripts/set-cloud-env.cjs <函数名> KEY1=VAL1 KEY2=VAL2
 *
 * 常用（支付总闸）:
 *   node scripts/set-cloud-env.cjs orderPay PAY_GATE_MODE=off
 *   node scripts/set-cloud-env.cjs orderPay PAY_GATE_MODE=whitelist
 *   node scripts/set-cloud-env.cjs orderPay PAY_GATE_MODE=on
 *   node scripts/set-cloud-env.cjs orderPay PAY_GATE_ALLOW_OPENIDS=oXXX1,oXXX2
 *
 * 不带 KEY=VAL 时：只打印该函数当前的变量清单
 */
const fs = require('fs')
const path = require('path')
const { scf } = require('tencentcloud-sdk-nodejs-scf')

const env = {}
fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf-8')
  .split('\n')
  .forEach((l) => {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) env[m[1]] = m[2].trim()
  })

const ENV_ID = env.WECHAT_CLOUD_ENV_ID
const REGION = 'ap-shanghai'

const fn = process.argv[2]
if (!fn) {
  console.log('用法: node scripts/set-cloud-env.cjs <函数名> [KEY=VAL ...]')
  process.exit(1)
}

const pairs = process.argv.slice(3).filter(Boolean)
const kv = {}
for (const p of pairs) {
  const i = p.indexOf('=')
  if (i < 0) {
    console.error(`✗ 参数格式错误（应为 KEY=VAL）: ${p}`)
    process.exit(1)
  }
  kv[p.slice(0, i).trim()] = p.slice(i + 1).trim()
}

const client = new scf.v20180416.Client({
  credential: { secretId: env.TENCENTCLOUD_SECRETID, secretKey: env.TENCENTCLOUD_SECRETKEY },
  region: REGION,
})

;(async () => {
  console.log(`=== ${fn} (ns=${ENV_ID}) ===`)

  let current = []
  try {
    const res = await client.GetFunction({ FunctionName: fn, Namespace: ENV_ID })
    current = (res.Environment && res.Environment.Variables) || []
  } catch (e) {
    console.error('✗ GetFunction 失败: ' + (e.message || e))
    process.exit(1)
  }

  const map = {}
  for (const v of current) map[v.Key] = v.Value

  if (!Object.keys(kv).length) {
    console.log('当前环境变量：')
    Object.entries(map).forEach(([k, v]) => {
      const shown = v.length > 40 ? v.slice(0, 37) + '…' : v
      console.log(`  ${k} = ${shown}`)
    })
    return
  }

  Object.assign(map, kv)
  const merged = Object.entries(map).map(([Key, Value]) => ({ Key, Value }))

  try {
    await client.UpdateFunctionConfiguration({
      FunctionName: fn,
      Namespace: ENV_ID,
      Environment: { Variables: merged },
    })
    console.log('✓ 已更新：')
    Object.entries(kv).forEach(([k, v]) => console.log(`  ${k} = ${v}`))
    console.log('  （其余变量已保留）')
  } catch (e) {
    console.error('✗ UpdateFunctionConfiguration 失败: ' + (e.message || e))
  }
})()
