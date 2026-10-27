/**
 * 主包冗余 JS 检查
 *
 * 微信「代码质量」会报一条：**主包内不应存在主包未使用的 JS 文件**。
 * 典型成因是「某个模块只被分包页面用到，却还留在主包」——
 * 分包页面本来可以只在自己的包里下载它。
 *
 * 做法：从 app.json 出发建依赖图
 *   - 主包根：app.js / app.json / 所有 pages[*]
 *   - 分包根：所有 subPackages[*].pages[*]
 * 边：JS 里的 require('./x')、各 .json 里的 usingComponents
 * 然后找「在主包里、但主包依赖图到不了」的 JS —— 就是那批可以在主包里删掉的。
 *
 * 用法：node scripts/check-unused.cjs [--verbose]
 */
const fs = require('fs')
const path = require('path')

const DIST = path.join(__dirname, '..', 'dist', 'build', 'mp-weixin')
const verbose = process.argv.includes('--verbose')

if (!fs.existsSync(path.join(DIST, 'app.json'))) {
  console.error('✗ 找不到构建产物，先跑 npm run build:mp-weixin')
  process.exit(2)
}

const app = JSON.parse(fs.readFileSync(path.join(DIST, 'app.json'), 'utf8'))
const roots = (app.subPackages || app.subpackages || []).map((s) => String(s.root).replace(/\/+$/, ''))
const norm = (p) => p.replace(/\\/g, '/')
const isInSub = (rel) => roots.some((r) => norm(rel).startsWith(r + '/'))

function resolveRel(fromRel, req) {
  if (!req.startsWith('.')) return null
  const base = path.posix.join(path.posix.dirname(norm(fromRel)), req)
  for (const cand of [base, base + '.js', base + '.json']) {
    if (fs.existsSync(path.join(DIST, cand))) return cand
  }
  return null
}

/** 从一组入口文件出发，收集所有可达文件（相对 DIST 的 posix 路径） */
function collect(entryList) {
  const seen = new Set()
  const stack = [...entryList]
  while (stack.length) {
    const rel = stack.pop()
    if (!rel || seen.has(rel)) continue
    const abs = path.join(DIST, rel)
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) continue
    seen.add(rel)

    if (rel.endsWith('.js')) {
      const src = fs.readFileSync(abs, 'utf8')
      for (const m of src.matchAll(/require\(["']([^"']+)["']\)/g)) {
        const r = resolveRel(rel, m[1])
        if (r) stack.push(r)
      }
    } else if (rel.endsWith('.json')) {
      let j
      try {
        j = JSON.parse(fs.readFileSync(abs, 'utf8'))
      } catch {
        continue
      }
      for (const target of Object.values(j.usingComponents || {})) {
        if (typeof target !== 'string' || target.startsWith('plugin://')) continue
        const base = path.posix.join(path.posix.dirname(rel), target)
        for (const cand of [base + '.js', base + '.json']) {
          if (fs.existsSync(path.join(DIST, cand))) stack.push(cand)
        }
      }
    }
  }
  return seen
}

const withExt = (p) => [p + '.js', p + '.json']

const mainEntries = ['app.js', 'app.json', ...app.pages.flatMap(withExt)]
const subPages = []
for (const sp of app.subPackages || app.subpackages || []) {
  for (const p of sp.pages) subPages.push(path.posix.join(norm(sp.root), typeof p === 'string' ? p : p.path))
}
const subEntries = subPages.flatMap(withExt)

const mainReach = collect(mainEntries)
const subReach = collect(subEntries)

// 主包内全部 JS
const mainJs = []
;(function walk(rel) {
  const abs = path.join(DIST, rel)
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const childRel = rel ? rel + '/' + e.name : e.name
    if (e.isDirectory()) walk(childRel)
    else if (e.name.endsWith('.js') && !isInSub(childRel)) mainJs.push(childRel)
  }
})('')

const orphan = mainJs.filter((f) => !mainReach.has(f))
const onlySub = orphan.filter((f) => subReach.has(f))
const nobody = orphan.filter((f) => !subReach.has(f))

const kb = (rel) => (fs.statSync(path.join(DIST, rel)).size / 1024).toFixed(1)

console.log(`\n---- 主包 JS ${mainJs.length} 个，主包依赖图可达 ${mainReach.size} 个 ----\n`)

if (!orphan.length) {
  console.log('✓ 主包内没有冗余 JS，全部被主包代码引用\n')
  process.exit(0)
}

let total = 0
if (onlySub.length) {
  console.log(`【A】只被分包使用，应移入分包（${onlySub.length} 个）`)
  onlySub.forEach((f) => {
    total += fs.statSync(path.join(DIST, f)).size
    console.log(`  ${f.padEnd(52)}${kb(f).padStart(7)} KB`)
  })
  console.log('')
}
if (nobody.length) {
  console.log(`【B】主包、分包都没用到，可直接删除（${nobody.length} 个）`)
  nobody.forEach((f) => {
    total += fs.statSync(path.join(DIST, f)).size
    console.log(`  ${f.padEnd(52)}${kb(f).padStart(7)} KB`)
  })
  console.log('')
}

console.log(`合计可回收 ${(total / 1024).toFixed(1)} KB`)
if (!verbose && total < 1024) {
  console.log('（量不大，微信只提示不阻断；要不要处理看你）')
}
console.log('')
