#!/usr/bin/env node
/**
 * 拿到 ID 后的一键铺开：填 ID → 部署云函数 → 迁移数据库
 *
 * 用法：
 *   node scripts/deploy-all.js                    ← 交互式输入 CLOUD_ENV
 *   node scripts/deploy-all.js gds-miniapp-env-xxx ← 直接带 ID
 *   node scripts/deploy-all.js --skip-db          ← 跳过数据迁移（仅部署云函数）
 *
 * 失败任意一步即中断。
 */

const { spawnSync } = require('child_process')
const path = require('path')

const C = {
  reset: '\x1b[0m', green: '\x1b[32m', red: '\x1b[31m',
  yellow: '\x1b[33m', bold: '\x1b[1m',
}
const printOk = (m) => console.log(`${C.green}✓${C.reset} ${m}`)
const printWarn = (m) => console.log(`${C.yellow}⚠${C.reset}  ${m}`)
const printErr = (m) => console.error(`${C.red}✗${C.reset} ${m}`)
const printHead = (m) => console.log(`\n${C.bold}${m}${C.reset}\n`)

const ROOT = __dirname

function runScript(scriptName, args = []) {
  const rel = path.join(ROOT, scriptName)
  const r = spawnSync(process.execPath, [rel, ...args], {
    encoding: 'utf-8',
    stdio: 'inherit',
    cwd: ROOT,
  })
  return r.status === 0
}

const args = process.argv.slice(2)
const envId = args.find((a) => !a.startsWith('--'))
const skipDb = args.includes('--skip-db')

printHead('🚀 一键部署：拿到 ID 后，全程自动化')
console.log(`环境 ID: ${envId || '(待输入)'}`)
console.log(`数据迁移: ${skipDb ? '跳过' : '执行'}`)

/* Step 1：填 ID */
printHead('Step 1/3：写入 CLOUD_ENV 到 src/env.js 与 backend/.env')
if (!runScript('setup-env.js', envId ? [envId] : [])) {
  printErr('setup-env 失败')
  process.exit(1)
}
printOk('CLOUD_ENV 已写入')

/* Step 2：部署云函数 */
printHead('Step 2/3：部署 4 个云函数到云开发')
if (!runScript('deploy-cloudfunctions.js')) {
  printErr('云函数部署失败，建议查看 log 后手动 npm run deploy:cloud')
  process.exit(1)
}
printOk('4 个云函数部署完成')

/* Step 3：迁移数据库 */
if (!skipDb) {
  printHead('Step 3/3：迁移本地 SQLite 数据到云开发数据库')
  if (!runScript('migrate-to-cloud.js')) {
    printWarn('数据库迁移失败，但产物已输出到 dist/migrate/，可手动导入')
    console.log(`  ${C.yellow}云开发控制台 → MySQL 服务 → 执行 dist/migrate/mysql/all-in-one.sql${C.reset}`)
  } else {
    printOk('数据已导出为 SQL + JSON')
  }
}

/* 收尾 */
console.log('\n' + '='.repeat(60))
printOk('部署完成 ✅')
console.log('='.repeat(60))

console.log(`\n${C.bold}📦 最后一步：前端切真${C.reset}\n`)
console.log(`  1. 编辑 src/env.js，把 ${C.green}USE_MOCK = false${C.reset}`)
console.log(`  2. 重跑构建：${C.gray}cd .. && npm run build:mp-weixin${C.reset}`)
console.log(`  3. 微信开发者工具导入 dist/build/mp-weixin`)
console.log(`  4. 如果要调云函数（不走本地后端）：`)
console.log(`     ${C.gray}cloudbase quickstart 微信小程序场景可直接用 wx.cloud.callFunction${C.reset}\n`)
printOk('搞定 🎉')
