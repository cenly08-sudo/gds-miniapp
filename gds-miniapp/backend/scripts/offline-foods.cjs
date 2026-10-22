/**
 * 商品软下架：把超出「商家自营 > 生鲜/初级食用农产品」类目的商品标记 onSale=false
 * - 不删除数据，随时可恢复（把 onSale 改回 true）
 * - dataQuery 云函数已加闸门：onSale === false 不再返回
 *
 * 用法:
 *   node scripts/offline-foods.cjs            # 预演（只打印，不写库）
 *   node scripts/offline-foods.cjs --apply    # 实际执行
 *   node scripts/offline-foods.cjs --restore  # 恢复（onSale 改回 true）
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

const APPLY = process.argv.includes('--apply')
const RESTORE = process.argv.includes('--restore')

// 需下架的类目：yaoshi（药食同源）—— 白芍为中药饮片、胎菊为代用茶、礼盒为预包装组合
const TARGET_CATS = ['yaoshi']
const REASON = '类目不符：小程序服务类目仅「商家自营>生鲜/初级食用农产品」，不覆盖中药饮片/代用茶/预包装食品'

;(async () => {
  const all = []
  let skip = 0
  while (true) {
    const r = await db.collection('foods').skip(skip).limit(100).get()
    all.push(...r.data)
    if (r.data.length < 100) break
    skip += 100
  }

  const targets = all.filter((f) => TARGET_CATS.includes(f.category))
  console.log(`总商品 ${all.length} 件，命中待处理 ${targets.length} 件\n`)
  targets.forEach((f) => {
    console.log(`  ${f.id || f._id}  ${f.name}  ¥${((f.price || 0) / 100).toFixed(2)}  cat=${f.category}  onSale=${f.onSale}`)
  })

  if (!APPLY && !RESTORE) {
    console.log('\n[预演] 未写库。确认无误后加 --apply 执行。')
    return
  }

  if (!RESTORE) {
    const bakDir = path.join(__dirname, '..', 'backup')
    fs.mkdirSync(bakDir, { recursive: true })
    const bakFile = path.join(bakDir, `foods-offline-${new Date().toISOString().slice(0, 10)}.json`)
    fs.writeFileSync(bakFile, JSON.stringify(targets, null, 2), 'utf-8')
    console.log(`\n已备份 → ${bakFile}`)
  }

  const now = Date.now()
  const _ = db.command
  for (const f of targets) {
    // ⚠️ @cloudbase/node-sdk v3 的 doc().update(obj) 直接接收字段对象，
    //    不能写成 update({ data: {...} })（否则会写进一个叫 data 的子对象里）
    const patch = RESTORE
      ? { onSale: true, offlineReason: '', offlineAt: 0 }
      : { onSale: false, offlineReason: REASON, offlineAt: now }
    // 清理历史误写的 data 包裹对象
    if (f.data && typeof f.data === 'object') patch.data = _.remove()
    await db.collection('foods').doc(f._id).update(patch)
    console.log(`${RESTORE ? '恢复' : '下架'} ${f.name}`)
  }

  // 复核
  const after = []
  let s2 = 0
  while (true) {
    const r = await db.collection('foods').skip(s2).limit(100).get()
    after.push(...r.data)
    if (r.data.length < 100) break
    s2 += 100
  }
  const onSale = after.filter((f) => f.onSale !== false)
  console.log(`\n=== 复核 ===\n总 ${after.length} 件，在售 ${onSale.length} 件：`)
  onSale.forEach((f) => console.log(`  ✓ ${f.name} (cat=${f.category})`))
})().catch((e) => console.error('ERR', e.message))
