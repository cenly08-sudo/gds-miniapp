/**
 * 临时：插入 1 元支付联调测试商品到 foods 集合（幂等，按 id f9001 覆盖）
 * 验证后可删除本函数。
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const TEST_FOOD = {
  id: 'f9001',
  name: '测试商品 · 支付联调专用（1元）',
  category: 'fresh',
  price: 100, // 单位：分
  originPrice: 200,
  unit: '件',
  sales: 0,
  stock: 999,
  origin: '广东·广州',
  spec: '联调测试规格',
  images: [],
  tags: ['测试', '勿拍'],
  cert: null,
  reports: [],
  skus: [],
  isGroup: false,
  desc: '微信支付 0.01/1 元联调专用测试商品，上线前删除。',
  isTest: true,
  updatedAt: Date.now(),
}

exports.main = async () => {
  try {
    const q = await db.collection('foods').where({ id: TEST_FOOD.id }).limit(1).get()
    if (q.data && q.data.length) {
      await db.collection('foods').doc(q.data[0]._id).update({ data: TEST_FOOD })
      return { ok: true, action: 'updated', id: TEST_FOOD.id }
    }
    const added = await db.collection('foods').add({ data: TEST_FOOD })
    return { ok: true, action: 'created', _id: added._id, id: TEST_FOOD.id }
  } catch (e) {
    return { ok: false, error: e.message }
  }
}
