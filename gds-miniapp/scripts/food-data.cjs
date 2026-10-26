/**
 * 食材数据导入管道（107 种初级农产品）
 *
 * 目标：真实素材（商品图 + 官方数据）到位后，一条命令灌入，不手写 JS。
 *
 * 用法：
 *   node scripts/food-data.cjs template            # 导出 CSV 模板（含现有 96 条示范 + 空行）
 *   node scripts/food-data.cjs check  数据.csv      # 校验 + 合规预检（dry-run，默认）
 *   node scripts/food-data.cjs check  数据.csv --img-root D:\食材图   # 同时校验图片文件存在
 *   node scripts/food-data.cjs gen    数据.csv      # 生成 src/mock/foods.generated.js
 *
 * ⚠️ 金额单位一律「分」；tags 用 | 分隔；图片列填相对路径（相对 --img-root）。
 */
const fs = require('fs')
const path = require('path')
const { buildSync } = require('esbuild')

const ROOT = path.join(__dirname, '..')
const OUT_CSV = path.join(ROOT, 'docs', '食材数据导入模板.csv')
const OUT_JS = path.join(ROOT, 'src', 'mock', 'foods.generated.js')

/** 分类白名单（与 src/constants/index.js 保持一致） */
const CATEGORIES = ['gonggang', 'yaoshi', 'fresh', 'grain']

/** CSV 列定义：key -> 中文表头 */
const COLUMNS = [
  ['id', '商品ID'],
  ['name', '商品名称'],
  ['category', '分类key'],
  ['price', '售价(分)'],
  ['originPrice', '原价(分)'],
  ['unit', '单位'],
  ['stock', '库存'],
  ['origin', '产地'],
  ['spec', '规格'],
  ['tags', '标签(|分隔)'],
  ['isGroup', '是否拼团'],
  ['groupPrice', '拼团价(分)'],
  ['groupMin', '成团人数'],
  ['shareRebateRate', '让利比例'],
  ['certOrg', '检测机构'],
  ['certReportNo', '报告编号'],
  ['certItems', '检测项'],
  ['reportDate', '报告日期'],
  ['sku1Name', '规格1名称'],
  ['sku1Price', '规格1价(分)'],
  ['sku1Stock', '规格1库存'],
  ['sku2Name', '规格2名称'],
  ['sku2Price', '规格2价(分)'],
  ['sku2Stock', '规格2库存'],
  ['image1', '主图'],
  ['image2', '图2'],
  ['image3', '图3'],
  ['desc', '商品描述'],
]

// ---------- CSV 工具 ----------
function csvEscape(v) {
  const s = v == null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.split('"').join('""')}"` : s
}
function csvParse(text) {
  const rows = []
  let row = []
  let cur = ''
  let inQ = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') { cur += '"'; i++ } else inQ = false
      } else cur += c
    } else if (c === '"') inQ = true
    else if (c === ',') { row.push(cur); cur = '' }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = '' }
    else if (c === '\r') { /* skip */ }
    else cur += c
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row) }
  return rows.filter((r) => r.some((x) => String(x).trim() !== ''))
}

// ---------- 复用前端合规词表（单一真源） ----------
function loadCompliance() {
  const out = buildSync({
    entryPoints: [path.join(ROOT, 'src', 'utils', 'compliance.js')],
    bundle: true, format: 'cjs', platform: 'node', write: false,
  })
  const tmp = path.join(ROOT, 'tmp', '_compliance.bundle.cjs')
  fs.writeFileSync(tmp, out.outputFiles[0].text)
  return require(tmp)
}

function loadCurrentFoods() {
  const out = buildSync({
    entryPoints: [path.join(ROOT, 'src', 'mock', 'foods.js')],
    bundle: true, format: 'cjs', platform: 'node', write: false,
  })
  const tmp = path.join(ROOT, 'tmp', '_foods.current.cjs')
  fs.writeFileSync(tmp, out.outputFiles[0].text)
  const m = require(tmp)
  return m.default || m
}

