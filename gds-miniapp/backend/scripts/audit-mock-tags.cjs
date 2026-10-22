/**
 * 离线审计：列出 mock 数据里会被 compliance.isCompliant 拦掉的条目
 * 词表从 src/utils/compliance.js 直接解析，保证单一真源
 *
 * 用法: node scripts/audit-mock-tags.cjs
 */
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..', '..')
const COMPLIANCE = path.join(ROOT, 'src', 'utils', 'compliance.js')

// 从源码里抠出三个数组
function extractArray(src, name) {
  const re = new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\n\\]`)
  const m = src.match(re)
  if (!m) return []
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1])
}

const csrc = fs.readFileSync(COMPLIANCE, 'utf-8')
const WORDS = [
  ...extractArray(csrc, 'BLOCK_CATEGORY'),
  ...extractArray(csrc, 'BLOCK_EFFICACY'),
  ...extractArray(csrc, 'BLOCK_HEALTH'),
]
const ALLOW = extractArray(csrc, 'ALLOW_CONTEXT')

function hits(text) {
  let s = String(text || '')
  for (const ok of ALLOW) s = s.split(ok).join('')
  return WORDS.filter((w) => s.includes(w))
}

const FILES = ['src/mock/posts.js', 'src/mock/post-rich.js', 'src/mock/foods.js', 'src/mock/yards.js']

let grand = 0
for (const rel of FILES) {
  const abs = path.join(ROOT, rel)
  const src = fs.readFileSync(abs, 'utf-8')
  // 以 `id: 'xxx'` 作为条目锚点切片
  const anchors = [...src.matchAll(/\n\s{2,6}id: '([^']+)'/g)]
  const items = []
  anchors.forEach((m, i) => {
    const start = m.index
    const end = i + 1 < anchors.length ? anchors[i + 1].index : src.length
    const chunk = src.slice(start, end)
    const h = hits(chunk)
    if (!h.length) return
    const nameM = chunk.match(/(?:name|title):\s*'([^']{2,40})'/)
    items.push({ id: m[1], label: nameM ? nameM[1] : '(无标题)', words: [...new Set(h)] })
  })

  console.log(`\n=== ${rel} ===  命中条目 ${items.length}`)
  items.forEach((it) => console.log(`  ${it.id.padEnd(10)} ${it.label.padEnd(22)} ${it.words.join('/')}`))
  grand += items.length
}

console.log(`\n合计需处理条目: ${grand}`)
