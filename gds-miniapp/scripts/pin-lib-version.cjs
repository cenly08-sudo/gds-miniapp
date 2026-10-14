/**
 * 构建后修正微信开发者工具的调试基础库版本
 *
 * 背景：
 *   uni-app 产出的 project.config.json 里 `libVersion` 为空字符串，
 *   微信开发者工具会自行挑「最新推荐版」并联网下载（单个基础库约 40MB）。
 *   在网络慢/被代理干扰时，下载会超时 → 模拟器启动失败「Timeout」。
 *
 * 做法：
 *   把 `libVersion` 钉到一个本地已缓存的版本，开发时无需下载。
 *   默认 3.17.3；可用环境变量 PIN_LIB_VERSION 覆盖。
 *
 * 用法：
 *   node scripts/pin-lib-version.cjs            # 用默认版本
 *   PIN_LIB_VERSION=3.17.4 node scripts/pin-lib-version.cjs
 */

const fs = require('fs')
const path = require('path')

const TARGET = path.resolve(__dirname, '../dist/build/mp-weixin/project.config.json')
const PIN = process.env.PIN_LIB_VERSION || '3.17.3'

if (!fs.existsSync(TARGET)) {
  console.error(`[pin-lib] 找不到产物配置：${TARGET}`)
  console.error('[pin-lib] 请先执行 npm run build:mp-weixin')
  process.exit(1)
}

let raw
try {
  raw = fs.readFileSync(TARGET, 'utf8')
} catch (e) {
  console.error('[pin-lib] 读取失败：', e.message)
  process.exit(1)
}

let cfg
try {
  cfg = JSON.parse(raw)
} catch (e) {
  console.error('[pin-lib] JSON 解析失败：', e.message)
  process.exit(1)
}

const prev = cfg.libVersion
cfg.libVersion = PIN

fs.writeFileSync(TARGET, JSON.stringify(cfg, null, 2) + '\n', 'utf8')

console.log(`[pin-lib] libVersion: "${prev}" -> "${PIN}"`)
console.log(`[pin-lib] 已写入 ${TARGET}`)
console.log('[pin-lib] 提示：该版本需已在微信开发者工具 WeappVendor 目录中缓存，否则仍会联网下载。')
