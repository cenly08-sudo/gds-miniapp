/**
 * 食材用户评价 / 晒单 mock 数据
 *
 * 字段说明：
 *  - foodId: 关联食材 id
 *  - user: 评价人昵称
 *  - avatar: 头像占位（本地图池）
 *  - rating: 1-5 星
 *  - content: 评价正文
 *  - images: 晒单图（本地占位图）
 *  - skuName: 购买规格
 *  - isTop: 是否精选（置顶展示）
 *  - createdAt: 时间戳
 *
 * ⚠️ 真实环境：评价由订单完成后买家提交，走 /foods/:id/reviews 读取云库。
 */

const MOCK_POOL = Array.from({ length: 40 }, (_, i) => `/static/mock/ph-${String(i + 1).padStart(2, '0')}.jpg`)
const seedHash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }
const pick = (seed, offset = 0) => MOCK_POOL[(seedHash(seed) + offset) % MOCK_POOL.length]

const imgSet = (seed, n) => Array.from({ length: n }, (_, i) => pick(seed || 'x', i * 3 + 1))
const avatar = (seed) => pick(seed || 'a', 7)

const HOUR = 3600 * 1000
const DAY = 24 * HOUR
const NOW = Date.now()

/** 通用好评文案池（按商品特性拼装，保证每个商品都有内容） */
const GOOD_TEXTS = [
  '包装很扎实，冷链到手还是冰的，叶子脆得很。',
  '复购第三次了，家里老人小孩都爱吃，品相稳定。',
  '有检测报告可以扫，买着放心，比菜市场踏实。',
  '煮出来汤色清亮，没有奇怪的药水味，真材实料。',
  '物流快，隔天就到了，闻起来就是自然的味道。',
  '收到就能看出是当天采摘的，切口很新鲜。',
  '扫码能查到留样批号，这个透明度我服气。',
  '份量足，价格比同类实惠，会继续买。',
  '给爸妈买的，说比超市的好太多，没有土腥味。',
  '炖汤特别香，孩子都多喝了一碗。',
]
const MID_TEXTS = [
  '东西不错，就是快递慢了一天，希望商家催一催。',
  '品质可以，但这次的个头比上次小一点点。',
  '味道没得说，包装如果能再环保些就更好了。',
]
const USER_NAMES = [
  '阿元', '小满', '山间清风', '耕读小白', '院里的猫', '菜篮子', '南岭老李',
  '一碗汤', '田园拾光', '食安小分队', '慢慢来', '老陈炖汤', '禾下乘凉',
  '只买好的', '春风十里', '应季而食', '简单的幸福', '稻香',
]

/** 各商品的规格名（与 foods.js 保持一致） */
const SKU_NAMES = {
  f3001: ['标准箱 6 品', '尝鲜箱 3 品'],
  f3002: ['80g 罐装', '160g 礼罐'],
  f3003: ['500g 袋装', '1kg 家庭装'],
  f3004: ['500g / 袋'],
  f3005: ['2.5kg / 箱'],
}

/** 为某个 foodId 生成稳定（确定性）的评价数组 */
export function buildReviews(foodId, count) {
  const h = seedHash(foodId)
  const n = count || 3 + (h % 4) // 3-6 条
  const out = []
  for (let i = 0; i < n; i++) {
    const ih = seedHash(foodId + '#' + i)
    const rating = ih % 10 === 0 ? 4 : 5 // 偶尔 4 星，保持真实
    const texts = rating === 5 ? GOOD_TEXTS : MID_TEXTS
    const text = texts[ih % texts.length]
    const skus = SKU_NAMES[foodId] || ['标准装']
    out.push({
      id: `${foodId}-rv${i + 1}`,
      foodId,
      user: USER_NAMES[(h + i * 5) % USER_NAMES.length],
      avatar: avatar(foodId + 'av' + i),
      rating,
      content: text,
      images: ih % 3 === 0 ? imgSet(foodId + 'img' + i, 2 + (ih % 2)) : [],
      skuName: skus[i % skus.length],
      isTop: i < 2 && ih % 2 === 0,
      createdAt: NOW - (i * 2 + (h % 5) + 1) * DAY - (ih % 12) * HOUR,
    })
  }
  // 精选置顶
  out.sort((a, b) => (b.isTop ? 1 : 0) - (a.isTop ? 1 : 0))
  return out
}

/** 评价汇总统计（好评率 / 平均分 / 各星级分布） */
export function summarizeReviews(list) {
  const total = list.length
  if (!total) return { total: 0, avg: '5.0', goodRate: 100, stars: [0, 0, 0, 0, 0], withImage: 0 }
  const sum = list.reduce((s, r) => s + r.rating, 0)
  const good = list.filter((r) => r.rating >= 4).length
  const stars = [0, 0, 0, 0, 0] // index 0 => 1 星
  list.forEach((r) => { const i = Math.min(5, Math.max(1, r.rating)) - 1; stars[i]++ })
  return {
    total,
    avg: (sum / total).toFixed(1),
    goodRate: Math.round((good / total) * 100),
    stars,
    withImage: list.filter((r) => (r.images || []).length).length,
  }
}
