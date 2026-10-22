/**
 * 盘点在售商品的类目分布，核对小程序服务类目是否覆盖
 * 用法: node scripts/audit-food-category.cjs
 */
const fs = require('fs')
const path = require('path')

const envFile = fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf-8')
const env = {}
for (const line of envFile.split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
  if (m) env[m[1]] = m[2].trim()
}

const tcb = require('@cloudbase/node-sdk')
const app = tcb.init({
  env: env.WECHAT_CLOUD_ENV_ID,
  secretId: env.TENCENTCLOUD_SECRETID,
  secretKey: env.TENCENTCLOUD_SECRETKEY,
  region: 'ap-shanghai',
})
const db = app.database()

;(async () => {
  const all = []
  let skip = 0
  while (true) {
    const r = await db.collection('foods').skip(skip).limit(100).get()
    all.push(...r.data)
    if (r.data.length < 100) break
    skip += 100
  }
  console.log('商品总数:', all.length)

  const byCat = {}
  for (const f of all) {
    const c = f.category || f.categoryName || '(空)'
    byCat[c] = (byCat[c] || 0) + 1
  }
  console.log('\n=== 类目分布 ===')
  Object.entries(byCat).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => {
    console.log(`${String(v).padStart(4)}  ${k}`)
  })

  const fields = all[0] ? Object.keys(all[0]).join(',') : ''
  console.log('\n=== 字段 ===\n' + fields)

  console.log('\n=== 全部商品名（按类目） ===')
  const grouped = {}
  for (const f of all) {
    const c = f.category || f.categoryName || '(空)'
    ;(grouped[c] = grouped[c] || []).push(`${f.name}${f.price ? '@' + f.price : ''}`)
  }
  for (const [c, names] of Object.entries(grouped)) {
    console.log(`\n[${c}] (${names.length})`)
    console.log(names.join(' | '))
  }
})().catch(e => console.error('ERR', e.message))
