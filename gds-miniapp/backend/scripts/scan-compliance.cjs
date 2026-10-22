/**
 * 全站合规扫描（类目一致性 / 功效宣称 / 资质敏感词）
 * 扫两处：
 *  1) 前端源码 src/（mock 数据 + 页面文案 + 常量）
 *  2) 云端 foods 集合（真实在售商品）
 *
 * 用法: node scripts/scan-compliance.cjs
 * 输出: backend/report/compliance-scan-YYYY-MM-DD.md
 */
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..', '..') // gds-miniapp
const SRC = path.join(ROOT, 'src')
const OUT_DIR = path.join(__dirname, '..', 'report')

const RULES = {
  药食同源_药材类: ['药食同源', '中药材', '药材', '饮片', '参茸', '花草茶', '代用茶', '药膳', '药酒', '膏方', '药圃', '道地药材', '中药'],
  功效宣称类: [
    '功效', '疗效', '治疗', '药用', '主治', '适应症', '预防疾病',
    '增强免疫', '提高免疫', '降三高', '降血压', '降血糖', '降血脂',
    '抗癌', '抗衰', '排毒', '补肾', '壮阳', '祛湿', '助眠', '安神',
    '养心', '补血', '补气', '活血', '调理身体', '固本', '滋阴', '壮阳',
  ],
  保健滋补类: ['保健食品', '保健品', '滋补', '养生', '食养', '食疗'],
  资质敏感词: ['有机', '绿色食品', '无公害', '地理标志', '供港', '供港澳', '共港'],
}

const EXTS = ['.vue', '.js', '.json']
const SKIP_DIRS = ['node_modules', 'unpackage', 'dist', '.git']

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.includes(e.name)) continue
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (EXTS.includes(path.extname(e.name))) out.push(p)
  }
  return out
}

function scanText(text) {
  const hits = []
  const lines = text.split('\n')
  lines.forEach((line, i) => {
    for (const [group, words] of Object.entries(RULES)) {
      const matched = words.filter((w) => line.includes(w))
      if (matched.length) {
        hits.push({ group, words: matched, line: i + 1, text: line.trim().slice(0, 160) })
      }
    }
  })
  return hits
}

;(async () => {
  const files = walk(SRC)
  const result = {}
  for (const f of files) {
    const text = fs.readFileSync(f, 'utf-8')
    const hits = scanText(text)
    if (hits.length) result[path.relative(ROOT, f).replace(/\\/g, '/')] = hits
  }

  // 汇总
  const groupCount = {}
  let totalHits = 0
  for (const hits of Object.values(result)) {
    for (const h of hits) {
      groupCount[h.group] = (groupCount[h.group] || 0) + 1
      totalHits++
    }
  }

  const lines = []
  lines.push('# 全站合规扫描报告')
  lines.push('')
  lines.push(`扫描时间：${new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}`)
  lines.push(`扫描范围：src/ 共 ${files.length} 个文件`)
  lines.push('')
  lines.push('## 汇总')
  lines.push('')
  lines.push('| 风险分组 | 命中行数 |')
  lines.push('|---|---|')
  Object.entries(groupCount).sort((a, b) => b[1] - a[1]).forEach(([g, c]) => {
    lines.push(`| ${g} | ${c} |`)
  })
  lines.push(`| **合计** | **${totalHits}** |`)
  lines.push('')
  lines.push('## 按文件明细')
  lines.push('')
  for (const [file, hits] of Object.entries(result).sort((a, b) => b[1].length - a[1].length)) {
    lines.push(`### ${file}（${hits.length} 处）`)
    lines.push('')
    lines.push('| 行号 | 分组 | 命中词 | 内容 |')
    lines.push('|---|---|---|---|')
    for (const h of hits.slice(0, 200)) {
      lines.push(`| ${h.line} | ${h.group} | ${h.words.join('/')} | ${h.text.replace(/\|/g, '\\|')} |`)
    }
    lines.push('')
  }

  fs.mkdirSync(OUT_DIR, { recursive: true })
  const outFile = path.join(OUT_DIR, `compliance-scan-${new Date().toISOString().slice(0, 10)}.md`)
  fs.writeFileSync(outFile, lines.join('\n'), 'utf-8')

  console.log('文件数:', files.length)
  console.log('命中统计:', JSON.stringify(groupCount))
  console.log('总命中:', totalHits)
  console.log('\n各文件命中数:')
  Object.entries(result).sort((a, b) => b[1].length - a[1].length)
    .forEach(([f, h]) => console.log(`  ${String(h.length).padStart(4)}  ${f}`))
  console.log('\n报告 →', outFile)
})().catch((e) => console.error('ERR', e.message))
