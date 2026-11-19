/** 院子管理的云端入口。身份与归属只取服务端，不接受客户端指定操作者。 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const TEXT_LIMITS = { name: 20, type: 24, city: 20, area: 20, ownerType: 20, copy: 300 }
const PRICE_FIELDS = ['priceWeek', 'priceMonth', 'priceYear']
const OWNERSHIP_FIELDS = ['ownerId', 'owner_id', 'openid']
const fail = (code, message) => ({ ok: false, code, message })
const expose = (yard) => ({ ...yard, id: yard.id || yard._id })

function publicMedia(url) {
  if (typeof url !== 'string' || url.length > 2048) return false
  return /^https:\/\/[^\s/]+(?:\/[^\s]*)?$/i.test(url) &&
    !/^https:\/\/(?:localhost|127\.0\.0\.1|tmp)(?=[:/]|$)/i.test(url)
}

function sanitize(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('院子资料无效')
  const patch = {}
  for (const [field, max] of Object.entries(TEXT_LIMITS)) {
    if (!(field in input)) continue
    if (typeof input[field] !== 'string' && !(field === 'area' && typeof input[field] === 'number')) {
      throw new Error('院子资料格式无效')
    }
    const text = String(input[field]).trim()
    if (text.length > max) throw new Error('院子资料超出字数限制')
    patch[field] = text
  }
  for (const field of PRICE_FIELDS) {
    if (!(field in input)) continue
    const value = Number(input[field])
    if (!Number.isFinite(value) || value < 0 || value > 1000000000) throw new Error('价格无效')
    patch[field] = Math.round(value)
  }
  for (const field of ['bgm', 'cover']) {
    if (!(field in input)) continue
    const value = input[field]
    if (typeof value !== 'string' || (value && !publicMedia(value))) {
      throw new Error(field === 'bgm' ? '音乐需要使用已上传的 HTTPS 音频地址' : '封面需要先上传到云端')
    }
    patch[field] = value.trim()
  }
  if ('images' in input) {
    if (!Array.isArray(input.images) || input.images.length > 9 || input.images.some((url) => !publicMedia(url))) {
      throw new Error('图集需要先上传到云端，最多 9 张')
    }
    patch.images = input.images.slice()
  }
  if ('onShelf' in input) {
    if (typeof input.onShelf !== 'boolean') throw new Error('上架状态无效')
    patch.onShelf = input.onShelf
  }
  return patch
}

async function findYard(id) {
  if (typeof id !== 'string' || !id || id.length > 128) return null
  for (const condition of [{ id }, { _id: id }]) {
    const result = await db.collection('yards').where(condition).limit(1).get()
    if (result.data && result.data[0]) return result.data[0]
  }
  return null
}

async function checkText(yard, openid) {
  const result = await cloud.openapi.security.msgSecCheck({
    content: [yard.name, yard.city, yard.copy].filter(Boolean).join('\n'),
    version: 2, scene: 3, openid,
  })
  const code = result.errCode !== undefined ? result.errCode : result.errcode
  if (code === 87014 || (result.result || {}).suggest === 'risky') return fail(403, '院子资料含违规内容，请修改')
  if (code || (result.result || {}).suggest !== 'pass') return fail(503, '内容需复审，请稍后再保存')
  return null
}

exports.main = async (event = {}) => {
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) return fail(401, '请先登录')
  try {
    const users = await db.collection('users').where({ openid: OPENID }).limit(1).get()
    const operator = (users.data || [])[0]
    if (!operator || !['admin', 'owner'].includes(operator.role)) return fail(403, '无权管理院子')
    const admin = operator.role === 'admin'
    const ownedBy = (yard) => OWNERSHIP_FIELDS.find((field) => yard[field] === OPENID)

    if (event.action === 'list') {
      const condition = admin && event.scope === 'all'
        ? {}
        : _.or(OWNERSHIP_FIELDS.map((field) => ({ [field]: OPENID })))
      const result = await db.collection('yards').where(condition).limit(100).get()
      return { ok: true, list: (result.data || []).map(expose) }
    }

    const creating = event.action === 'create'
    const yard = creating ? null : await findYard(event.id)
    if (!creating && (!yard || (!admin && !ownedBy(yard)))) return fail(403, '院子不存在或无权操作')
    if (event.action === 'detail') return { ok: true, yard: expose(yard) }
    if (!['create', 'update', 'shelf'].includes(event.action)) return fail(400, '不支持的院子操作')

    let patch
    try {
      const input = event.action === 'shelf' ? { onShelf: event.onShelf } : { ...(event.data || {}) }
      // 历史封面可能是本地演示图。未修改时不重写；新增的媒体必须是云端地址。
      if (yard) {
        for (const field of ['cover', 'bgm', 'images']) {
          if (JSON.stringify(input[field]) === JSON.stringify(yard[field])) delete input[field]
        }
      }
      patch = sanitize(input)
    } catch (error) {
      return fail(400, error.message)
    }
    const next = { ...(yard || {}), ...patch }
    if (!next.name || !next.type || !next.city) return fail(400, '请填写院子名称、类型和城市')
    if (creating || ['name', 'city', 'copy'].some((field) => field in patch)) {
      const rejected = await checkText(next, OPENID)
      if (rejected) return rejected
    }
    const mediaChanged = creating || ['bgm', 'cover', 'images'].some((field) => field in patch)
    if (mediaChanged) {
      patch.auditStatus = next.cover || (next.images || []).length || next.bgm ? 'pending' : 'pass'
    }
    patch.updatedAt = Date.now()

    if (creating) {
      const data = {
        ...patch,
        id: 'y' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
        ownerId: OPENID,
        ownerName: operator.nickname || '耕读院主',
        ownerAvatar: operator.avatar || '',
        createdAt: Date.now(),
        images: patch.images || (patch.cover ? [patch.cover] : []),
        onShelf: patch.onShelf !== false,
        likeCount: 0, shareCount: 0, commentCount: 0,
      }
      const added = await db.collection('yards').add({ data })
      return { ok: true, id: data.id, yard: expose({ ...data, _id: added._id }) }
    }

    const condition = { _id: yard._id }
    if (!admin) condition[ownedBy(yard)] = OPENID
    const updated = await db.collection('yards').where(condition).update({ data: patch })
    if (!updated.stats || !updated.stats.updated) return fail(409, '保存未成功，请刷新后重试')
    return { ok: true, id: yard.id || yard._id, yard: expose({ ...yard, ...patch }) }
  } catch (error) {
    if (error && (error.errCode === 87014 || error.errcode === 87014)) return fail(403, '院子资料含违规内容，请修改')
    console.error('[yardAdmin]', error)
    return fail(500, '院子服务暂不可用，请稍后重试')
  }
}
