/**
 * 初始化 / 重置 Web 管理后台运营账号
 * ============================================================================
 * 用云密钥直连云数据库，写入 web_admins 集合（密码 scrypt 加盐，绝不存明文）。
 *
 * 用法（在 backend/ 目录）：
 *   node scripts/init-web-admin.cjs <账号> <密码> <绑定的admin微信openid> [显示名]
 *
 * 例：
 *   node scripts/init-web-admin.cjs admin 'Gds@2026strong' oABC123xxx 张运营
 *
 * ⚠️ 绑定的 openid 必须是 users 集合里 role='admin' 的那个微信账号 ——
 *    Web 后台所有管理动作都以这个身份落到业务数据上。
 * ⚠️ 密码至少 8 位；脚本会覆盖同账号的旧记录（用于重置密码）。
 */
const path = require('path')
const crypto = require('crypto')

// 读 .env（不打印任何值）
function loadEnv() {
  const fs = require('fs')
  const p = path.join(__dirname, '..', '.env')
  if (!fs.existsSync(p)) return
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/i)
    if (!m) continue
    let v = m[2].trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    if (process.env[m[1]] === undefined) process.env[m[1]] = v
  }
}
loadEnv()

const [username, password, bindOpenid, displayName] = process.argv.slice(2)
if (!username || !password || !bindOpenid) {
  console.error('用法: node scripts/init-web-admin.cjs <账号> <密码> <绑定的admin微信openid> [显示名]')
  process.exit(1)
}
if (String(password).length < 8) {
  console.error('密码至少 8 位')
  process.exit(1)
}

function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(String(plain), salt, 32).toString('hex')
  return `scrypt:${salt}:${hash}`
}

async function main() {
  const tcb = require('@cloudbase/node-sdk')
  const envId = process.env.WECHAT_CLOUD_ENV_ID || 'gengdushe166-d8go6gztgb6805c4f'
  const app = tcb.init({
    env: envId,
    secretId: process.env.TENCENTCLOUD_SECRETID,
    secretKey: process.env.TENCENTCLOUD_SECRETKEY,
    region: 'ap-shanghai',
  })
  const db = app.database()

  // 确认绑定的 openid 在 users 集合且为 admin（防止绑错人导致后台无权操作）
  const u = await db.collection('users').where({ openid: bindOpenid }).limit(1).get()
  if (!u.data || !u.data.length) {
    console.error(`✗ 未找到 openid=${bindOpenid} 对应的 users 记录，请确认绑定的是真实微信管理员账号`)
    process.exit(1)
  }
  if (u.data[0].role !== 'admin') {
    console.error(`✗ 该 openid 的 role=${u.data[0].role}，不是 admin。请先把该用户在 users 集合的 role 改为 admin`)
    process.exit(1)
  }

  const doc = {
    username: String(username).trim(),
    passHash: hashPassword(password),
    role: 'admin',
    bindOpenid: String(bindOpenid).trim(),
    displayName: displayName || String(username).trim(),
    enabled: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }

  // 同账号先删后插（覆盖式重置）
  const exist = await db.collection('web_admins').where({ username: doc.username }).get()
  if (exist.data && exist.data.length) {
    for (const row of exist.data) {
      await db.collection('web_admins').doc(row._id).remove()
    }
    console.log('  已移除同账号的旧记录')
  }
  // ⚠️ 云密钥直连模式下 add({data:doc}) 会静默丢字段（只留下 _id）。
  //    必须「先建空记录拿 id，再用 where({_id}).update() 写字段」——update 通道正常工作。
  const r = await db.collection('web_admins').add({ data: {} })
  const newId = r.id || (r.data && r.data.id)
  if (!newId) throw new Error('建空记录失败，未返回 id')
  await db.collection('web_admins').where({ _id: newId }).update(doc)

  // 写入后精确回读校验，防止再次出现「字段全空」的静默失败
  const check = await db.collection('web_admins').doc(newId).get()
  const saved = check.data && check.data[0]
  if (!saved || saved.username !== doc.username || !saved.passHash) {
    throw new Error('账号写入校验失败：字段未正确落库，请检查集合权限/索引')
  }

  console.log(`\n✓ 运营账号已创建（已回读校验字段完整）`)
  console.log(`  账号：${saved.username}`)
  console.log(`  显示名：${saved.displayName}`)
  console.log(`  绑定管理员 openid：${saved.bindOpenid.slice(0, 8)}...`)
  console.log(`  记录 ID：${newId}`)
  console.log(`  环境：${envId}`)
  console.log(`\n现在可以用此账号登录 Web 后台。`)
}

main().catch((e) => {
  console.error('初始化失败:', e && (e.message || e))
  process.exit(1)
})
