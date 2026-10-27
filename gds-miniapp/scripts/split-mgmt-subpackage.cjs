/**
 * 把 pages/mgmt/* 全部页面从主包 pages 数组抽进分包
 *
 * 背景：小程序主包硬上限 2MB，微信「代码质量」另有 1.5MB 的建议线。
 *      后台管理 20 个页面约 372KB，是主包最大的一块，而普通用户几乎不访问，
 *      放进分包后只在店长/管理员点「管理后台」时才下载。
 *
 * 做法：按大括号匹配切出 pages 数组里的每个对象，分区后重建，不依赖 JSON.parse
 *      （pages.json 里有 #ifdef 条件编译注释，不是合法 JSON）。
 *
 * 幂等：重复执行不会叠加分包。
 */
const fs = require('fs')
const path = require('path')

const FILE = path.join(__dirname, '..', 'src', 'pages.json')
const ROOT = 'pages/mgmt'

const src = fs.readFileSync(FILE, 'utf8')

// 1. 定位 "pages": [ ... ] 的区间
const startKey = src.indexOf('"pages"')
if (startKey < 0) throw new Error('找不到 "pages" 键')
const arrStart = src.indexOf('[', startKey)
if (arrStart < 0) throw new Error('找不到 pages 数组起点')

// 大括号/方括号配平，跳过字符串内容
let depth = 0
let inStr = false
let esc = false
let arrEnd = -1
for (let i = arrStart; i < src.length; i++) {
  const ch = src[i]
  if (inStr) {
    if (esc) esc = false
    else if (ch === '\\') esc = true
    else if (ch === '"') inStr = false
    continue
  }
  if (ch === '"') { inStr = true; continue }
  if (ch === '[' || ch === '{') depth++
  else if (ch === ']' || ch === '}') {
    depth--
    if (depth === 0) { arrEnd = i; break }
  }
}
if (arrEnd < 0) throw new Error('pages 数组未闭合')

const inner = src.slice(arrStart + 1, arrEnd)

// 2. 切出每个顶层对象
const items = []
let d = 0
let inS = false
let es = false
let cur = ''
for (let i = 0; i < inner.length; i++) {
  const ch = inner[i]
  if (inS) {
    cur += ch
    if (es) es = false
    else if (ch === '\\') es = true
    else if (ch === '"') inS = false
    continue
  }
  if (ch === '"') { inS = true; cur += ch; continue }
  if (ch === '{') {
    if (d === 0) cur = ''
    d++
  }
  if (d > 0) cur += ch
  if (ch === '}') {
    d--
    if (d === 0) { items.push(cur.trim()); cur = '' }
  }
}

const pagePathOf = (obj) => {
  const m = obj.match(/"path"\s*:\s*"([^"]+)"/)
  return m ? m[1] : ''
}

const mgmtItems = items.filter((o) => pagePathOf(o).startsWith(ROOT + '/'))
const mainItems = items.filter((o) => !pagePathOf(o).startsWith(ROOT + '/'))

if (!mgmtItems.length) {
  console.log('没有可迁移的 pages/mgmt 页面，可能已经迁移过了')
  process.exit(0)
}

// 3. 重建 pages 数组
const indent = '    '
const mainBody = mainItems.map((o) => indent + o).join(',\n')
const newPagesArr = '[\n' + mainBody + '\n  ]'

// 4. 组装 subPackages
//    直接把原对象的 path 值改成相对分包的短路径，其余原样保留 ——
//    不要尝试重新拼 style（它的结尾大括号就是外层对象的闭括号，拼一次就多一个）
const subPage = mgmtItems
  .map((o) => {
    const rewritten = o.replace(
      /("path"\s*:\s*")pages\/mgmt\/([^"]+)(")/,
      '$1$2$3'
    )
    return '      ' + rewritten
  })
  .join(',\n')

const subBlock = `,
  "subPackages": [
    {
      "root": "${ROOT}",
      "name": "mgmt",
      "pages": [
${subPage}
      ]
    }
  ],
  "preloadRule": {
    "pages/mine/mine": {
      "network": "all",
      "packages": ["mgmt"]
    }
  }`

// 5. 写回：替换 pages 数组，并在其后插入 subPackages
const before = src.slice(0, arrStart)
const after = src.slice(arrEnd + 1)
const out = before + newPagesArr + subBlock + after

fs.writeFileSync(FILE, out, 'utf8')

console.log(`✓ 迁移 ${mgmtItems.length} 个后台页面到分包 ${ROOT}`)
console.log(`  主包剩余页面：${mainItems.length} 个`)
