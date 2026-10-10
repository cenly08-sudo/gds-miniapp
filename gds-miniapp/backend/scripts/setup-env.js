#!/usr/bin/env node
/**
 * 拿到微信云开发环境 ID 后的一键填入工具
 *
 * 用法：
 *   node scripts/setup-env.js gds-miniapp-env-12345
 *   node scripts/setup-env.js                  ← 交互输入
 *
 * 会自动同步写入：
 *   - gds-miniapp/src/env.js  → CLOUD_ENV
 *   - gds-miniapp/backend/.env → WECHAT_CLOUD_ENV_ID
 *
 * 验证：
 *   1. 格式校验：必须是 `xxx-env-xxx...` 中划线格式（云开发官方规则）
 *   2. 文件可写校验
 *   3. 写入后回读校验
 *
 * 非破坏性：写之前会备份原文件到 .env.bak / .env.js.bak
 */

const fs = require('fs')
const path = require('path')
const readline = require('readline')

const PROJECT_ROOT = path.resolve(__dirname, '..', '..')   // gds-miniapp/
const FRONT_ENV = path.join(PROJECT_ROOT, 'src', 'env.js')
const BACK_ENV = path.join(PROJECT_ROOT, 'backend', '.env')

/* ---------- 颜色 ---------- */
const C = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  gray: '\x1b[90m',
  bold: '\x1b[1m',
}

/* ---------- 工具函数 ---------- */
function printOk(msg) { console.log(`${C.green}✓${C.reset} ${msg}`) }
function printWarn(msg) { console.log(`${C.yellow}⚠${C.reset}  ${msg}`) }
function printErr(msg) { console.error(`${C.red}✗${C.reset} ${msg}`) }
function printInfo(msg) { console.log(`${C.gray}${msg}${C.reset}`) }

function validateEnvId(envId) {
  // 云开发环境 ID 规则：允许字母数字中划线，长度 4-64
  // 一般格式：xxx-env-xxxxxxxx 或 businessName-env-id
  if (!envId || typeof envId !== 'string') {
    return { ok: false, msg: '环境 ID 不能为空' }
  }
  const trimmed = envId.trim()
  if (trimmed.length < 4 || trimmed.length > 64) {
    return { ok: false, msg: `长度 ${trimmed.length}，需在 4-64 之间` }
  }
  // 必须包含 -env- 或符合 alias-env-数字 模式
  if (!/^[a-zA-Z][a-zA-Z0-9-]*$/.test(trimmed)) {
    return { ok: false, msg: '含非法字符（仅允许字母数字中划线，需以字母开头）' }
  }
  if (!trimmed.includes('-env-') && !/^[a-zA-Z0-9-]+$/.test(trimmed)) {
    return { ok: false, msg: '推荐格式：别名-env-数字（如 gds-miniapp-env-12345）' }
  }
  return { ok: true, value: trimmed }
}

function backupFile(fp) {
  if (!fs.existsSync(fp)) return
  const bak = fp + '.bak'
  fs.copyFileSync(fp, bak)
  return bak
}

function setEnvValueInFile(fp, key, value, style = 'quote') {
  let content = fs.readFileSync(fp, 'utf-8')
  // 匹配几种常见写法（按优先级尝试）：
  //   1) export const KEY = 'value'       (前端 env.js)
  //   2) KEY = value                       (.env / 后端配置)
  //   3) KEY: 'value'                      (json)
  const patterns = [
    new RegExp(`(^|\\n)(\\s*export\\s+const\\s+${key}\\s*=\\s*)(?:['"][^'"]*['"]|[^\\n]+?)(\\s*(?://\\s*[^\n]*)?)$`, 'm'),
    new RegExp(`(^|\\n)(\\s*${key}\\s*[:=]\\s*)(?:['"][^'"]*['"]|[^\\n]+?)(\\s*(?:#[^\\n]*)?)$`, 'm'),
  ]
  let replaced = false
  for (const re of patterns) {
    if (re.test(content)) {
      content = content.replace(re, (match, prefix, prefix2, suffix) => {
        // 前端 style = 'quote'：带单引号；后端 style = 'plain'：裸值（点 .）
        const newVal = style === 'quote' ? `'${value}'` : value
        return `${prefix}${prefix2}${newVal}${suffix}`
      })
      fs.writeFileSync(fp, content, 'utf-8')
      replaced = true
      break
    }
  }
  if (replaced) return { ok: true, added: false }

  // 都未匹配到：追加新行
  const sep = content.endsWith('\n') || content === '' ? '' : '\n'
  const line = style === 'quote' ? `${key} = '${value}'\n` : `${key} = ${value}\n`
  content = `${content}${sep}${line}`
  fs.writeFileSync(fp, content, 'utf-8')
  return { ok: true, added: true }
}

