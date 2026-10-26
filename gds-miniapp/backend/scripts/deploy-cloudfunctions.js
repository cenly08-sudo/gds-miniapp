#!/usr/bin/env node
/**
 * 4 个云函数一键部署到微信云开发
 *
 * 自动检测 @cloudbase/cli (tcb)：
 *   - 有：直接调 `tcb fn deploy` 部署各云函数
 *   - 没有：自动安装并继续；或选择"仅打包"模式（输出到 dist/cloudfunctions/*.zip）
 *
 * 用法：
 *   node scripts/deploy-cloudfunctions.js             ← 部署全部 4 个云函数
 *   node scripts/deploy-cloudfunctions.js processShareRebate   ← 单个
 *   node scripts/deploy-cloudfunctions.js --pack-only  ← 只打包不部署
 *
 * 前提：
 *   1. 已运行 npm run setup:env（CLOUD_ENV 已写入 .env）
 *   2. 已 cloudbase login（或输入 secretId/secretKey）
 */

const fs = require('fs')
const path = require('path')
const { execSync, spawnSync } = require('child_process')
const archiver = require('archiver')

const C = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  gray: '\x1b[90m',
  bold: '\x1b[1m',
}
const printOk = (m) => console.log(`${C.green}✓${C.reset} ${m}`)
const printWarn = (m) => console.log(`${C.yellow}⚠${C.reset}  ${m}`)
const printErr = (m) => console.error(`${C.red}✗${C.reset} ${m}`)
const printInfo = (m) => console.log(`${C.gray}${m}${C.reset}`)

const ROOT = path.resolve(__dirname, '..')
const CF_DIR = path.join(ROOT, 'cloudfunctions')
const DIST_DIR = path.join(ROOT, 'dist', 'cloudfunctions')
const ENV_FILE = path.join(ROOT, '.env')

const FN_LIST = [
  'processShareRebate',
  'exportOrders',
  'shopApprove',
  'createBooking',
  'mediaCheck', // 图片/音频异步审核
  'msgSecCheck', // 文本同步审核（提审硬门槛）
]

/* ---------- 工具：找最新 .env ---------- */
function loadEnv() {
  if (!fs.existsSync(ENV_FILE)) {
    printErr(`未找到 ${ENV_FILE}，请先 npm run setup:env`)
    process.exit(1)
  }
  const env = {}
  for (const line of fs.readFileSync(ENV_FILE, 'utf-8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/i)
    if (m) {
      let v = m[2].trim()
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1)
      }
      env[m[1]] = v
    }
  }
  if (!env.WECHAT_CLOUD_ENV_ID) {
    printErr(`WECHAT_CLOUD_ENV_ID 未配置，请先 npm run setup:env`)
    process.exit(1)
  }
  return env
}

/* ---------- 工具：检查 tcb 是否可用 ---------- */
function tcbCheck() {
  try {
    const r = spawnSync('npx', ['--no-install', '@cloudbase/cli', 'fn', '--help'], {
      encoding: 'utf-8',
      cwd: ROOT,
      timeout: 30000,
    })
    return { ok: r.status === 0, output: r.stdout + r.stderr }
  } catch (e) {
    return { ok: false, output: e.message }
  }
}

/* ---------- 工具：安装 tcb ---------- */
function installTcb() {
  console.log(`${C.yellow}⏳${C.reset} 首次部署，安装 @cloudbase/cli（仅本仓库 node_modules，不污染全局）...`)
  const r = spawnSync('npm', ['install', '-D', '@cloudbase/cli', '--no-audit', '--no-fund'], {
    encoding: 'utf-8',
    cwd: ROOT,
    env: { ...process.env, HTTP_PROXY: '', HTTPS_PROXY: '' },
  })
  if (r.status !== 0) {
    printErr(`@cloudbase/cli 安装失败：${r.stderr}`)
    return false
  }
  printOk('@cloudbase/cli 安装完成')
  return true
}

/* ---------- 工具：打包单个云函数 ---------- */
function packFn(fnName) {
  return new Promise((resolve, reject) => {
    const srcDir = path.join(CF_DIR, fnName)
    const dstZip = path.join(DIST_DIR, `${fnName}.zip`)
    if (!fs.existsSync(srcDir)) {
      printErr(`云函数目录不存在：${srcDir}`)
      return resolve(null)
    }
    fs.mkdirSync(DIST_DIR, { recursive: true })

    // 用 archiver 流式打包（Node 实现，跨平台稳）
    // 排除 node_modules + .env 让包体积小
    const output = fs.createWriteStream(dstZip)
    const archive = archiver('zip', { zlib: { level: 9 } })
    output.on('close', () => {
      const size = fs.statSync(dstZip).size
      printOk(`打包完成：${fnName}.zip (${(size / 1024).toFixed(1)}KB)`)
      resolve(dstZip)
    })
    archive.on('error', (e) => {
      printErr(`打包 ${fnName} 失败：${e.message}`)
      resolve(null)
    })
    archive.on('warning', (e) => {
      if (e.code !== 'ENOENT') printWarn(`打包警告：${e.message}`)
    })
    archive.pipe(output)
    archive.directory(srcDir, false, (entry) => {
      // 跳过 node_modules 和 .env
      if (entry.name.includes('node_modules') || entry.name === '.env') return false
      return entry
    })
    archive.finalize()
  })
}

