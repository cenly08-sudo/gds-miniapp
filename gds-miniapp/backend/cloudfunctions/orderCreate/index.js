/**
 * 微信云函数：创建订单（健康食材）
 * 入参：{ items:[{foodId, skuId, qty}], address:{name,phone,detail}, remark }
 * 行为：
 *  - 服务端查 foods + skus 计算单价与总价（防前端篡改金额）
 *  - 写 orders 集合（camelCase 字段，与前端 mgmt / 订单详情 UI 对齐）
 *  - ownerIds = 各商品 created_by（供后台按店铺过滤）
 * 返回：{ ok, orderId, orderNo, totalAmount }
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

function genOrderNo() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  const ymd = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`
  const rnd = Math.floor(1000 + Math.random() * 9000)
  return `GD${ymd}${rnd}`
}

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const { items = [], address = {}, remark = '' } = event || {}

  if (!Array.isArray(items) || items.length === 0) {
    return { ok: false, code: 400, message: '购物车为空' }
  }
  if (!address || !address.name || !address.phone || !address.detail) {
    return { ok: false, code: 400, message: '收货信息不完整' }
  }

  const foodIds = items.map((it) => it.foodId)
  // 批量查 foods（云库 in 查询）
  const foodsRes = await db
    .collection('foods')
    .where({ _id: _.in(foodIds) })
    .limit(100)
    .get()
  const foodMap = {}
  ;(foodsRes.data || []).forEach((f) => (foodMap[f._id] = f))

  const orderItems = []
  const ownerIds = new Set()
  let total = 0
  for (const it of items) {
    const food = foodMap[it.foodId]
    if (!food) return { ok: false, code: 404, message: `商品不存在：${it.foodId}` }
    const skus = food.skus || []
    const sku = skus.find((s) => s.id === it.skuId) || skus[0] || {}
    const price = Number(sku.price || food.price || 0)
    const qty = Math.max(1, Number(it.qty) || 1)
    total += price * qty
    if (food.created_by) ownerIds.add(food.created_by)
    orderItems.push({
      foodId: it.foodId,
      skuId: sku.id || '',
      name: food.name,
      image: (food.images && food.images[0]) || food.cover || '',
      skuName: sku.name || '',
      price,
      qty,
    })
  }

  const now = Date.now()
  const orderNo = genOrderNo()
  const doc = {
    _id: 'o' + now + Math.floor(Math.random() * 1000),
    orderNo,
    openid: OPENID,
    items: orderItems,
    address: { name: address.name, phone: address.phone, detail: address.detail },
    remark,
    totalAmount: total,
    status: 'unpaid',
    createdAt: now,
    paidAt: null,
    shippedAt: null,
    doneAt: null,
    expressCompany: '',
    expressNo: '',
    ownerIds: Array.from(ownerIds),
    ownerId: Array.from(ownerIds)[0] || '',
    transactionId: '',
  }

  const addRes = await db.collection('orders').add({ data: doc })
  return { ok: true, orderId: addRes._id || doc._id, orderNo, totalAmount: total }
}