// ---------- 命令：导出模板 ----------
function cmdTemplate() {
  const foods = loadCurrentFoods()
  const head = COLUMNS.map((c) => c[1])
  const lines = [head.map(csvEscape).join(',')]
  foods.forEach((f) => {
    const s1 = (f.skus || [])[0] || {}
    const s2 = (f.skus || [])[1] || {}
    const row = {
      id: f.id, name: f.name, category: f.category,
      price: f.price, originPrice: f.originPrice || '', unit: f.unit,
      stock: f.stock, origin: f.origin, spec: f.spec,
      tags: (f.tags || []).join('|'),
      isGroup: f.isGroup ? '是' : '否',
      groupPrice: f.groupPrice || '', groupMin: f.groupMin || '',
      shareRebateRate: f.shareRebateRate == null ? '' : f.shareRebateRate,
      certOrg: (f.cert || {}).org || '', certReportNo: (f.cert || {}).reportNo || '',
      certItems: (f.cert || {}).items || '',
      reportDate: ((f.reports || [])[0] || {}).date || '',
      sku1Name: s1.name || '', sku1Price: s1.price || '', sku1Stock: s1.stock || '',
      sku2Name: s2.name || '', sku2Price: s2.price || '', sku2Stock: s2.stock || '',
      image1: (f.images || [])[0] || '', image2: (f.images || [])[1] || '', image3: (f.images || [])[2] || '',
      desc: f.desc || '',
    }
    lines.push(COLUMNS.map(([k]) => csvEscape(row[k])).join(','))
  })
  // 可选：补齐空行（--target=N）。首期只上 18~30 种，默认不补。
  const targetArg = (process.argv.find((a) => a.startsWith('--target=')) || '').split('=')[1]
  const target = targetArg ? Number(targetArg) : 0
  let need = 0
  if (target > foods.length) {
    need = target - foods.length
    for (let i = 0; i < need; i++) {
      const row = { id: `f7${String(i + 1).padStart(3, '0')}`, category: 'yaoshi', isGroup: '否' }
      lines.push(COLUMNS.map(([k]) => csvEscape(row[k] == null ? '' : row[k])).join(','))
    }
  }
  fs.mkdirSync(path.dirname(OUT_CSV), { recursive: true })
  fs.writeFileSync(OUT_CSV, '\ufeff' + lines.join('\n'), 'utf8')
  console.log(`✅ 模板已生成：${path.relative(ROOT, OUT_CSV)}`)
  console.log(`   现有 ${foods.length} 条（已过首期范围 + 合规过滤）${need ? ` + 空行 ${need} 条 = ${foods.length + need} 条` : ''}`)
  console.log('   提示：首期只需填真实素材；需要补空行时用 --target=N')
}

