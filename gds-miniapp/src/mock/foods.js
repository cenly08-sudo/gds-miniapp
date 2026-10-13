/**
 * 健康食材 mock 数据
 * 价格单位：分
 *
 * 字段说明：
 *  - skus: 规格列表（至少一个）。详情页用 skus 选规格；列表页用顶层 price 作展示价（= 最低 SKU 价）。
 *  - reports: 勤邦检测报告数组（信任背书）。cert 字段是 reports[0] 的概要，供列表快速展示「勤邦检测」标。
 *  - isGroup / groupPrice / groupMin: 团购。groupPrice 为拼团价（分）。
 *  - shareRebateRate: 商家自定义让利比例（0-1，0.10 = 10%）。邀请者提成 = rate × 30%。
 *    不设置或为 0 → 分享奖励 = 0（依用户需求）。
 *
 * ⚠️ 真实环境：需灌入「107 种药食同源食材」全量数据（亳州产地 + 勤邦检测报告），此处仅为演示样例。
 */

// 本地占位图池（随包拷贝，模拟器/真机稳定可见；正式接入后替换为自家 CDN）
const MOCK_POOL = Array.from({ length: 40 }, (_, i) => `/static/mock/ph-${String(i + 1).padStart(2, '0')}.jpg`)
const seedHash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }
const img = (seed, w, h) => MOCK_POOL[seedHash(seed) % MOCK_POOL.length]

