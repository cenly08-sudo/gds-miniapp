/**
 * 全接口冒烟测试：把前端实际调用的每条 API 打到 mock 上，看有没有「mock 未实现的接口」。
 * 目的是在备案窗口期把「点进去报错」的接口一次性挖出来。
 */
const fs = require('fs')
const path = require('path')
const { buildSync } = require('esbuild')

const ROOT = path.join(__dirname, '..')
const out = buildSync({
  entryPoints: [path.join(ROOT, 'src', 'mock', 'index.js')],
  bundle: true, format: 'cjs', platform: 'node', write: false,
  alias: { '@': path.join(ROOT, 'src') },
})
const tmp = path.join(__dirname, '_mock.bundle.cjs')
fs.writeFileSync(tmp, out.outputFiles[0].text)
const mockDispatch = require(tmp).default || require(tmp)

// 从 src/api/*.js 提取调用：(method, url模板) —— 模板里 ${x} 用样本 id 替换
const SAMPLE = { id: 'f5005', postId: 'p1001', orderId: 'o1001', userId: 'u1001', yardId: 'y1001', type: 'food', targetId: 'f5005', notificationId: 'n1001' }

/** 按路径前缀挑样本 id，避免拿食材 id 去查订单导致「数据不存在」误判 */
function sampleId(url) {
  if (/^\/(mgmt\/)?orders/.test(url)) return 'o1001'
  if (/^\/(mgmt\/)?posts/.test(url)) return 'p1001'
  if (/^\/(mgmt\/)?yards|^\/bookings/.test(url)) return 'y1001'
  if (/^\/foods|^\/mgmt\/goods/.test(url)) return 'f5005'
  if (/^\/users/.test(url)) return 'u1001'
  if (/^\/notifications/.test(url)) return 'n1001'
  if (/^\/reports/.test(url)) return 'r1001'
  if (/^\/admin\/shop-apps/.test(url)) return 's1001'
  return 'x1001'
}
const METHOD_FN = { get: 'GET', post: 'POST', put: 'PUT', del: 'DELETE', delete: 'DELETE', patch: 'PUT' }

function extract() {
  const calls = []
  for (const f of fs.readdirSync(path.join(ROOT, 'src', 'api')).filter((x) => x.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(ROOT, 'src', 'api', f), 'utf8')
    // 形式一：request({ url: '/x', method: 'POST', data })
    const reObj = /request\s*\(\s*\{([\s\S]{0,400}?)\}\s*\)/g
    let m
    while ((m = reObj.exec(src))) {
      const block = m[1]
      const um = /url\s*:\s*[`'"]([^`'"]+)[`'"]/.exec(block)
      if (!um) continue
      let url = um[1]
      if (!url.startsWith('/')) continue // 云函数名走云函数通道，不是 mock 路由
      const mm = /method\s*:\s*['"](GET|POST|PUT|DELETE)['"]/i.exec(block)
      const method = (mm && mm[1].toUpperCase()) || 'GET'
      url = url.replace(/\$\{([^}]+)\}/g, () => sampleId(url))
      calls.push({ file: f, method, url })
    }
    // 形式二：request.get('/x') 之类
    const reFn = /(?:request\s*\.\s*)?(get|post|put|del|delete|patch)\s*\(\s*[`'"]([^`'"]+)[`'"]/g
    while ((m = reFn.exec(src))) {
      let url = m[2]
      if (!url.startsWith('/')) continue
      const method = METHOD_FN[m[1]] || 'GET'
      url = url.replace(/\$\{([^}]+)\}/g, () => sampleId(url))
      calls.push({ file: f, method, url })
    }
  }
  return calls
}

const calls = extract()
console.log(`共提取 ${calls.length} 处 API 调用\n`)

const missing = []
const error500 = []
const ok = []
for (const c of calls) {
  let res
  try {
    res = mockDispatch({ url: c.url, method: c.method, data: {} })
  } catch (e) {
    error500.push(`${c.method} ${c.url}  <- ${c.file} :: 抛异常 ${e && e.message}`)
    continue
  }
  if (res && res.__error) {
    // 401/403 属权限预期内；404 = 真缺口
    if (res.code === 404 && /未实现/.test(res.message || '')) missing.push(`${c.method} ${c.url}  <- ${c.file}`)
    else if (res.code === 404) ok.push(`${c.method} ${c.url} (404 数据不存在：${res.message})`)
    else ok.push(`${c.method} ${c.url} (${res.code})`)
  } else ok.push(`${c.method} ${c.url}`)
}

console.log(`✅ 命中 mock：${ok.length}`)
console.log(`\n❌ mock 未实现（404）：${missing.length}`)
;[...new Set(missing)].forEach((x) => console.log('   ' + x))
if (error500.length) {
  console.log(`\n💥 抛异常：${error500.length}`)
  error500.forEach((x) => console.log('   ' + x))
}
process.exitCode = missing.length || error500.length ? 1 : 0
