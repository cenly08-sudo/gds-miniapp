require('dotenv').config({ path: require('path').join(__dirname, '../.env') })
/**
 * 直接调 SCF API 部署云函数（不依赖 cloudbase CLI）
 */
const fs = require('fs')
const path = require('path')
const { scf } = require('tencentcloud-sdk-nodejs-scf')

const ENV_ID = 'gds-miniapp-d8g2147h6dc3668fe'
const SECRET_ID = process.env.TENCENTCLOUD_SECRETID
const SECRET_KEY = process.env.TENCENTCLOUD_SECRETKEY
if (!SECRET_ID || !SECRET_KEY) throw new Error('缺少 TENCENTCLOUD_SECRETID/SECRETKEY，请在 backend/.env 配置')
const REGION = 'ap-shanghai'

const ScfClient = scf.v20180416.Client

async function deployFn(fnName, fnDir) {
  console.log(`\n=== ${fnName} ===`)

  const zipPath = path.join(__dirname, '..', 'dist', 'cloudfunctions', `${fnName}.zip`)
  if (!fs.existsSync(zipPath)) {
    console.error(`  ✗ zip 不存在：${zipPath}`)
    return false
  }
  const zipBuf = fs.readFileSync(zipPath)
  console.log(`  zip: ${(zipBuf.length / 1024).toFixed(1)}KB`)

  const client = new ScfClient({
    credential: { secretId: SECRET_ID, secretKey: SECRET_KEY },
    region: REGION,
    profile: {
      httpProfile: { reqTimeout: 30 },
    },
  })

  // 查是否存在
  try {
    await client.GetFunction({ FunctionName: fnName })
    console.log(`  已存在，删除...`)
    await client.DeleteFunction({ FunctionName: fnName })
    await new Promise(r => setTimeout(r, 3000))
  } catch (e) {
    if (!String(e.message || e).includes('ResourceNotFound')) {
      console.log(`  GetFunction 异常: ${e.message || e}`)
    }
  }

  const pkgJson = JSON.parse(fs.readFileSync(path.join(fnDir, 'package.json'), 'utf-8'))

  const params = {
    FunctionName: fnName,
    Runtime: 'Nodejs18.15',
    Handler: 'index.main',
    Code: {
      ZipFile: zipBuf.toString('base64'),
    },
    Environment: {
      Variables: [
        { Key: 'GDS_ENV_ID', Value: ENV_ID },
      ],
    },
    MemorySize: 256,
    Timeout: 30,
    InstallDependency: 'TRUE',
    Description: `gds ${fnName}`,
    // Role 必须传，否则 SCF API 报 ResourceNotFound.Role
    // 简单权限：QCS_SCFFullAccess（SCF 全访问角色）
    Role: 'SCF_QcsRole',
  }

  try {
    const res = await client.CreateFunction(params)
    console.log(`  ✓ 创建成功:`)
    console.log(`    FunctionName: ${res.FunctionName}`)
    console.log(`    FunctionId: ${res.FunctionId || 'n/a'}`)
    console.log(`    Runtime: ${res.Runtime}`)
    console.log(`    Status: ${res.Status || 'n/a'}`)
    return res
  } catch (e) {
    console.error(`  ✗ 创建失败: ${e.message || e}`)
    if (e.code) console.error(`    code: ${e.code}`)
    return null
  }
}

async function main() {
  const fnDir = path.join(__dirname, '..', 'cloudfunctions')
  const fns = ['processShareRebate', 'exportOrders', 'shopApprove', 'createBooking']

  const results = []
  for (const fn of fns) {
    const r = await deployFn(fn, path.join(fnDir, fn))
    results.push({ fn, ok: !!r, id: r?.FunctionId })
    await new Promise(r => setTimeout(r, 1500))
  }

  console.log(`\n=== 汇总 ===`)
  for (const r of results) {
    console.log(`  ${r.ok ? '✓' : '✗'} ${r.fn} ${r.id || ''}`)
  }
  console.log(`\n部署完成（云端后台继续初始化，约 1-2 分钟）`)
}

main().catch(e => {
  console.error('Fatal:', e)
  process.exit(1)
})