/* ---------- 工具：tcb 部署单个云函数 ---------- */
function deployFn(env, fnName) {
  const srcDir = path.join(CF_DIR, fnName)
  // 通过 tcb 直接传目录部署
  const args = [
    '--no-install',
    '@cloudbase/cli',
    'fn',
    'deploy',
    fnName,
    '--env-id', env.WECHAT_CLOUD_ENV_ID,
    '--code', srcDir,
    '--force',
  ]
  printInfo(`  执行：npx ${args.join(' ')}`)
  const r = spawnSync('npx', args, { encoding: 'utf-8', cwd: ROOT, env: { ...process.env, HTTP_PROXY: '', HTTPS_PROXY: '' } })
  if (r.stdout) console.log(r.stdout)
  if (r.stderr) console.error(r.stderr)
  if (r.status !== 0) {
    printErr(`部署 ${fnName} 失败`)
    return false
  }
  printOk(`${fnName} 部署成功`)
  return true
}

/* ---------- 主流程 ---------- */
async function main() {
  const args = process.argv.slice(2)
  const packOnly = args.includes('--pack-only')
  const target = args.filter((a) => !a.startsWith('--'))
  const fnsToDo = target.length ? target : FN_LIST

  console.log(`\n${C.bold}🛠️  云函数部署工具${C.reset}\n`)

  const env = loadEnv()
  printOk(`环境 ID：${env.WECHAT_CLOUD_ENV_ID}`)
  console.log(`目标：${fnsToDo.join(', ')}\n`)

  /* 1. 打包 */
  console.log(`${C.bold}1. 打包${C.reset}`)
  let allOk = true
  for (const fn of fnsToDo) {
    const zip = await packFn(fn)
    if (!zip) allOk = false
  }

  if (packOnly) {
    console.log(`\n${C.gray}--pack-only 模式，跳过部署${C.reset}`)
    console.log(`\n${C.bold}📦 打包产物：${C.reset}`)
    for (const f of fs.readdirSync(DIST_DIR)) console.log(`  ${C.gray}${path.join(DIST_DIR, f)}${C.reset}`)
    console.log(`\n${C.yellow}📝 手动部署指引：${C.reset}`)
    console.log(`  1. 打开微信开发者工具 → 云开发 → 控制台`)
    console.log(`  2. 云函数 → 上传函数 → 选择上面的 zip`)
    console.log(`  3. 部署完成后在云函数列表右键"测试"`)

    if (!allOk) process.exit(1)
    return
  }

  /* 2. 检查/安装 cloudbase CLI */
  console.log(`\n${C.bold}2. 云开发 CLI${C.reset}`)
  let tcb = tcbCheck()
  if (!tcb.ok) {
    printWarn('未检测到 @cloudbase/cli，准备安装')
    if (!installTcb()) process.exit(1)
    tcb = tcbCheck()
    if (!tcb.ok) {
      printErr('安装后仍未找到 tcb')
      process.exit(1)
    }
  }
  printOk('@cloudbase/cli 可用')

  /* 3. 登录校验 */
  console.log(`\n${C.bold}3. 登录状态${C.reset}`)
  // 提示用户：tcb 需要登录才能部署。脚本不携带密钥（避免录到 log）。
  console.log(`${C.yellow}⚠${C.reset}  首次部署需要 cloudbase login（浏览器会跳走）：`)
  console.log(`  ${C.gray}cd backend && npx @cloudbase/cli login --apiKeyId <SECRET_ID> --apiKeySecret <SECRET_KEY>${C.reset}`)
  console.log(`  ${C.gray}安全密钥在 https://console.cloud.tencent.com/cam/capi 获取${C.reset}`)
  const rl = (require('readline').createInterface({ input: process.stdin, output: process.stdout }))
  await new Promise((r) => rl.question(`\n已登录？直接回车继续部署（Ctrl+C 取消）: `, r))
  rl.close()

  /* 4. 部署 */
  console.log(`\n${C.bold}4. 部署${C.reset}`)
  for (const fn of fnsToDo) {
    const ok = deployFn(env, fn)
    if (!ok) allOk = false
  }

  /* 5. 结果 */
  console.log('\n' + '='.repeat(60))
  if (allOk) {
    printOk('全部云函数部署完成 ✅')
    console.log(`\n${C.bold}📦 下一步：${C.reset}`)
    console.log(`  ${C.gray}1.${C.reset} 迁移数据库（本地 gds.db → 云开发数据库）：`)
    console.log(`     ${C.gray}npm run migrate:cloud${C.reset}`)
    console.log(`  ${C.gray}2.${C.reset} 前端切真：编辑 src/env.js，USE_MOCK = false，重跑构建`)
  } else {
    printErr('部分云函数部署失败，请检查日志')
  }
  console.log('='.repeat(60))
}

main().catch((e) => {
  printErr(`出错了：${e.message}`)
  process.exit(1)
})