// ---------- 命令：校验 ----------
function cmdCheck(file, imgRoot) {
  const { hitWords, isCompliant } = loadCompliance()
  const rows = csvParse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''))
  const header = rows[0].map((h) => h.trim())
  const body = rows.slice(1)

  const errors = []   // 阻断：必须改
  const warns = []    // 提醒：可上线但建议改
  const seen = new Set()
  let okCount = 0
  let blocked = 0

  body.forEach((r, idx) => {
    const lineNo = idx + 2
    const o = {}
    header.forEach((h, i) => {
      const key = (COLUMNS.find((c) => c[1] === h) || [h])[0]
      o[key] = (r[i] || '').trim()
    })
    if (!o.id && !o.name) return

    const E = (m) => errors.push(`第 ${lineNo} 行 [${o.id || '无ID'}] ${m}`)
    const W = (m) => warns.push(`第 ${lineNo} 行 [${o.id || '无ID'}] ${m}`)

    if (!o.id) E('缺少商品 ID')
    if (seen.has(o.id)) E(`ID 重复`)
    seen.add(o.id)
    if (!o.name) E('缺少商品名称')
    if (!CATEGORIES.includes(o.category)) E(`分类 "${o.category}" 不在白名单 ${CATEGORIES.join('/')}`)

    const num = (v, label, { required = true, positive = true } = {}) => {
      if (v === '') { if (required) E(`缺少${label}`); return null }
      const n = Number(v)
      if (!Number.isFinite(n) || !Number.isInteger(n)) { E(`${label} "${v}" 不是整数（单位：分）`); return null }
      if (positive && n <= 0) { E(`${label} 必须大于 0`); return null }
      if (!positive && n < 0) { E(`${label} 不能为负`); return null }
      return n
    }
    num(o.price, '售价')
    if (o.originPrice) num(o.originPrice, '原价')
    num(o.stock, '库存', { positive: false })
    if (!o.unit) E('缺少单位')
    if (!o.origin) W('未填产地')
    if (!o.spec) E('缺少规格')

    // SKU：至少 1 个
    const skuCount = [o.sku1Name && o.sku1Price, o.sku2Name && o.sku2Price].filter(Boolean).length
    if (!skuCount) E('至少填一组规格（规格1名称 + 规格1价）')
    if (o.sku1Name && o.sku1Price) { num(o.sku1Price, '规格1价'); num(o.sku1Stock || '0', '规格1库存', { required: false, positive: false }) }
    if (o.sku2Name && o.sku2Price) { num(o.sku2Price, '规格2价'); num(o.sku2Stock || '0', '规格2库存', { required: false, positive: false }) }

    // 团购
    if (o.isGroup === '是') {
      num(o.groupPrice, '拼团价')
      num(o.groupMin, '成团人数')
      if (o.price && o.groupPrice && Number(o.groupPrice) >= Number(o.price)) W('拼团价未低于售价，团购没有吸引力')
    }

    // 检测报告（信任背书，缺了列表页不显示「勤邦检测」标）
    if (!o.certOrg || !o.certReportNo) W('未填检测机构/报告编号，列表页将不显示「勤邦检测」标')

    // 图片
    const imgs = [o.image1, o.image2, o.image3].filter(Boolean)
    if (!imgs.length) E('至少一张主图')
    else if (!o.image1) E('缺少主图')
    if (imgRoot) {
      imgs.forEach((p) => {
        const abs = path.isAbsolute(p) ? p : path.join(imgRoot, p)
        if (!fs.existsSync(abs)) E(`图片文件不存在：${p}`)
        else {
          const size = fs.statSync(abs).size
          if (size > 2 * 1024 * 1024) W(`图片 ${p} 超过 2MB（${(size / 1024 / 1024).toFixed(1)}MB），建议压缩`)
          if (size < 5 * 1024) W(`图片 ${p} 小于 5KB，可能是占位或损坏`)
        }
      })
    } else if (imgs.length) {
      warns.push(`第 ${lineNo} 行 未指定 --img-root，跳过图片文件存在性校验`)
    }

    // 合规预检：命中红线词 → 会被 filterCompliant 整条剔除
    const texts = [o.name, o.desc, ...(o.tags || '').split('|').filter(Boolean)]
    const hits = new Set()
    texts.forEach((t) => (hitWords(t) || []).forEach((w) => hits.add(w)))
    if (hits.size) {
      blocked++
      E(`合规红线命中 [${[...hits].join('、')}] → 该条会被 filterCompliant 剔除，页面上根本不显示。请改写名称/描述/标签`)
    }

    if (o.desc && o.desc.length < 30) W(`描述仅 ${o.desc.length} 字，建议 ≥30 字`)
    if (!o.desc) W('未填描述')

    okCount++
  })

  console.log(`\n=== 校验结果：${file} ===`)
  console.log(`条目数：${okCount}　被合规拦截：${blocked}　错误：${errors.length}　提醒：${warns.length}`)
  if (errors.length) {
    console.log('\n❌ 错误（必须改）：')
    errors.slice(0, 40).forEach((e) => console.log('  - ' + e))
    if (errors.length > 40) console.log(`  ... 还有 ${errors.length - 40} 条`)
  }
  if (warns.length) {
    const uniq = [...new Set(warns)]
    console.log('\n⚠️ 提醒：')
    uniq.slice(0, 20).forEach((w) => console.log('  - ' + w))
    if (uniq.length > 20) console.log(`  ... 还有 ${uniq.length - 20} 条`)
  }
  if (!errors.length) console.log('\n✅ 全部通过，可执行 gen 生成数据文件')
  process.exitCode = errors.length ? 1 : 0
  return { rows: body, header, errors }
}

