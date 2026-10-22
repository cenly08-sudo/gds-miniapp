/**
 * 导出云端商品池清单（供合规取证）
 * 输出 backend/report/foods-inventory-YYYY-MM-DD.md 与 .csv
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
const db = tcb
  .init({
    env: env.WECHAT_CLOUD_ENV_ID,
    secretId: env.TENCENTCLOUD_SECRETID,
    secretKey: env.TENCENTCLOUD_SECRETKEY,
    region: 'ap-shanghai',
  })
  .database()

const CAT_NAME = { gonggang: '共港食品', yaoshi: '初级农产品', grain: '粮油干货', fresh: '时令生鲜' }
const yuan = (fen) => (Number(fen || 0) / 100).toFixed(2)

;(async () => {
  const r = await db.collection('foods').limit(100).get()
  const list = r.data
  const online = list.filter((f) => f.onSale !== false)
  const offline = list.filter((f) => f.onSale === false)

  const md = []
  md.push('# 商品池清查清单')
  md.push('')
  md.push(`导出时间：${new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}`)
  md.push(`云环境：${env.WECHAT_CLOUD_ENV_ID}`)
  md.push(`合计 ${list.length} 条（在售 ${online.length} / 已下架 ${offline.length}）`)
  md.push('')
  md.push('## 在售商品')
  md.push('')
  md.push('| ID | 名称 | 类目 | 价格 | 产地 | 规格 | 标签 | 详情文案 | 图片 |')
  md.push('|---|---|---|---|---|---|---|---|---|')
  for (const f of online) {
    md.push(
      `| ${f.id} | ${f.name} | ${CAT_NAME[f.category] || f.category} | ¥${yuan(f.price)} | ${f.origin || '-'} | ${f.spec || '-'} | ${(f.tags || []).join('/')} | ${String(f.desc || '').replace(/\|/g, '\\|').slice(0, 60)} | ${(f.images || []).length} 张 |`,
    )
  }
  md.push('')
  md.push('## 已下架商品')
  md.push('')
  md.push('| ID | 名称 | 类目 | 价格 | 下架原因 |')
  md.push('|---|---|---|---|---|')
  for (const f of offline) {
    md.push(`| ${f.id} | ${f.name} | ${CAT_NAME[f.category] || f.category} | ¥${yuan(f.price)} | ${f.offlineReason || '-'} |`)
  }

  const outDir = path.join(__dirname, '..', 'report')
  fs.mkdirSync(outDir, { recursive: true })
  const day = new Date().toISOString().slice(0, 10)
  fs.writeFileSync(path.join(outDir, `foods-inventory-${day}.md`), md.join('\n'), 'utf-8')

  const csv = ['id,name,category,price_yuan,origin,spec,tags,desc,onSale']
  for (const f of list) {
    csv.push(
      [f.id, f.name, f.category, yuan(f.price), f.origin || '', f.spec || '', (f.tags || []).join('/'), String(f.desc || '').replace(/[\n,]/g, ' '), f.onSale === false ? 'false' : 'true']
        .map((x) => `"${String(x).replace(/"/g, '""')}"`)
        .join(','),
    )
  }
  fs.writeFileSync(path.join(outDir, `foods-inventory-${day}.csv`), '\uFEFF' + csv.join('\n'), 'utf-8')

  console.log(`在售 ${online.length} / 下架 ${offline.length}`)
  online.forEach((f) => console.log('  ✓ ' + f.name))
  offline.forEach((f) => console.log('  ✗ ' + f.name))
  console.log('\n导出 → report/foods-inventory-' + day + '.{md,csv}')
})().catch((e) => console.error('ERR', e.message))