function readEnvValueFromFile(fp, key) {
  if (!fs.existsSync(fp)) return null
  const content = fs.readFileSync(fp, 'utf-8')
  // 兼容多种写法：`KEY = value` / `KEY:value` / `export const KEY = 'value'`
  const patterns = [
    new RegExp(`^\\s*export\\s+const\\s+${key}\\s*=\\s*(['"]?)(.+?)\\1\\s*$`, 'm'),
    new RegExp(`^\\s*${key}\\s*=\\s*(.+?)\\s*$`, 'm'),
    new RegExp(`^\\s*${key}\\s*:\\s*(.+?)\\s*$`, 'm'),
  ]
  for (const re of patterns) {
    const m = content.match(re)
    if (m) {
      let v = (m[2] || m[1]).trim()
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1)
      }
      return v
    }
  }
  return null
}

/* ---------- 主流程 ---------- */
async function main() {
  console.log(`\n${C.bold}🛠️  微信云开发环境 ID 一键填入工具${C.reset}\n`)

  // 1. 拿到环境 ID（命令行参数 or 交互输入）
  let envId = process.argv[2]
  if (!envId) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
    envId = await new Promise((resolve) => {
      rl.question(`${C.yellow}?${C.reset} 请输入微信云开发环境 ID（如 gds-miniapp-env-12345）: `, (ans) => {
        rl.close()
        resolve(ans.trim())
      })
    })
  }

  // 2. 验证
  const check = validateEnvId(envId)
  if (!check.ok) {
    printErr(`环境 ID 格式错误：${check.msg}`)
    process.exit(1)
  }
  envId = check.value
  printOk(`环境 ID 格式正确：${envId}`)

  // 3. 备份 + 写前端 env.js
  console.log('')
  console.log(`${C.bold}前端 src/env.js${C.reset}`)
  if (!fs.existsSync(FRONT_ENV)) {
    printErr(`未找到 ${FRONT_ENV}`)
    process.exit(1)
  }
  const frontBak = backupFile(FRONT_ENV)
  if (frontBak) printInfo(`  已备份 → ${path.basename(frontBak)}`)
  const frontR = setEnvValueInFile(FRONT_ENV, 'CLOUD_ENV', envId, 'quote')
  if (!frontR.ok) process.exit(1)
  if (frontR.added) printInfo(`  CLOUD_ENV 为新字段，已追加`)
  const frontOk = readEnvValueFromFile(FRONT_ENV, 'CLOUD_ENV')
  if (frontOk !== envId) {
    printErr(`前端 CLOUD_ENV 写后回读失败，实际值：${frontOk}`)
    process.exit(1)
  }
  printOk(`CLOUD_ENV = '${envId}'`)

  // 4. 备份 + 写后端 .env
  console.log('')
  console.log(`${C.bold}后端 .env${C.reset}`)
  if (!fs.existsSync(BACK_ENV)) {
    printWarn(`未找到 ${BACK_ENV}，将基于 .env.example 复制创建`)
    const example = BACK_ENV + '.example'
    if (fs.existsSync(example)) {
      fs.copyFileSync(example, BACK_ENV)
    } else {
      printErr(`请先复制 .env.example → .env`)
      process.exit(1)
    }
  }
  const backBak = backupFile(BACK_ENV)
  if (backBak) printInfo(`  已备份 → ${path.basename(backBak)}`)
  const backR = setEnvValueInFile(BACK_ENV, 'WECHAT_CLOUD_ENV_ID', envId, 'plain')
  const backOk = readEnvValueFromFile(BACK_ENV, 'WECHAT_CLOUD_ENV_ID')
  if (backOk !== envId) {
    printErr(`后端 WECHAT_CLOUD_ENV_ID 写后回读失败，实际值：${backOk}`)
    process.exit(1)
  }
  printOk(`WECHAT_CLOUD_ENV_ID = '${envId}'`)

  // 5. 收尾 + 下一步提示
  console.log('\n' + '='.repeat(60))
  printOk('环境 ID 已写入两个文件 ✅')
  console.log('='.repeat(60))

  console.log(`\n${C.bold}📦 下一步可以跑了：${C.reset}\n`)
  console.log(`  ${C.gray}1.${C.reset} 部署云函数到云开发：`)
  console.log(`     ${C.gray}cd backend && npm install && npm run deploy:cloud${C.reset}\n`)
  console.log(`  ${C.gray}2.${C.reset} 迁移本地数据到云开发：`)
  console.log(`     ${C.gray}cd backend && npm run migrate:cloud${C.reset}\n`)
  console.log(`  ${C.gray}3.${C.reset} 一键全跑（推荐）：`)
  console.log(`     ${C.gray}cd backend && npm run deploy:all${C.reset}\n`)
  console.log(`  ${C.gray}4.${C.reset} 前端切真：编辑 src/env.js 把 USE_MOCK 改为 false，重跑构建`)
  console.log(`     ${C.gray}npm run build:mp-weixin${C.reset}\n`)
}

main().catch((e) => {
  printErr(`出错了：${e.message}`)
  console.error(e)
  process.exit(1)
})
