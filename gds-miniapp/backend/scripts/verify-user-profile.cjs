/**
 * 验证 userProfile 云函数可用性与 users 集合
 * 服务端 callFunction 拿不到真实 openid，所以主要验证「函数存在、能执行、能返回业务错误」，
 * 真实读写以小程序端为准。
 */
const fs = require('fs')
const path = require('path')
const env = {}
fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf-8')
  .split('\n')
  .forEach((l) => {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) env[m[1]] = m[2].trim()
  })

const tcb = require('@cloudbase/node-sdk')
const app = tcb.init({
  env: env.WECHAT_CLOUD_ENV_ID,
  secretId: env.TENCENTCLOUD_SECRETID,
  secretKey: env.TENCENTCLOUD_SECRETKEY,
  region: 'ap-shanghai',
})
const db = app.database()

;(async () => {
  console.log('=== 1. users 集合 ===')
  try {
    const r = await db.collection('users').limit(3).get()
    console.log('✓ 存在，当前 ' + (r.data || []).length + '+ 条')
    ;(r.data || []).forEach((u) => console.log('   - ' + (u.nickname || '(未命名)') + '  openid=' + u.openid))
  } catch (e) {
    console.log('✗ ' + e.message)
    if (/not exists|COLLECTION/i.test(e.message)) {
      console.log('  → 需要在云开发控制台创建 users 集合')
    }
  }

  console.log('')
  console.log('=== 2. 云函数 userProfile ===')
  for (const action of ['get', 'xxx']) {
    try {
      const res = await app.callFunction({ name: 'userProfile', data: { action } })
      const out = res.result || {}
      console.log(
        `action=${action.padEnd(5)} → ok=${out.ok} code=${out.code || '-'} msg=${out.message || '-'}`
      )
    } catch (e) {
      console.log(`action=${action.padEnd(5)} → 调用失败: ${e.message.slice(0, 160)}`)
    }
  }

  console.log('')
  console.log('=== 结论 ===')
  console.log('若出现 code=401（无法获取用户身份），属服务端直调的正常现象；')
  console.log('说明函数已挂载并正常执行业务逻辑 —— 真实 openid 只在小程序端 wx.cloud 调用时注入。')
})()
