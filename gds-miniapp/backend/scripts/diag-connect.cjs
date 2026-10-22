/**
 * 连接已以 auto 模式启动的开发者工具（--auto-port 9420）
 * 抓 tabBar 页面真实数据 / console / exception，并截图
 */
const path = require('path')
const fs = require('fs')
const automator = require('miniprogram-automator')

const WS = 'ws://127.0.0.1:9420'
const OUT_DIR = path.join(__dirname, '..', 'dist', 'diag')
const fmt = (a) => (a === null || a === undefined ? String(a) : typeof a === 'string' ? a : (() => { try { return JSON.stringify(a) } catch (e) { return String(a) } })())

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true })
  const mp = await automator.connect({ wsEndpoint: WS })
  console.log('已连接')

  const logs = []
  mp.on('console', (m) => logs.push(`[${m.type}] ${(m.args || []).map(fmt).join(' ')}`))
  mp.on('exception', (e) => logs.push(`[EXC] ${e && (e.message || e.stack || JSON.stringify(e))}`))

  async function visitTab(route, tag, wait = 8000) {
    logs.length = 0
    try {
      await mp.switchTab(route)
    } catch (e) {
      console.log('switchTab 失败:', e.message)
    }
    await new Promise((r) => setTimeout(r, wait))
    const page = await mp.currentPage()
    const data = await page.data()
    console.log(`\n=== ${tag} → ${page.path} ===`)
    if (Array.isArray(data.list)) {
      console.log('list len:', data.list.length)
      data.list.slice(0, 3).forEach((f) => console.log('  ·', f.id, f.price, f.name))
    } else {
      console.log('data keys:', Object.keys(data).slice(0, 15).join(','))
    }
    try {
      const shot = path.join(OUT_DIR, `dt-${tag}.png`)
      await mp.screenshot({ path: shot })
      console.log('screenshot:', shot)
    } catch (e) {
      console.log('screenshot 失败:', e.message)
    }
    if (logs.length) {
      console.log('--- console ---')
      logs.slice(-15).forEach((l) => console.log(l))
    } else console.log('(console 无输出)')
  }

  await visitTab('/pages/index/index', 'home')
  await visitTab('/pages/food/index/food-index', 'food')

  // 直接读 diag 计数（cloud call 是否成功）
  try {
    const r = await mp.callFunction('dataQuery', { collection: 'diag', limit: 3 })
    console.log('\n=== 云函数 dataQuery(diag) ===')
    console.log(JSON.stringify(r.result).slice(0, 400))
  } catch (e) {
    console.log('callFunction 失败:', e.message)
  }
}

main().catch((e) => { console.error('FATAL', e && e.message); process.exit(1) })
