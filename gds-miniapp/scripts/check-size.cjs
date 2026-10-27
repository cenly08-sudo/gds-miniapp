/**
 * 包体积体检
 *
 * 小程序的两条线别搞混：
 *   - 硬上限：主包 2MB、整包 20MB。超了直接提审不过。
 *   - 建议线：主包 1.5MB。微信开发者工具「代码质量」里会标红「未通过」，
 *     但这是优化建议，不阻断提审。不过离建议线越近，以后加功能的余地越小。
 *
 * 用法：node scripts/check-size.cjs [--strict]
 *   --strict  超过建议线即返回非零退出码（用于 CI / 提交前自检）
 */
const fs = require('fs')
const path = require('path')

const DIST = path.join(__dirname, '..', 'dist', 'build', 'mp-weixin')
const HARD_LIMIT = 2048 // KB
const SOFT_LIMIT = 1536 // KB，即 1.5MB

if (!fs.existsSync(path.join(DIST, 'app.json'))) {
  console.error('✗ 找不到构建产物，先跑 npm run build:mp-weixin')
  process.exit(2)
}

const app = JSON.parse(fs.readFileSync(path.join(DIST, 'app.json'), 'utf8'))

function sizeOf(target) {
  const abs = path.join(DIST, target)
  if (!fs.existsSync(abs)) return 0
  const st = fs.statSync(abs)
  if (st.isFile()) return st.size
  let total = 0
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    total += sizeOf(path.join(target, e.name))
  }
  return total
}

const subs = app.subPackages || app.subpackages || []
let subTotal = 0
const subRows = subs.map((sp) => {
  const b = sizeOf(sp.root)
  subTotal += b
  return { root: sp.root, pages: sp.pages.length, kb: b / 1024 }
})

// 整包 = 所有文件；主包 = 整包 - 各分包目录
const totalKb = sizeOf('.') / 1024
const mainKb = totalKb - subTotal / 1024

const fmt = (n) => n.toFixed(1).padStart(9)

console.log('\n================ 包体积体检 ================\n')
console.log(`主包 ${fmt(mainKb)} KB  (${(mainKb / 1024).toFixed(2)} MB)   ${app.pages.length} 页`)
subRows.forEach((r) => {
  console.log(`分包 ${fmt(r.kb)} KB  ${r.root}  ${r.pages} 页`)
})
console.log(`整包 ${fmt(totalKb)} KB  (${(totalKb / 1024).toFixed(2)} MB)   上限 20MB`)

console.log('\n---------------- 判定 ----------------')
const hardOk = mainKb <= HARD_LIMIT
const softOk = mainKb <= SOFT_LIMIT

console.log(`硬上限 2.0MB(2048KB)：${hardOk ? '✓ 通过，余量 ' + (HARD_LIMIT - mainKb).toFixed(1) + ' KB' : '✗ 超限 ' + (mainKb - HARD_LIMIT).toFixed(1) + ' KB，无法提审'}`)
console.log(`建议线 1.5MB(1536KB)：${softOk ? '✓ 通过，余量 ' + (SOFT_LIMIT - mainKb).toFixed(1) + ' KB' : '✗ 超 ' + (mainKb - SOFT_LIMIT).toFixed(1) + ' KB（仅代码质量提示，不阻断提审）'}`)

if (!hardOk) {
  console.log('\n⚠️ 主包超硬上限，必须处理：把非首屏页面迁入分包，或改用 CDN 承载图片。')
} else if (!softOk) {
  console.log('\n💡 建议处理：把低频页面迁入分包（如后台管理），或把占位图换成 CDN 地址。')
}
console.log('')

const strict = process.argv.includes('--strict')
process.exit(hardOk && (!strict || softOk) ? 0 : 1)
