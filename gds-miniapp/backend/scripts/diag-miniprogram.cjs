/**
 * 真机同构诊断：用微信开发者工具自动化打开小程序，抓 console / exception 并截图
 * 用法: node scripts/diag-miniprogram.cjs
 * 注意：需非沙箱运行（会启动 IDE 进程）
 */
const path = require('path')
const fs = require('fs')
const automator = require('miniprogram-automator')

const CLI_PATH = 'D:/软件安装/微信开发者工具/微信web开发者工具/cli.bat'
const PROJECT = 'C:/Users/Lenovo/WorkBuddy/2026-09-29-10-22-16/gds-miniapp/dist/build/mp-weixin'
const OUT_DIR = path.join(__dirname, '..', 'dist', 'diag')

const fmt = (a) => {
  if (a === null || a === undefined) return String(a)
  if (typeof a === 'string') return a
  try { return JSON.stringify(a) } catch (e) { return String(a) }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true })
  console.log('启动 IDE…')
  const miniProgram = await automator.launch({
    cliPath: CLI_PATH,
    projectPath: PROJECT,
    timeout: 180000,
    port: 9420,
  })
  console.log('已连接')

  const logs = []
  miniProgram.on('console', (msg) => {
    logs.push(`[${msg.type}] ${(msg.args || []).map(fmt).join(' ')}`)
  })
  miniProgram.on('exception', (err) => {
    logs.push(`[EXCEPTION] ${err && (err.message || err.stack || JSON.stringify(err))}`)
  })

  async function visit(route, tag) {
    logs.length = 0
    try {
      await miniProgram.reLaunch(route)
      await new Promise((r) => setTimeout(r, 9000))
      const page = await miniProgram.currentPage()
      const data = await page.data()
      console.log(`\n=== ${tag} (${page.path}) ===`)
      console.log('list:', Array.isArray(data.list) ? `len=${data.list.length}` : String(data.list))
      console.log('hasMore/loading:', data.hasMore, data.loading)
      if (Array.isArray(data.list) && data.list.length) {
        console.log('前3条:', data.list.slice(0, 3).map((f) => `${f.id}|${f.price}|${f.name}`).join(' / '))
      }
      const shot = path.join(OUT_DIR, `${tag}.png`)
      try {
        await miniProgram.screenshot({ path: shot })
        console.log('screenshot:', shot)
      } catch (e) {
        console.log('screenshot 失败:', e.message)
      }
    } catch (e) {
      console.log(`进入 ${route} 失败:`, e.message)
    }
    console.log('--- console/exception ---')
    if (!logs.length) console.log('(无输出)')
    logs.slice(-30).forEach((l) => console.log(l))
  }

  await visit('/pages/index/index', 'home')
  await visit('/pages/food/index/food-index', 'food')

  await miniProgram.close()
  console.log('\n已关闭')
}

main().catch((e) => { console.error('FATAL', e && e.message); process.exit(1) })
