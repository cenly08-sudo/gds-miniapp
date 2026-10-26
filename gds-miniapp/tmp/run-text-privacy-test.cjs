/**
 * 文本审核（msgSecCheck）+ 隐私接口 接入验证
 * 用法：node tmp/run-text-privacy-test.cjs
 */
const fs = require('fs')
const path = require('path')
const Module = require('module')

const ROOT = path.resolve(__dirname, '..')
let pass = 0
let fail = 0
const ok = (name, cond, extra = '') => {
  if (cond) {
    pass++
    console.log(`  ✓ ${name}`)
  } else {
    fail++
    console.log(`  ✗ ${name} ${extra}`)
  }
}
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

/* ============ 1. 后端接口地址与错误码口径 ============ */
console.log('\n[1] 后端 submitTextCheck（backend/utils/media-check.js）')
const mcSrc = read('backend/utils/media-check.js')
ok('msgSecCheck 地址不带 /v1（官方为 /wxa/msg_sec_check）',
  mcSrc.includes("wxa/msg_sec_check'") && !mcSrc.includes('wxa/msg_sec_check/v1'))
ok('87014 判为内容违规（结论）而非服务故障', mcSrc.includes('87014') && mcSrc.includes('SUGGEST.RISKY'))
ok('无 openid 时退回 v1（只传 content）', mcSrc.includes('? { content: text, version: 2') && mcSrc.includes(': { content: text }'))

/* ============ 2. 云函数 msgSecCheck 真实执行 ============ */
console.log('\n[2] 云函数 msgSecCheck（模拟 wx-server-sdk 实跑）')
let sdkFake = { openapi: { security: { msgSecCheck: async () => ({ errCode: 0, result: { suggest: 'pass', label: 100 } }) } } }
const sdk = {
  init: () => {},
  DYNAMIC_CURRENT_ENV: 'env-test',
  getWXContext: () => ({ OPENID: 'oTEST_OPENID' }),
  get openapi() { return sdkFake.openapi },
}
const origLoad = Module._load
Module._load = function (request, parent, isMain) {
  if (request === 'wx-server-sdk') return sdk
  return origLoad.apply(this, arguments)
}
const fnPath = path.join(ROOT, 'backend/cloudfunctions/msgSecCheck/index.js')
delete require.cache[fnPath]
const cf = require(fnPath)
Module._load = origLoad