// ---------- 命令：生成 ----------
function cmdGen(file) {
  const r = cmdCheck(file)
  if (r.errors.length) { console.log('\n存在错误，已中止生成'); process.exitCode = 1; return }
  const rows = r.rows, header = r.header
  const list = rows.map((row) => {
    const o = {}
    header.forEach((h, i) => {
      const key = (COLUMNS.find((c) => c[1] === h) || [h])[0]
      o[key] = (row[i] || '').trim()
    })
    if (!o.id) return null
    const isGroup = o.isGroup === '是'
    const skus = []
    if (o.sku1Name && o.sku1Price) skus.push({ id: `${o.id}-s1`, name: o.sku1Name, price: Number(o.sku1Price), stock: Number(o.sku1Stock || 0) })
    if (o.sku2Name && o.sku2Price) skus.push({ id: `${o.id}-s2`, name: o.sku2Name, price: Number(o.sku2Price), stock: Number(o.sku2Stock || 0) })
    if (!skus.length && o.price) skus.push({ id: `${o.id}-s1`, name: o.spec || '默认', price: Number(o.price), stock: Number(o.stock || 0) })
    const cert = { org: o.certOrg || '', reportNo: o.certReportNo || '', items: o.certItems || '' }
    return {
      id: o.id, name: o.name, category: o.category,
      price: Number(o.price), originPrice: o.originPrice ? Number(o.originPrice) : Number(o.price),
      unit: o.unit, sales: 0, stock: Number(o.stock || 0),
      origin: o.origin, spec: o.spec,
      images: [o.image1, o.image2, o.image3].filter(Boolean),
      tags: (o.tags || '').split('|').filter(Boolean),
      cert,
      reports: (o.certReportNo ? [{
        title: o.certItems || '质量检测', org: o.certOrg, reportNo: o.certReportNo,
        date: o.reportDate || '', result: '合格', items: o.certItems,
      }] : []),
      skus,
      isGroup,
      groupPrice: isGroup && o.groupPrice ? Number(o.groupPrice) : undefined,
      groupMin: isGroup && o.groupMin ? Number(o.groupMin) : undefined,
      shareRebateRate: o.shareRebateRate ? Number(o.shareRebateRate) : 0,
      desc: o.desc,
    }
  }).filter(Boolean)

  const body = list.map((f) => '  ' + JSON.stringify(f)).join(',\n')
  const src = `/**
 * 食材数据（由 scripts/food-data.cjs 从 CSV 生成，请勿手改）
 * 生成时间：${new Date().toISOString()}
 * 条数：${list.length}
 *
 * 使用方式：在 src/mock/foods.js 中
 *   import generated from './foods.generated'
 *   const rawFoods = [...手写部分, ...generated]
 */
const foods = [
${body}
]

export default foods
`
  fs.writeFileSync(OUT_JS, src, 'utf8')
  console.log(`\n✅ 已生成 ${path.relative(ROOT, OUT_JS)}（${list.length} 条）`)
  console.log('   下一步：在 src/mock/foods.js 里 import 并与手写部分合并')
}

// ---------- 入口 ----------
const [cmd, file, ...rest] = process.argv.slice(2)
const imgRoot = (rest.find((a) => a.startsWith('--img-root=')) || '').split('=')[1]
if (cmd === 'template') cmdTemplate()
else if (cmd === 'check' && file) cmdCheck(file, imgRoot)
else if (cmd === 'gen' && file) cmdGen(file)
else {
  console.log(`用法：
  node scripts/food-data.cjs template
  node scripts/food-data.cjs check  数据.csv [--img-root=D:\\食材图]
  node scripts/food-data.cjs gen    数据.csv`)
}
