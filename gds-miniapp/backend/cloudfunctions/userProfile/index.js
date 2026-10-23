/**
 * 微信云函数：个人资料云端持久化
 *
 * 背景：骨架期 PUT /users/me 走的是前端 mock（浏览器/小程序内存），
 *       重启后即丢失，表现为「提示保存成功，但重新进入又变回原样」。
 * 本函数把档案落到云数据库 users 集合，以 openid 为唯一键。
 *
 * 入参：
 *   { action: 'get' }                        → 取当前用户档案（不存在则按默认模板创建）
 *   { action: 'save', patch: { ... } }       → 更新白名单字段
 *
 * 返回：{ ok, user, created? }
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

/** 客户端可自行修改的字段白名单 —— role / wallet / shopStatus 等一律不接受 */
const EDITABLE = ['nickname', 'avatar', 'bio', 'gender', 'city', 'spaceBg']

/** 新建用户的默认档案模板 */
function defaultProfile(openid) {
  return {
    openid,
    nickname: '耕读新友',
    avatar: '',
    bio: '',
    gender: 0, // 0 保密 / 1 男 / 2 女
    city: '',
    spaceBg: '',
    role: 'member',
    // 以下字段沿用前端 mock 语义，保证页面渲染不缺字段
    level: '会员',
    levelName: '耕读会员',
    shopStatus: 'none',
    stats: { posts: 0, likes: 0, favorites: 0, bookings: 0 },
    wallet: { pending: 0, total: 0, withdrawn: 0 },
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
}

/** 收窄 patch：只保留白名单字段，并做基础长度/类型约束 */
function sanitize(patch) {
  const out = {}
  if (!patch || typeof patch !== 'object') return out

  if ('nickname' in patch) {
    const v = String(patch.nickname).trim().slice(0, 24)
    if (v) out.nickname = v
  }
  if ('avatar' in patch) {
    const v = String(patch.avatar || '')
    if (v.length <= 1024) out.avatar = v
  }
  if ('bio' in patch) {
    out.bio = String(patch.bio || '').slice(0, 200)
  }
  if ('gender' in patch) {
    const n = Number(patch.gender)
    if ([0, 1, 2].includes(n)) out.gender = n
  }
  if ('city' in patch) {
    out.city = String(patch.city || '').slice(0, 40)
  }
  if ('spaceBg' in patch) {
    const v = String(patch.spaceBg || '')
    if (v.length <= 1024) out.spaceBg = v
  }
  return out
}

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) return { ok: false, code: 401, message: '无法获取用户身份' }

  const { action, patch } = event || {}

  try {
    const col = db.collection('users')
    const exist = await col.where({ openid: OPENID }).limit(1).get()

    if (action === 'get') {
      if (exist.data && exist.data.length) {
        return { ok: true, user: exist.data[0] }
      }
      const profile = defaultProfile(OPENID)
      await col.add({ data: profile })
      return { ok: true, user: profile, created: true }
    }

    if (action === 'save') {
      const doc = sanitize(patch)
      if (!Object.keys(doc).length) {
        return { ok: false, code: 400, message: '没有可保存的字段' }
      }
      doc.updatedAt = Date.now()

      if (exist.data && exist.data.length) {
        await col.doc(exist.data[0]._id).update({ data: doc })
        return { ok: true, user: { ...exist.data[0], ...doc } }
      }
      // 极端情况：档案还没建过就直接保存 —— 先建再写
      const profile = { ...defaultProfile(OPENID), ...doc }
      await col.add({ data: profile })
      return { ok: true, user: profile, created: true }
    }

    return { ok: false, code: 400, message: '不支持的操作：' + action }
  } catch (e) {
    return { ok: false, code: 500, message: e.message || '服务器异常' }
  }
}