const run = async (event) => cf.main(event)
;(async () => {
  let r = await run({ content: '今天在小院种了菜' })
  ok('正常文本 pass=true', r.data.pass === true && r.data.suggest === 'pass', JSON.stringify(r.data))

  sdkFake = { openapi: { security: { msgSecCheck: async () => ({ errCode: 0, result: { suggest: 'risky', label: 20002 } }) } } }
  r = await run({ content: '违规文本' })
  ok('risky → pass=false 且带中文标签', r.data.pass === false && r.data.labelText === '色情', JSON.stringify(r.data))

  sdkFake = { openapi: { security: { msgSecCheck: async () => ({ errCode: 0, result: { suggest: 'weird', label: 0 } }) } } }
  r = await run({ content: '未知结论' })
  ok('未知 suggest 一律转 review，不默认放行', r.data.pass === false && r.data.suggest === 'review', JSON.stringify(r.data))

  sdkFake = { openapi: { security: { msgSecCheck: async () => ({ errCode: 87014 }) } } }
  r = await run({ content: '违规' })
  ok('87014 → pass=false 且 error 不为 true（是结论不是故障）', r.data.pass === false && !r.data.error, JSON.stringify(r.data))

  sdkFake = { openapi: { security: { msgSecCheck: async () => { throw new Error('网络挂了') } } } }
  r = await run({ content: '文本' })
  ok('云函数异常 → fail-closed（pass=false, error=true）', r.data.pass === false && r.data.error === true, JSON.stringify(r.data))

  sdkFake = { openapi: { security: { msgSecCheck: async () => ({ errCode: 0, result: { suggest: 'pass' } }) } } }
  r = await run({ content: '' })
  ok('空文本跳过不调用（skipped）', r.data.pass === true && r.data.skipped === true, JSON.stringify(r.data))

  r = await run({ content: 'x'.repeat(2600) })
  ok('超 2500 字直接拒（不浪费调用）', r.data.pass === false, JSON.stringify(r.data))

  /* ============ 3. 云函数权限声明 ============ */
  console.log('\n[3] 云函数部署物料')
  const cfg = JSON.parse(read('backend/cloudfunctions/msgSecCheck/config.json'))
  ok('config.json 声明 security.msgSecCheck 权限',
    (cfg.permissions.openapi || []).includes('security.msgSecCheck'))
  const pkg = JSON.parse(read('backend/cloudfunctions/msgSecCheck/package.json'))
  ok('package.json 依赖 wx-server-sdk', Boolean(pkg.dependencies && pkg.dependencies['wx-server-sdk']))
  ok('云函数 index.js 用 DYNAMIC_CURRENT_ENV', read('backend/cloudfunctions/msgSecCheck/index.js').includes('DYNAMIC_CURRENT_ENV'))

  /* ============ 4. 前端文本审核链路 ============ */
  console.log('\n[4] 前端 utils/security.js')
  const sec = read('src/utils/security.js')
  // 只看**调用**：注释里会保留这个反面案例，不算问题
  ok('已移除不存在的 wx.checkTextSecurity（无调用）', !/wx\.checkTextSecurity\s*\(/.test(sec))
  ok('微信端走云函数 msgSecCheck', sec.includes("cloudCall('msgSecCheck'"))
  ok('非微信端回落后端 /security/text/check', sec.includes("'/security/text/check'"))
  ok('服务故障与内容违规提示语分开', sec.includes('内容安全校验服务暂时不可用') && sec.includes('内容未通过安全审核'))
  ok('全链路不可用时不误杀（degraded 放行，服务端兜底）', sec.includes('degraded'))

  /* ============ 5. 隐私接口 ============ */
  console.log('\n[5] 隐私接口与隐私协议')
  const manifestRaw = read('src/manifest.json')
  const manifest = JSON.parse(manifestRaw.replace(/^\s*\/\/.*$/gm, ''))
  ok('manifest 打开 __usePrivacyCheck__', manifest['mp-weixin'].__usePrivacyCheck__ === true)

  const priv = read('src/utils/privacy.js')
  ok('提供 ensurePrivacyAuthorize', priv.includes('export function ensurePrivacyAuthorize'))
  ok('用 getPrivacySetting 判断是否需要授权', priv.includes('wx.getPrivacySetting'))
  ok('用 requirePrivacyAuthorize 拉起授权', priv.includes('wx.requirePrivacyAuthorize'))
  ok('查询失败不卡死功能（fail → 放行）', /fail:\s*\(\)\s*=>\s*resolve\(true\)/.test(priv))
  ok('提供 openPrivacyContract 入口', priv.includes('export function openPrivacyContract'))

  const upload = read('src/utils/upload.js')
  ok('选图前先过隐私授权', upload.includes('ensurePrivacyAuthorize') && /pickImages[\s\S]{0,200}ensurePrivacyAuthorize/.test(upload))
  const poster = read('src/components/gds-share-poster/gds-share-poster.vue')
  ok('保存海报前先过隐私授权', /saveToAlbum[\s\S]{0,200}ensurePrivacyAuthorize/.test(poster))

  // 隐私接口白名单扫描：出现清单外的敏感接口就要报警
  const scanTargets = []
  const walk = (dir) => {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f)
      const st = fs.statSync(p)
      if (st.isDirectory()) walk(p)
      else if (/\.(vue|js)$/.test(f)) scanTargets.push(p)
    }
  }
  walk(path.join(ROOT, 'src'))
  const blocked = [
    ['位置信息', /uni\.getLocation|wx\.getLocation|uni\.chooseLocation|wx\.chooseLocation/],
    ['手机号', /getPhoneNumber|open-type=['"]getphonenumber/i],
    ['通讯录', /chooseContact|addPhoneContact/],
    ['麦克风', /startRecord|getRecorderManager|joinVoIPChat/],
    ['微信运动', /getWeRunData/],
    // 只认平台 API（wx./uni. 前缀）—— src/api/user.js 里有自己的 getUserProfile()，
    // 那是请求自家 /users/me 的函数名，不是微信隐私接口，别误报
    ['用户信息', /(?:wx|uni)\.getUserProfile|(?:wx|uni)\.getUserInfo/],
  ]
  const found = []
  for (const p of scanTargets) {
    const s = read(path.relative(ROOT, p).replace(/\\/g, '/'))
    for (const [label, re] of blocked) {
      if (re.test(s)) found.push(`${label} @ ${path.relative(ROOT, p)}`)
    }
  }
  ok('未使用位置/手机号/通讯录/麦克风等隐私接口', found.length === 0, found.join('; '))

  const albumUsed = scanTargets.some((p) => /uni\.chooseImage|chooseMedia/.test(read(path.relative(ROOT, p).replace(/\\/g, '/'))))
  const albumWrite = scanTargets.some((p) => /saveImageToPhotosAlbum/.test(read(path.relative(ROOT, p).replace(/\\/g, '/'))))
  ok('已确认实际用到的隐私接口：相册读取', albumUsed)
  ok('已确认实际用到的隐私接口：相册写入', albumWrite)

  console.log(`\n---- 断言 ${pass + fail} 条：通过 ${pass}，失败 ${fail} ----`)
  process.exit(fail ? 1 : 0)
})()
