/**
 * 微信云函数：院子预定（含房态二次校验）
 * 入参：{ yardId, period, startDate, months, guestName, guestPhone, remark }
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

async function findYard(id) {
  if (typeof id !== 'string' || !id) return null
  const byBusinessId = await db.collection('yards').where({ id }).limit(1).get()
  if (byBusinessId.data && byBusinessId.data[0]) return byBusinessId.data[0]
  const byDocumentId = await db.collection('yards').doc(id).get().catch(() => ({ data: null }))
  return byDocumentId.data || null
}

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) return { ok: false, code: 401, message: '无法识别用户身份' }
  const { yardId, period, startDate, months, guestName, guestPhone, remark } = event || {}

  // 校验院子可订
  const yard = await findYard(yardId)
  if (!yard) return { ok: false, code: 404, message: '院子不存在' }
  if (yard.available === false) return { ok: false, code: 409, message: '该院子已订满' }
  if (yard.onShelf === false || yard.on_shelf === false) return { ok: false, code: 409, message: '该院子已下架' }

  // 计算金额（服务端算，不采信前端传的金额）
  // ⚠️ 这里只校准院子房费本身，平台不代收代付、不抽佣、不收押金，落账字段里没有任何"平台方金额"。
  const unitPrice = period === 'week' ? (yard.price_week ?? yard.priceWeek)
    : period === 'year' ? (yard.price_year ?? yard.priceYear)
      : (yard.price_month ?? yard.priceMonth)
  // 期数上限双端一致：周租固定 1 期，年租最多 5 年，月租最多 24 个月
  const maxPeriods = period === 'year' ? 5 : 24
  const periods = period === 'week' ? 1 : Math.max(1, Math.min(maxPeriods, Math.round(Number(months) || 1)))
  const amount = Math.round((Number(unitPrice) || 0) * periods)

  // 写 booking
  const now = Date.now()
  const id = 'b' + now
  await db.collection('bookings').add({
    data: {
      _id: id,
      openid: OPENID,
      yard_id: yardId,
      yard_name: yard.name,
      cover: yard.cover,
      owner_id: yard.owner_id || yard.ownerId || yard.openid || '',
      period: period === 'week' ? 'week' : period === 'year' ? 'year' : 'month',
      periods,
      unit_price: Number(unitPrice) || 0,
      start_date: startDate || '',
      months: periods,
      guest_name: guestName || '',
      guest_phone: guestPhone || '',
      remark: remark || '',
      amount: amount || 0,
      status: 'pending',   // 一期线下收款
      created_at: now,
    },
  })

  return { ok: true, id, amount, periods, unitPrice: Number(unitPrice) || 0 }
}