export default [
  {
    id: 'f3001',
    name: '供港蔬菜礼盒 · 时令六品',
    category: 'gonggang',
    price: 12800,
    originPrice: 16800,
    unit: '箱',
    sales: 1286,
    stock: 200,
    origin: '广东·增城供港基地',
    spec: '6 品 / 箱 · 约 3kg',
    images: [img('food-gg1'), img('food-gg2'), img('food-gg3')],
    tags: ['供港标准', '当日现采', '冷链直发'],
    cert: { org: '勤邦检测', reportNo: 'KB-2026-0813', items: '农残 68 项' },
    reports: [
      { title: '农药残留 68 项', org: '勤邦检测', reportNo: 'KB-2026-0813', date: '2026-08-13', result: '合格', items: '有机磷/有机氯/拟除虫菊酯等 68 项' },
      { title: '重金属与亚硝酸盐', org: '勤邦检测', reportNo: 'KB-2026-0813B', date: '2026-08-13', result: '合格', items: '铅/镉/亚硝酸盐' },
    ],
    skus: [
      { id: 'f3001-s1', name: '标准箱 6 品', price: 12800, stock: 200 },
      { id: 'f3001-s2', name: '尝鲜箱 3 品', price: 6900, stock: 150 },
    ],
    isGroup: true,
    groupPrice: 11800,
    groupMin: 3,
    shareRebateRate: 0.10, // 供港蔬菜礼盒：商家让利 10%，邀请者提成 3%
    desc: '执行供港蔬菜标准，采摘后 6 小时内进入冷链。每一批次留样备检，可追溯至地块。',
  },
  {
    id: 'f3002',
    name: '亳州黄菊（胎菊）',
    category: 'yaoshi',
    price: 3800,
    originPrice: 4900,
    unit: '罐',
    sales: 892,
    stock: 500,
    origin: '安徽·亳州',
    spec: '80g / 罐',
    images: [img('food-juhua1'), img('food-juhua2')],
    tags: ['道地产区', '药食同源', '无硫熏'],
    cert: { org: '勤邦检测', reportNo: 'KB-2026-0722', items: '二氧化硫 / 重金属' },
    reports: [
      { title: '二氧化硫与重金属', org: '勤邦检测', reportNo: 'KB-2026-0722', date: '2026-07-22', result: '合格', items: '二氧化硫/铅/镉/砷/汞' },
    ],
    skus: [
      { id: 'f3002-s1', name: '80g 罐装', price: 3800, stock: 500 },
      { id: 'f3002-s2', name: '160g 礼罐', price: 7200, stock: 300 },
    ],
    isGroup: false,
    desc: '亳州道地胎菊，朵形完整、汤色清亮。药食同源目录品种，日常代茶饮。',
  },
  {
    id: 'f3003',
    name: '亳州白芍片',
    category: 'yaoshi',
    price: 5600,
    originPrice: 6800,
    unit: '袋',
    sales: 431,
    stock: 300,
    origin: '安徽·亳州',
    spec: '250g / 袋',
    images: [img('food-baishao1'), img('food-baishao2')],
    tags: ['道地产区', '药食同源'],
    cert: { org: '勤邦检测', reportNo: 'KB-2026-0715', items: '水分 / 浸出物 / 二氧化硫' },
    reports: [
      { title: '水分/浸出物/二氧化硫', org: '勤邦检测', reportNo: 'KB-2026-0715', date: '2026-07-15', result: '合格', items: '水分/水溶性浸出物/二氧化硫残留' },
    ],
    skus: [
      { id: 'f3003-s1', name: '250g 袋装', price: 5600, stock: 300 },
      { id: 'f3003-s2', name: '500g 家庭装', price: 10800, stock: 180 },
    ],
    isGroup: false,
    desc: '亳州白芍切片，粉性足。药食同源目录品种，煮水、炖汤皆可。',
  },
  {
    id: 'f3004',
    name: '宁夏中宁枸杞',
    category: 'yaoshi',
    price: 4200,
    originPrice: 5200,
    unit: '袋',
    sales: 2103,
    stock: 800,
    origin: '宁夏·中宁',
    spec: '250g / 袋',
    images: [img('food-gouqi1'), img('food-gouqi2')],
    tags: ['头茬果', '药食同源', '无添加'],
    cert: { org: '勤邦检测', reportNo: 'KB-2026-0688', items: '农残 / 二氧化硫' },
    reports: [
      { title: '农残与二氧化硫', org: '勤邦检测', reportNo: 'KB-2026-0688', date: '2026-06-28', result: '合格', items: '有机磷农残/二氧化硫残留' },
    ],
    skus: [
      { id: 'f3004-s1', name: '250g 袋装', price: 4200, stock: 800 },
    ],
    isGroup: true,
    groupPrice: 3900,
    groupMin: 5,
    shareRebateRate: 0.12, // 宁夏枸杞：商家让利 12%，邀请者提成 3.6%
    desc: '中宁头茬枸杞，颗粒饱满，干嚼微甜。药食同源目录品种。',
  },
  {
    id: 'f3005',
    name: '药食同源 · 四季食养礼盒',
    category: 'yaoshi',
    price: 19800,
    originPrice: 25800,
    unit: '盒',
    sales: 356,
    stock: 120,
    origin: '安徽·亳州 / 宁夏·中宁',
    spec: '8 品 / 盒',
    images: [img('food-box1'), img('food-box2'), img('food-box3')],
    tags: ['送礼精选', '全批次检测', '附检测报告'],
    cert: { org: '勤邦检测', reportNo: 'KB-2026-0801', items: '全项抽检' },
    reports: [
      { title: '全项抽检（8 品合并）', org: '勤邦检测', reportNo: 'KB-2026-0801', date: '2026-08-01', result: '合格', items: '农残/重金属/二氧化硫/黄曲霉毒素' },
    ],
    skus: [
      { id: 'f3005-s1', name: '8 品礼盒', price: 19800, stock: 120 },
    ],
    isGroup: true,
    groupPrice: 17800,
    groupMin: 2,
    shareRebateRate: 0.15, // 四季食养礼盒：商家让利 15%（礼盒让利最大），邀请者提成 4.5%
    desc: '含山药、芡实、枸杞、黄菊、红枣、黑芝麻、陈皮、茯苓。每盒附本批次检测报告二维码。',
  },
  {
    id: 'f3006',
    name: '有机小米',
    category: 'grain',
    price: 3200,
    originPrice: 3900,
    unit: '袋',
    sales: 1567,
    stock: 600,
    origin: '内蒙古·赤峰',
    spec: '1kg / 袋',
    images: [img('food-millet1'), img('food-millet2')],
    tags: ['有机认证', '当年新米'],
    cert: { org: '勤邦检测', reportNo: 'KB-2026-0651', items: '农残 / 黄曲霉毒素' },
    reports: [
      { title: '农残与黄曲霉毒素', org: '勤邦检测', reportNo: 'KB-2026-0651', date: '2026-06-21', result: '合格', items: '有机磷农残/黄曲霉毒素 B1' },
    ],
    skus: [
      { id: 'f3006-s1', name: '1kg 袋装', price: 3200, stock: 600 },
      { id: 'f3006-s2', name: '2.5kg 家庭装', price: 7600, stock: 400 },
    ],
    isGroup: false,
    desc: '赤峰有机小米，颗粒金黄。适合煮粥，米油厚。',
  },
  {
    id: 'f3007',
    name: '山东铁棍山药',
    category: 'fresh',
    price: 4800,
    originPrice: 5800,
    unit: '箱',
    sales: 721,
    stock: 260,
    origin: '山东·菏泽',
    spec: '5 斤 / 箱',
    images: [img('food-shanyao1'), img('food-shanyao2')],
    tags: ['药食同源', '垆土种植'],
    cert: { org: '勤邦检测', reportNo: 'KB-2026-0790', items: '农残 / 重金属' },
    reports: [
      { title: '农残与重金属', org: '勤邦检测', reportNo: 'KB-2026-0790', date: '2026-07-30', result: '合格', items: '有机磷农残/铅/镉' },
    ],
    skus: [
      { id: 'f3007-s1', name: '5 斤箱装', price: 4800, stock: 260 },
    ],
    isGroup: false,
    desc: '垆土铁棍山药，粉糯拉丝。药食同源目录品种，蒸煮炖汤皆宜。',
  },
  {
    id: 'f3008',
    name: '五谷杂粮组合装',
    category: 'grain',
    price: 8800,
    originPrice: 10800,
    unit: '箱',
    sales: 634,
    stock: 400,
    origin: '多产区',
    spec: '5 品 / 箱',
    images: [img('food-grain1'), img('food-grain2')],
    tags: ['组合装', '粗粮搭配'],
    cert: { org: '勤邦检测', reportNo: 'KB-2026-0803', items: '农残 / 真菌毒素' },
    reports: [
      { title: '农残与真菌毒素', org: '勤邦检测', reportNo: 'KB-2026-0803', date: '2026-08-03', result: '合格', items: '有机磷农残/黄曲霉毒素 B1' },
    ],
    skus: [
      { id: 'f3008-s1', name: '5 品组合装', price: 8800, stock: 400 },
    ],
    isGroup: true,
    groupPrice: 8200,
    groupMin: 4,
    shareRebateRate: 0.08, // 五谷杂粮组合：商家让利 8%，邀请者提成 2.4%
    desc: '红豆、薏米、黑米、燕麦、糙米，五种粗粮一次配齐。',
  },
]
