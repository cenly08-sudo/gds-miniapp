/**
 * 备案窗口期功能体检断言：
 *  1) 公开 UGC 文本入口必须过 checkText
 *  2) 下单 / 开团必须有登录守卫
 *  3) mock 下单必须校验库存（防超卖）
 *  4) App 必须有全局 onError 兜底
 */
const fs = require('fs')
const path = require('path')
const ROOT = path.join(__dirname, '..')

let pass = 0
let fail = 0
const ok = (name, cond, extra = '') => {
  if (cond) {
    pass++
    console.log('  ✅ ' + name)
  } else {
    fail++
    console.log('  ❌ ' + name + (extra ? '  → ' + extra : ''))
  }
}
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

console.log('\n=== 1. 公开 UGC 文本入口审核覆盖 ===')
const UGC = [
  ['src/pages/post-edit/post-edit.vue', '发帖'],
  ['src/pages/post-detail/post-detail.vue', '评论'],
  ['src/components/gds-yard-comment-sheet/gds-yard-comment-sheet.vue', '院子评价'],
  ['src/pages/group/group-create.vue', '团购标题/说明'],
  ['src/pages/mgmt/goods-edit/mgmt-goods-edit.vue', '商品名/描述'],
  ['src/pages/mgmt/yard-edit/mgmt-yard-edit.vue', '院子名/描述'],
  ['src/pages/mgmt/profile/mgmt-profile.vue', '昵称/简介'],
  ['src/components/gds-report-sheet/gds-report-sheet.vue', '举报说明'],
]
for (const [f, label] of UGC) {
  const s = read(f)
  ok(`${label} 引入 checkText`, s.includes("from '@/utils/security'") || s.includes('checkText'))
  ok(`${label} 调用 checkText(`, /await\s+checkText\(/.test(s))
}

console.log('\n=== 2. 关键动作登录守卫 ===')
const GUARD = [
  ['src/pages/order/confirm/order-confirm.vue', "requireRole('order')", '下单'],
  ['src/pages/group/group-create.vue', "requireRole('order')", '开团'],
  ['src/pages/yard/book/yard-book.vue', "requireRole('book')", '院子预约'],
  ['src/pages/post-edit/post-edit.vue', 'requireRole', '发帖'],
  ['src/pages/post-detail/post-detail.vue', "requireRole('interact')", '评论'],
]
for (const [f, needle, label] of GUARD) {
  const s = read(f)
  ok(`${label} 有守卫`, s.includes(needle))
  ok(`${label} 已 import requireRole`, s.includes("from '@/utils/auth'"))
}

console.log('\n=== 3. 库存防超卖（mock 下单）===')
const { buildSync } = require(path.join(ROOT, 'node_modules/esbuild'))
const os = require('os')
const out = buildSync({
  entryPoints: [path.join(ROOT, 'src/mock/index.js')],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  write: false,
  loader: { '.js': 'js' },
  external: ['vue'],
  alias: { '@': path.join(ROOT, 'src') },
  absWorkingDir: ROOT,
})
const tmpf = path.join(os.tmpdir(), '_mock_smoke_' + Date.now() + '.cjs')
fs.writeFileSync(tmpf, out.outputFiles[0].text)
let mockApi = null
try {
  mockApi = require(tmpf)
} catch (e) {
  console.log('  (mock 加载失败，跳过运行时断言):', e.message)
}
if (mockApi) {
  const call = (method, url, data) => {
    const fn = mockApi.mockRequest || mockApi.default?.mockRequest || mockApi.handle || mockApi.default
    if (typeof fn !== 'function') return null
    return fn({ method, url, data })
  }
  const fn = typeof mockApi === 'function' ? mockApi : mockApi.default || mockApi.mockRequest
  if (typeof fn === 'function') {
    // 正常数量应成功
    const r1 = fn({ method: 'POST', url: '/orders', data: { items: [{ foodId: 'f3001', skuId: 'f3001-s1', qty: 1 }], address: { name: 'a', phone: '13800138000', detail: 'x' } } })
    ok('正常下单成功', !r1 || !r1.__error, JSON.stringify(r1 && r1.message || ''))
    // 超额应被拒
    const r2 = fn({ method: 'POST', url: '/orders', data: { items: [{ foodId: 'f3001', skuId: 'f3001-s1', qty: 999999 }], address: { name: 'a', phone: '13800138000', detail: 'x' } } })
    ok('超库存下单被拒', !!(r2 && r2.__error && /库存不足/.test(r2.message || '')), JSON.stringify(r2 && r2.message || ''))
  } else {
    console.log('  (mock 未导出可调用函数，改为源码静态断言)')
    const m = read('src/mock/index.js')
    ok('mock 下单含库存校验代码', /库存不足/.test(m))
  }
} else {
  const m = read('src/mock/index.js')
  ok('mock 下单含库存校验代码', /库存不足/.test(m))
}

console.log('\n=== 4. 全局错误兜底 ===')
const app = read('src/App.vue')
ok('App 引入 onError', app.includes('onError') && app.includes('@dcloudio/uni-app'))
ok('App 注册 onError 钩子', /onError\(\s*\(/.test(app))

console.log('\n=== 5. 路由与分享 ===')
const pages = read('src/pages.json')
const allSrc = ['src/App.vue']
  .concat(fs.readdirSync(path.join(ROOT, 'src/pages')).length ? [] : [])
;['src/pages/food/detail/food-detail.vue', 'src/pages/post-detail/post-detail.vue', 'src/pages/group/group-detail.vue'].forEach((f) => {
  const s = read(f)
  ok(`${path.basename(f)} 有分享配置`, s.includes('onShareAppMessage'))
})

console.log('\n=== 6. 读兜底与 UGC 写操作上云接线 ===')
;[
  ['src/api/food.js', ['mockFallback(params)', "cloudQuery('foods'"]],
  ['src/api/post.js', ['cloudDetail(', "cloudQuery('posts', params,", 'contentWrite(']],
  ['src/api/yard.js', ["cloudQuery('yards', params,", 'contentWrite(']],
  ['src/api/favorite.js', ["cloudQuery('favorites'", 'contentWrite(']],
  ['src/api/message.js', ["cloudQuery('notifications'", 'contentWrite(']],
  ['src/api/report.js', ["cloudQuery('reports'", 'contentWrite(']],
].forEach(([f, needles]) => {
  const s = read(f)
  ok(`${path.basename(f)} 已接云端兜底/写入`, needles.every((n) => s.includes(n)), needles.join(' | '))
})

// contentWrite 云函数必须覆盖的 action（与云函数 HANDLERS 一一对应）
const cf = read('backend/cloudfunctions/contentWrite/index.js')
const ACTIONS = [
  'post.create', 'post.update', 'post.like', 'post.comment', 'post.share',
  'yard.like', 'yard.share', 'yard.comment',
  'favorite.toggle', 'notify.read', 'notify.readAll',
  'report.submit', 'report.handle', 'user.block', 'user.unblock',
]
ACTIONS.forEach((a) => {
  ok(`contentWrite 支持 ${a}`, cf.includes(`'${a}'`) || cf.includes(`"${a}"`) || cf.includes(`${a}`))
})
ok('contentWrite 强制校验 OPENID', /OPENID[\s\S]{0,400}401/.test(cf))
ok('dataQuery 私有集合强制 openid 过滤', /PRIVATE_COLLECTIONS[\s\S]{0,800}cond\s*=\s*\{\s*\.\.\.cond,\s*openid:\s*OPENID\s*\}/.test(read('backend/cloudfunctions/dataQuery/index.js')))

/* ---------------- 第 7 组：读写同源 + 云库主键约定 ---------------- */

/**
 * 规则：内容域的「读」和「写」必须看同一个开关。
 * 历史上出现过读看 USE_MOCK、写看 USE_CLOUD_CONTENT 的情况 ——
 * 一翻开关就变成「发帖成功但列表看不到」，且极难排查。
 */
;['post', 'yard', 'favorite', 'message', 'report'].forEach((mod) => {
  const s = read(`src/api/${mod}.js`)
  const stray = s
    .split('\n')
    .map((l, i) => [i + 1, l])
    .filter(([, l]) => l.includes('USE_MOCK') && !l.includes('CONTENT_CLOUD'))
    // 合法豁免：① import 行；② 交易域（院子预定）整体还没切云，但它读写配对一致
    .filter(([, l]) => !l.trimStart().startsWith('import ') && !/bookings|myData|createBooking/.test(l))
  ok(`${mod}.js 读写同源（无游离的 USE_MOCK 分支）`, stray.length === 0, stray.map(([i]) => `行${i}`).join(','))
})

// 云库主键约定：业务 id 存在 id 字段，_id 是自动主键，不能用 doc(业务id) 更新
const docCalls = (cf.match(/\.doc\(/g) || []).length
ok('contentWrite 仅在自定义 _id 场景用 doc()（<=3 处）', docCalls <= 3, `实际 ${docCalls} 处`)
ok('contentWrite 不再按业务 id 更新', !/\.doc\(id\)|\.doc\(String\(p\.id/.test(cf))
ok('contentWrite 提供 updateDoc 兜底 id/_id', /async function updateDoc\(/.test(cf))
ok(
  'contentWrite 计数更新均走 updateDoc',
  (cf.match(/await updateDoc\(/g) || []).length >= 5,
  `${(cf.match(/await updateDoc\(/g) || []).length} 处`
)
ok('post.create 返回业务 id 而非 _id', /id:\s*bizId/.test(cf))

// 灌库链路
const seed = read('backend/cloudfunctions/seedTestData/index.js')
ok('seedTestData 支持批量写入', /add\(\{\s*data:\s*chunk\s*\}\)/.test(seed))
ok('seedTestData 支持 force 与 only', /event\.force/.test(seed) && /event\.only/.test(seed))
const has = (p) => fs.existsSync(path.join(ROOT, p))
ok('seed-cloud 一键脚本存在', has('backend/scripts/seed-cloud.cjs'))
ok('check-seed-data 体检脚本存在', has('scripts/check-seed-data.cjs'))
ok('cloud-scf 调用工具存在', has('backend/scripts/cloud-scf.cjs'))

console.log('\n【8】商品管理（商城后台）')

const ga = read('backend/cloudfunctions/goodsAdmin/index.js')
const ALLOWED_ACTIONS = ['list', 'detail', 'create', 'update', 'shelf', 'remove', 'claim']
ALLOWED_ACTIONS.forEach((a) => {
  ok(`goodsAdmin 支持 ${a}`, new RegExp(`^\\s{2}${a}:\\s*async`, 'm').test(ga))
})
// 归属隔离是这套后台的命脉：漏了就是「店主能改别人的商品」
ok('list 强制按 ownerId 过滤', /cond\.ownerId\s*=\s*openid/.test(ga))
ok('scope=all 需 admin 角色才放行', /op\.role\s*===\s*'admin'\s*&&\s*scopeAll/.test(ga))
ok('写入走归属校验 updateOwn', /function updateOwn/.test(ga) && /await updateOwn\(/.test(ga))
ok('claim 认领目标经有效性校验', /认领目标不是有效店主/.test(ga))
ok('cloud-main 入口拒绝匿名', /if\s*\(!openid\)[\s\S]{0,80}401/.test(ga))
ok('guest 角色被拦', /op\.role\s*===\s*'guest'/.test(ga))

const mg = read('src/pages/mgmt/api.js')
;['getMgmtGoods', 'getMgmtGood', 'createMgmtGood', 'updateMgmtGood', 'toggleShelf', 'removeMgmtGood', 'claimMgmtGoods'].forEach(
  (fn) => ok(`mgmt.js 导出 ${fn}`, new RegExp(`export (async function|const|function) ${fn}\\b`).test(mg))
)
ok('商品接口带本地兜底', /return localGoods\(params\)/.test(mg))

const mock = read('src/mock/index.js')
;['GET', 'PUT', 'DELETE', 'POST'].forEach((m) => {
  ok(`mock 提供 /mgmt/goods 的 ${m}`, new RegExp(`method:\\s*'${m}'[\\s\\S]{0,120}mgmt\\\\/goods`).test(mock))
})

// 列表页：下拉刷新必须在 pages.json 里开，否则手势无反应
// 注意：后台已迁入分包 pages/mgmt，路径是相对分包的短路径
const pj = read('src/pages.json')
const goodsPage = pj.match(/"path":\s*"goods\/mgmt-goods"[\s\S]{0,200}/)
ok('商品管理页开启下拉刷新', !!goodsPage && /enablePullDownRefresh":\s*true/.test(goodsPage[0]))

// 分包结构：后台 20 页整体在主包之外
ok('后台页已迁入分包', /"root":\s*"pages\/mgmt"/.test(pj))
ok('分包前预下载已配置', /"preloadRule"/.test(pj) && /"packages":\s*\["mgmt"\]/.test(pj))
ok('主包 pages 不再含 mgmt 页', !/"path":\s*"pages\/mgmt\//.test(pj))

const goodsVue = read('src/pages/mgmt/goods/mgmt-goods.vue')
ok('列表页收尾 stopPullDownRefresh', /uni\.stopPullDownRefresh\(\)/.test(goodsVue))
ok('认领入口仅管理员可见', /class="claim"/.test(goodsVue) && /&& isAdmin/.test(goodsVue))
ok('删除为软删（提示不影响历史订单）', /已产生的订单不受影响/.test(goodsVue))

const editVue = read('src/pages/mgmt/goods-edit/mgmt-goods-edit.vue')
ok('编辑页保存有防重复锁', /const saving = ref\(false\)/.test(editVue) && /if \(saving\.value\) return/.test(editVue))
ok('编辑页保存前过 checkText', /await checkText\(/.test(editVue))
ok('编辑页锁定释放放 finally', /finally \{[\s\S]{0,80}saving\.value = false/.test(editVue))

console.log(`\n---- 断言 ${pass + fail} 条，通过 ${pass}，失败 ${fail} ----\n`)
process.exit(fail ? 1 : 0)
