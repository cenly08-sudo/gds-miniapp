/**
 * 从前端 mock（ESM）生成云库种子数据 JSON
 *
 * 数据源说明：
 *  - foods.js / yards.js / posts.js 的默认导出已经过 compliance.filterCompliant
 *    合规过滤，foods.js 还叠加了首期上架白名单（constants/launch 的 LAUNCH_ONLY）。
 *    所以这里生成的就是「对外开放可见」的那份数据，云库与本地口径一致。
 *  - food_reviews 由 food-reviews.js 的 buildReviews 按 foodId 确定性生成，
 *    用于让详情页评价不空。
 *
 * 用法：
 *   node scripts/gen-seed-data.cjs                 全量生成
 *   node scripts/gen-seed-data.cjs --limit=5       每集合只取前 5 条（冒烟用）
 *   node scripts/gen-seed-data.cjs --only=foods,yards
 *   node scripts/gen-seed-data.cjs --no-reviews    不生成评价
 *   node scripts/gen-seed-data.cjs --dry           只打印统计，不落盘
 */
const fs = require('fs')
const path = require('path')

// esbuild 由 vite 传递依赖提供（不在 package.json 里显式声明，避免版本拉扯）
let esbuild
try {
  esbuild = require('esbuild')
} catch (e) {
  console.error('缺少 esbuild：请先 npm install（它由 vite 依赖带入）')
  process.exit(1)
}

const ROOT = path.resolve(__dirname, '..') // gds-miniapp
const OUT = path.resolve(ROOT, 'backend', 'cloudfunctions', 'seedTestData', 'data.json')

const argv = process.argv.slice(2)
const argvOf = (k, d) => {
  const hit = argv.find((a) => a.startsWith(`--${k}=`))
  return hit ? hit.split('=')[1] : d
}
const hasFlag = (k) => argv.includes(`--${k}`)

const LIMIT = parseInt(argvOf('limit', '0'), 10) || 0
const ONLY = (argvOf('only', '') || '').split(',').map((s) => s.trim()).filter(Boolean)
const NO_REVIEWS = hasFlag('no-reviews')
const DRY = hasFlag('dry')

/** 用 esbuild 把 ESM mock 转成可在 node 里直接执行的 cjs */
async function loadMock(file) {
  const fp = path.resolve(ROOT, 'src', 'mock', file)
  const res = await esbuild.build({
    entryPoints: [fp],
    bundle: true,
    format: 'cjs',
    write: false,
    platform: 'node',
    logLevel: 'silent',
  })
  const code = res.outputFiles[0].text
  const m = { exports: {} }
  new Function('module', 'exports', 'require', code)(m, m.exports, require)
  return m.exports.default || m.exports
}

/** 去掉用户态字段，避免把「某个用户的点赞状态」写进公共种子 */
const USER_STATE_FIELDS = ['liked', 'favorited', 'likedBy', '_id', 'openid', 'booked', 'collected']

function clean(row, extra = {}) {
  const c = { ...row }
  USER_STATE_FIELDS.forEach((k) => delete c[k])
  return Object.assign(c, extra)
}

;(async () => {
  const want = (name) => !ONLY.length || ONLY.includes(name)
  const out = {}
  const stat = []

  if (want('foods')) {
    const foods = await loadMock('foods.js')
    let list = foods.map((f) => clean(f, { onSale: f.onSale !== false, sales: f.sales || 0, stock: f.stock || 0 }))
    if (LIMIT) list = list.slice(0, LIMIT)
    out.foods = list
    stat.push(['foods', list.length])
  }

  if (want('yards')) {
    const yards = await loadMock('yards.js')
    let list = yards.map((y) => clean(y, { available: y.available !== false }))
    if (LIMIT) list = list.slice(0, LIMIT)
    out.yards = list
    stat.push(['yards', list.length])
  }

  if (want('posts')) {
    const posts = await loadMock('posts.js')
    let list = posts.map((p) => clean(p, { auditStatus: 'pass', visible: true }))
    if (LIMIT) list = list.slice(0, LIMIT)
    out.posts = list
    stat.push(['posts', list.length])
  }

  if (!NO_REVIEWS && want('food_reviews') && (out.foods || []).length) {
    const mod = await loadMock('food-reviews.js')
    const builder = mod && mod.buildReviews
    const list = []
    for (const f of out.foods) {
      const rs = (builder ? builder(f.id, 6) : null) || []
      rs.forEach((r) => list.push(clean(r)))
    }
    out.food_reviews = list
    stat.push(['food_reviews', list.length])
  }

  out._meta = {
    generatedAt: new Date().toISOString(),
    limit: LIMIT || null,
    only: ONLY.length ? ONLY : null,
    counts: stat.reduce((acc, [k, v]) => ((acc[k] = v), acc), {}),
    source: 'src/mock (compliance-filtered)',
  }

  const total = stat.reduce((s, [, v]) => s + v, 0)
  console.log('种子数据统计：')
  stat.forEach(([k, v]) => console.log(`  ${k.padEnd(14)} ${v}`))
  console.log(`  ${'合计'.padEnd(13)} ${total} 条`)

  if (DRY) {
    console.log('--dry 已跳过写盘')
    return
  }

  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2))
  const kb = (fs.statSync(OUT).size / 1024).toFixed(1)
  console.log(`OK -> ${OUT} (${kb} KB)`)
})().catch((e) => {
  console.error('FATAL', e)
  process.exit(1)
})
