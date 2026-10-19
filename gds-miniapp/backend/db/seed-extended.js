/**
 * 扩展 seed：8 条 foods + 9 条 yards + 12 条 posts + 演示 bookings
 * 与 src/mock 数据字段对齐（保证前端切真无感）
 *
 * 独立运行：node db/seed-extended.js
 */
const db = require('./index')

const now = Date.now()
const DAY = 24 * 60 * 60 * 1000
const pic = (s, w = 640, h = 640) => `https://picsum.photos/seed/${s}/${w}/${h}`

console.log('[seed-ext] 开始灌扩展数据...')

/* ============ foods（8 条） ============ */
const foods = [
  { id: 'f3001', name: '供港蔬菜礼盒 · 时令六品', category: 'gonggang', price: 12800, origin_price: 16800, unit: '箱', stock: 200,
    origin: '广东·增城供港基地', spec: '6 品 / 箱 · 约 3kg', cover: pic('food-gg1'),
    images: '["https://picsum.photos/seed/food-gg1/640/640","https://picsum.photos/seed/food-gg2/640/640","https://picsum.photos/seed/food-gg3/640/640"]',
    tags: '["供港标准","当日现采","冷链直发"]',
    cert: '{"org":"勤邦检测","reportNo":"KB-2026-0813","items":"农残 68 项"}',
    reports: '[{"title":"农药残留 68 项","org":"勤邦检测","reportNo":"KB-2026-0813","date":"2026-08-13","result":"合格","items":"有机磷/有机氯/拟除虫菊酯等 68 项"}]',
    skus: '[{"id":"f3001-s1","name":"标准箱 6 品","price":12800,"stock":200},{"id":"f3001-s2","name":"尝鲜箱 3 品","price":6900,"stock":150}]',
    is_group: 1, group_price: 11800, group_min: 3, share_rebate_rate: 0.10,
    desc: '执行供港蔬菜标准，采摘后 6 小时内进入冷链。每一批次留样备检，可追溯至地块。',
    created_by: 'u1000', shop_status: 'open', on_shelf: 1, created_at: now - 30 * DAY,
  },
  { id: 'f3002', name: '亳州黄菊（胎菊）', category: 'yaoshi', price: 3800, origin_price: 4800, unit: '罐', stock: 500,
    origin: '安徽·亳州', spec: '50g 罐装', cover: pic('food-yj1'),
    images: '["https://picsum.photos/seed/food-yj1/640/640"]',
    tags: '["初级农产品","清热","明目"]',
    cert: '{"org":"勤邦检测","reportNo":"KB-2026-0814","items":"二氧化硫/重金属 32 项"}',
    reports: '[]',
    skus: '[{"id":"f3002-s1","name":"50g 罐装","price":3800,"stock":500}]',
    is_group: 0, group_price: 0, group_min: 0, share_rebate_rate: 0,
    desc: '亳州头茬胎菊，花蕾紧实、色金黄。每罐独立密封，保留花中挥发油。',
    created_by: 'u1000', shop_status: 'open', on_shelf: 1, created_at: now - 25 * DAY,
  },
  { id: 'f3003', name: '云南野生菌干（煲汤四件套）', category: 'fresh', price: 9800, origin_price: 11800, unit: '盒', stock: 300,
    origin: '云南·楚雄', spec: '4 包 / 盒', cover: pic('food-jy1'),
    images: '["https://picsum.photos/seed/food-jy1/640/640","https://picsum.photos/seed/food-jy2/640/640"]',
    tags: '["野生","煲汤","高海拔"]',
    cert: '{"org":"勤邦检测","reportNo":"KB-2026-0815","items":"重金属/二氧化硫"}',
    reports: '[]',
    skus: '[{"id":"f3003-s1","name":"4 包 / 盒","price":9800,"stock":300}]',
    is_group: 1, group_price: 8800, group_min: 2, share_rebate_rate: 0,
    desc: '牛肝菌+鸡枞+羊肚菌+松茸菌，切片烘干。每批含检测报告。',
    created_by: 'u1000', shop_status: 'open', on_shelf: 1, created_at: now - 20 * DAY,
  },
  { id: 'f3004', name: '宁夏中宁枸杞（特级）', category: 'yaoshi', price: 4200, origin_price: 5200, unit: '袋', stock: 800,
    origin: '宁夏·中宁', spec: '250g 袋装', cover: pic('food-gq1'),
    images: '["https://picsum.photos/seed/food-gq1/640/640"]',
    tags: '["初级农产品","枸杞","头茬"]',
    cert: '{"org":"勤邦检测","reportNo":"KB-2026-0816","items":"二氧化硫/重金属/农残"}',
    reports: '[]',
    skus: '[{"id":"f3004-s1","name":"250g 袋装","price":4200,"stock":800}]',
    is_group: 1, group_price: 3900, group_min: 5, share_rebate_rate: 0.12,
    desc: '中宁头茬枸杞，颗粒饱满，干嚼微甜。初级农产品目录品种。',
    created_by: 'u1000', shop_status: 'open', on_shelf: 1, created_at: now - 18 * DAY,
  },
  { id: 'f3005', name: '四季食养礼盒（初级农产品八味）', category: 'yaoshi', price: 19800, origin_price: 23800, unit: '盒', stock: 100,
    origin: '亳州', spec: '8 味装', cover: pic('food-lh1'),
    images: '["https://picsum.photos/seed/food-lh1/640/640"]',
    tags: '["初级农产品","礼盒","四季"]',
    cert: '{"org":"勤邦检测","reportNo":"KB-2026-0817","items":"全项检测 56 项"}',
    reports: '[]',
    skus: '[{"id":"f3005-s1","name":"8 味装","price":19800,"stock":100}]',
    is_group: 1, group_price: 17800, group_min: 2, share_rebate_rate: 0.15,
    desc: '含山药、芡实、枸杞、黄菊、红枣、黑芝麻、陈皮、茯苓。每盒附本批次检测报告二维码。',
    created_by: 'u1000', shop_status: 'open', on_shelf: 1, created_at: now - 15 * DAY,
  },
  { id: 'f3006', name: '土鸡蛋（散养）', category: 'fresh', price: 6800, origin_price: 7800, unit: '盒', stock: 500,
    origin: '湖北·恩施', spec: '30 枚 / 盒', cover: pic('food-jd1'),
    images: '["https://picsum.photos/seed/food-jd1/640/640"]',
    tags: '["土鸡蛋","散养","富硒"]',
    cert: '{"org":"勤邦检测","reportNo":"KB-2026-0818","items":"抗生素/沙门氏菌"}',
    reports: '[]',
    skus: '[{"id":"f3006-s1","name":"30 枚 / 盒","price":6800,"stock":500}]',
    is_group: 0, group_price: 0, group_min: 0, share_rebate_rate: 0,
    desc: '湖北恩施散养土鸡蛋，富硒土壤，每盒 30 枚。',
    created_by: 'u1000', shop_status: 'open', on_shelf: 1, created_at: now - 10 * DAY,
  },
  { id: 'f3007', name: '新会陈皮（五年）', category: 'yaoshi', price: 8800, origin_price: 10800, unit: '罐', stock: 200,
    origin: '广东·江门新会', spec: '100g 罐装', cover: pic('food-cp1'),
    images: '["https://picsum.photos/seed/food-cp1/640/640"]',
    tags: '["陈皮","初级农产品","五年"]',
    cert: '{"org":"勤邦检测","reportNo":"KB-2026-0819","items":"二氧化硫/重金属/农药残留"}',
    reports: '[]',
    skus: '[{"id":"f3007-s1","name":"100g 罐装","price":8800,"stock":200}]',
    is_group: 0, group_price: 0, group_min: 0, share_rebate_rate: 0,
    desc: '新会核心产区五年陈皮，油室饱满，香气醇厚。',
    created_by: 'u1000', shop_status: 'open', on_shelf: 1, created_at: now - 8 * DAY,
  },
  { id: 'f3008', name: '生态稻花香米（当季新米）', category: 'grain', price: 8800, origin_price: 9800, unit: '袋', stock: 300,
    origin: '黑龙江·五常', spec: '5kg 袋装', cover: pic('food-rice'),
    images: '["https://picsum.photos/seed/food-rice/640/640"]',
    tags: '["稻花香","新米","五常"]',
    cert: '{"org":"勤邦检测","reportNo":"KB-2026-0820","items":"重金属/农药残留/黄曲霉毒素"}',
    reports: '[]',
    skus: '[{"id":"f3008-s1","name":"5kg 袋装","price":8800,"stock":300}]',
    is_group: 1, group_price: 8200, group_min: 3, share_rebate_rate: 0.08,
    desc: '五常稻花香 2 号，米香浓郁、口感软糯。当季新米。',
    created_by: 'u1000', shop_status: 'open', on_shelf: 1, created_at: now - 5 * DAY,
  },
]

db.prepare(`DELETE FROM foods`).run()
for (const f of foods) {
  db.prepare(`INSERT OR REPLACE INTO foods (
    id, name, category, price, origin_price, unit, stock, origin, spec, cover, images,
    tags, cert, reports, skus, is_group, group_price, group_min, share_rebate_rate, desc,
    created_by, shop_status, on_shelf, created_at
  ) VALUES (
    @id, @name, @category, @price, @origin_price, @unit, @stock, @origin, @spec, @cover, @images,
    @tags, @cert, @reports, @skus, @is_group, @group_price, @group_min, @share_rebate_rate, @desc,
    @created_by, @shop_status, @on_shelf, @created_at
  )`).run(f)
}
console.log(`[seed-ext] foods ${foods.length} 条`)

/* ============ yards（9 条） ============ */
const yards = [
  { id: 'y4001', name: '婺源山居小院', type: 'country', city: '江西·上饶', area: '婺源县',
    cover: pic('yard-y4001-1'),
    images: JSON.stringify(Array.from({ length: 9 }, (_, i) => pic(`yard-y4001-${i + 1}`))),
    tags: '["山居","油菜花","徽派"]',
    price_week: 580000, price_month: 1980000, price_year: 19800000,
    owner_type: '院主', owner_id: 'u1000',
    copy: '徽派老宅改建，院子里有柿子树和石板路。',
    bgm: '', on_shelf: 1, available: 1, created_at: now - 30 * DAY,
  },
  { id: 'y4002', name: '莫干山·竹溪别墅', type: 'villa', city: '浙江·湖州', area: '莫干山',
    cover: pic('yard-y4002-1'),
    images: JSON.stringify(Array.from({ length: 9 }, (_, i) => pic(`yard-y4002-${i + 1}`))),
    tags: '["别墅","竹林","高端"]',
    price_week: 1280000, price_month: 4500000, price_year: 45000000,
    owner_type: '房主', owner_id: 'u1000',
    copy: '整栋竹溪别墅，私家泳池+茶室，适合家庭/小型团建。',
    bgm: '', on_shelf: 1, available: 1, created_at: now - 28 * DAY,
  },
  { id: 'y4003', name: '大理·苍洱书院', type: 'academy', city: '云南·大理', area: '古城',
    cover: pic('yard-y4003-1'),
    images: JSON.stringify(Array.from({ length: 9 }, (_, i) => pic(`yard-y4003-${i + 1}`))),
    tags: '["书院","国学","苍洱"]',
    price_week: 880000, price_month: 2980000, price_year: 29800000,
    owner_type: '书院', owner_id: 'u1000',
    copy: '三进院落，可办小型国学营、读书会。',
    bgm: '', on_shelf: 1, available: 1, created_at: now - 25 * DAY,
  },
  { id: 'y4004', name: '增城·耕读小院（总部）', type: 'country', city: '广东·广州', area: '增城',
    cover: pic('yard-y4004-1'),
    images: JSON.stringify(Array.from({ length: 9 }, (_, i) => pic(`yard-y4004-${i + 1}`))),
    tags: '["总部","耕读","示范"]',
    price_week: 380000, price_month: 1280000, price_year: 12800000,
    owner_type: '院主', owner_id: 'u1000',
    copy: '耕读社总部小院，可参观、可日租、可会员活动。',
    bgm: '', on_shelf: 1, available: 1, created_at: now - 22 * DAY,
  },
  { id: 'y4005', name: '黄山·宏村南湖别院', type: 'country', city: '安徽·黄山', area: '宏村',
    cover: pic('yard-y4005-1'),
    images: JSON.stringify(Array.from({ length: 9 }, (_, i) => pic(`yard-y4005-${i + 1}`))),
    tags: '["徽派","南湖","古村"]',
    price_week: 480000, price_month: 1680000, price_year: 16800000,
    owner_type: '院主', owner_id: 'u1000',
    copy: '推开窗就是南湖，月沼就在巷尾。',
    bgm: '', on_shelf: 1, available: 1, created_at: now - 20 * DAY,
  },
  { id: 'y4006', name: '上海·崇明生态别墅', type: 'villa', city: '上海', area: '崇明岛',
    cover: pic('yard-y4006-1'),
    images: JSON.stringify(Array.from({ length: 9 }, (_, i) => pic(`yard-y4006-${i + 1}`))),
    tags: '["别墅","生态","稻田"]',
    price_week: 980000, price_month: 3480000, price_year: 34800000,
    owner_type: '房主', owner_id: 'u1000',
    copy: '稻田边的独栋别墅，带私家菜园。',
    bgm: '', on_shelf: 1, available: 1, created_at: now - 18 * DAY,
  },
  { id: 'y4007', name: '武夷山·岩茶书院', type: 'academy', city: '福建·南平', area: '武夷山',
    cover: pic('yard-y4007-1'),
    images: JSON.stringify(Array.from({ length: 9 }, (_, i) => pic(`yard-y4007-${i + 1}`))),
    tags: '["书院","茶","武夷"]',
    price_week: 680000, price_month: 2380000, price_year: 23800000,
    owner_type: '书院', owner_id: 'u1000',
    copy: '三坑两涧的岩茶源头，可定制茶旅。',
    bgm: '', on_shelf: 1, available: 1, created_at: now - 15 * DAY,
  },
  { id: 'y4008', name: '苏州·平江路闲置老宅', type: 'idle', city: '江苏·苏州', area: '平江路',
    cover: pic('yard-y4008-1'),
    images: JSON.stringify(Array.from({ length: 9 }, (_, i) => pic(`yard-y4008-${i + 1}`))),
    tags: '["闲置","老宅","改造"]',
    price_week: 280000, price_month: 980000, price_year: 9800000,
    owner_type: '院主', owner_id: 'u1000',
    copy: '老宅待改造，可长租做社区文化空间。',
    bgm: '', on_shelf: 1, available: 1, created_at: now - 10 * DAY,
  },
  { id: 'y4009', name: '杭州·西湖分院', type: 'academy', city: '浙江·杭州', area: '西湖',
    cover: pic('yard-y4009-1'),
    images: JSON.stringify(Array.from({ length: 9 }, (_, i) => pic(`yard-y4009-${i + 1}`))),
    tags: '["分院","西湖","书院"]',
    price_week: 780000, price_month: 2680000, price_year: 26800000,
    owner_type: '书院', owner_id: 'u1000',
    copy: '西湖边耕读社分院，文化活动基地。',
    bgm: '', on_shelf: 1, available: 1, created_at: now - 5 * DAY,
  },
]

db.prepare(`DELETE FROM yards`).run()
for (const y of yards) {
  db.prepare(`INSERT OR REPLACE INTO yards (
    id, name, type, city, area, cover, images, tags, price_week, price_month, price_year,
    owner_type, owner_id, copy, bgm, on_shelf, available, created_at
  ) VALUES (
    @id, @name, @type, @city, @area, @cover, @images, @tags, @price_week, @price_month, @price_year,
    @owner_type, @owner_id, @copy, @bgm, @on_shelf, @available, @created_at
  )`).run(y)
}
console.log(`[seed-ext] yards ${yards.length} 条`)

/* ============ posts（12 条，含 1 条 authorId=u1000 = 自己，方便"我的"页） ============ */
const posts = [
  { id: 'p1001', user_id: 'u2001', author_name: '阿禾', author_avatar: pic('ahe', 120, 120),
    title: '山居的清晨，先扫院子再读书', topic_key: 'tianyuan',
    content: '五点半醒了，天刚亮。先把院子扫一遍，落叶堆在柿子树下。煮一壶粗茶，就着晨光读了几页书。\n耕读的日子不赶，慢就是快。',
    images: JSON.stringify([pic('gds-a1'), pic('gds-a2'), pic('gds-a3')]),
    music_url: '', music_source: 'none', music_copyright_promise: 0,
    likes: 128, shares: 41, views: 960, comments: 23, status: 'approved',
    is_top: 0, linked_goods_id: 'f3002', linked_yard_id: '', created_at: now - 2 * 3600000,
  },
  { id: 'p1002', user_id: 'u2002', author_name: '老周种田', author_avatar: pic('zhou', 120, 120),
    title: '今年第一茬稻子开镰了', topic_key: 'laodong',
    content: '晒了三天，谷粒咬起来嘎嘣脆。今年雨水足，亩产比去年高。\n说句实在话，种地这件事，AI 帮不上忙，得靠天、靠手、靠耐心。',
    images: JSON.stringify([pic('gds-b1'), pic('gds-b2')]),
    music_url: '', music_source: 'none', music_copyright_promise: 0,
    likes: 342, shares: 120, views: 3200, comments: 88, status: 'approved',
    is_top: 0, linked_goods_id: '', linked_yard_id: 'y4001', created_at: now - 9 * 3600000,
  },
  { id: 'p1003', user_id: 'u2003', author_name: '沁园食记', author_avatar: pic('qinyuan', 120, 120),
    title: '107 种初级农产品，普通人该怎么选？', topic_key: 'jiankang',
    content: '别一上来就买一堆。先看体质：怕冷的少碰凉性，容易上火的少碰温热。\n我自己常备的是山药、芡实、枸杞、陈皮这四样，煮粥炖汤都百搭。',
    images: JSON.stringify([pic('gds-c1'), pic('gds-c2'), pic('gds-c3'), pic('gds-c4')]),
    music_url: '', music_source: 'none', music_copyright_promise: 0,
    likes: 76, shares: 12, views: 880, comments: 34, status: 'approved',
    is_top: 0, linked_goods_id: 'f3005', linked_yard_id: '', created_at: now - 1 * DAY,
  },
  { id: 'p1004', user_id: 'u2004', author_name: '山里阿亮', author_avatar: pic('aliang', 120, 120),
    title: '守着一座山，不如守着一亩田', topic_key: 'tianyuan',
    content: '城里人想着往山里跑，山里人想着进城。\n我哪儿也不去，就在自家地里种点东西，孩子放学能直接吃到。',
    images: JSON.stringify([pic('gds-d1')]),
    music_url: '', music_source: 'none', music_copyright_promise: 0,
    likes: 56, shares: 4, views: 230, comments: 18, status: 'approved',
    is_top: 0, linked_goods_id: '', linked_yard_id: 'y4003', created_at: now - 1.5 * DAY,
  },
  { id: 'p1005', user_id: 'u2005', author_name: '茶山老何', author_avatar: pic('laohe', 120, 120),
    title: '武夷岩茶，从采摘到焙火要多久？', topic_key: 'shian',
    content: '三坑两涧的茶青，采回来先晒青，再摇青、炒青、揉捻、焙火。\n整个流程少则 20 天，多则一个月。做茶急不得。',
    images: JSON.stringify([pic('gds-e1'), pic('gds-e2')]),
    music_url: '', music_source: 'none', music_copyright_promise: 0,
    likes: 89, shares: 22, views: 540, comments: 41, status: 'approved',
    is_top: 0, linked_goods_id: '', linked_yard_id: 'y4007', created_at: now - 2 * DAY,
  },
  { id: 'p1006', user_id: 'u1000', author_name: '大卫哥哥', author_avatar: pic('me', 120, 120),
    title: '耕读社·瓦尔登湖', topic_key: 'gengdu',
    content: '今天把《瓦尔登湖》翻完了。\n梭罗在湖边住了两年两个月，记录下了最简单也最深刻的生活。\n我们做耕读社，也是想让大家找到自己的"瓦尔登湖"——\n不必远行，就在自家庭院里、在阳台上、在厨房里。',
    images: JSON.stringify([pic('gds-f1'), pic('gds-f2'), pic('gds-f3')]),
    music_url: '', music_source: 'none', music_copyright_promise: 0,
    likes: 12, shares: 1, views: 88, comments: 5, status: 'approved',
    is_top: 0, linked_goods_id: 'f3005', linked_yard_id: 'y4004', created_at: now - 4 * 3600000,
  },
  { id: 'p1007', user_id: 'u2006', author_name: '湖畔老孟', author_avatar: pic('lm', 120, 120),
    title: '用一壶黄酒，度过整个秋天的夜晚', topic_key: 'jiankang',
    content: '秋夜渐凉，温一壶黄酒，加几颗红枣。\n小酌慢饮，比什么饮料都踏实。',
    images: JSON.stringify([pic('gds-g1')]),
    music_url: '', music_source: 'none', music_copyright_promise: 0,
    likes: 156, shares: 32, views: 1500, comments: 67, status: 'approved',
    is_top: 0, linked_goods_id: 'f3005', linked_yard_id: '', created_at: now - 3 * DAY,
  },
  { id: 'p1008', user_id: 'u2007', author_name: '南山下', author_avatar: pic('nanshan', 120, 120),
    title: '院子里的柿子熟了', topic_key: 'laodong',
    content: '院子里那棵老柿子树，今年挂果多。\n剪了几枝分给邻居，剩下的晾成柿饼。',
    images: JSON.stringify([pic('gds-h1'), pic('gds-h2')]),
    music_url: '', music_source: 'none', music_copyright_promise: 0,
    likes: 234, shares: 67, views: 2100, comments: 92, status: 'approved',
    is_top: 0, linked_goods_id: '', linked_yard_id: 'y4001', created_at: now - 4 * DAY,
  },
  { id: 'p1009', user_id: 'u2008', author_name: '墨小婷', author_avatar: pic('mtx', 120, 120),
    title: '本周 AI 资讯汇总（10 月 9 日）', topic_key: 'shian',
    content: '【本周速览】\n1. 微信 AI 生态上线「开发模式」内测\n2. Anthropic Claude 4.7 Sonnet 发布\n3. OpenAI o3-pro 模型开放 API\n4. 国内混元 2.0 Thinking 降价 50%',
    images: JSON.stringify([]),
    music_url: '', music_source: 'none', music_copyright_promise: 0,
    likes: 45, shares: 8, views: 380, comments: 12, status: 'approved',
    is_top: 0, linked_goods_id: '', linked_yard_id: '', created_at: now - 5 * DAY,
  },
  { id: 'p1010', user_id: 'u2009', author_name: '陈医生', author_avatar: pic('drchen', 120, 120),
    title: '老人小孩吃坚果，每天多少合适？', topic_key: 'jiankang',
    content: '坚果富含不饱和脂肪酸，但热量高。\n建议：成人 25-35g/天，老人 15-20g/天，3 岁以上儿童 10-15g/天。',
    images: JSON.stringify([pic('gds-i1')]),
    music_url: '', music_source: 'none', music_copyright_promise: 0,
    likes: 167, shares: 89, views: 2400, comments: 113, status: 'approved',
    is_top: 0, linked_goods_id: '', linked_yard_id: '', created_at: now - 6 * DAY,
  },
  { id: 'p1011', user_id: 'u2010', author_name: '云深不知处', author_avatar: pic('ys', 120, 120),
    title: '三件事，治愈了我一整年的焦虑', topic_key: 'gengdu',
    content: '1. 每天读 30 页书\n2. 每周爬山一次\n3. 每月去一次菜市场\n就这么简单，但做到了，焦虑自己会走。',
    images: JSON.stringify([pic('gds-j1')]),
    music_url: '', music_source: 'none', music_copyright_promise: 0,
    likes: 432, shares: 198, views: 5600, comments: 234, status: 'approved',
    is_top: 0, linked_goods_id: '', linked_yard_id: '', created_at: now - 7 * DAY,
  },
  { id: 'p1012', user_id: 'u2011', author_name: '徽州老张', author_avatar: pic('zhang', 120, 120),
    title: '宏村的清晨，下了一场薄雾', topic_key: 'tianyuan',
    content: '清晨推开窗，整个村子像泡在牛奶里。\n月沼边的老樟树若隐若现，南湖上飘着几只鸭子。',
    images: JSON.stringify([pic('gds-k1'), pic('gds-k2')]),
    music_url: '', music_source: 'none', music_copyright_promise: 0,
    likes: 198, shares: 56, views: 1800, comments: 78, status: 'approved',
    is_top: 0, linked_goods_id: '', linked_yard_id: 'y4005', created_at: now - 8 * DAY,
  },
]

db.prepare(`DELETE FROM posts`).run()
for (const p of posts) {
  db.prepare(`INSERT OR REPLACE INTO posts (
    id, user_id, author_name, author_avatar, title, content, topic_key,
    images, music_url, music_source, music_copyright_promise,
    likes, shares, views, comments, status, is_top, linked_goods_id, linked_yard_id, created_at
  ) VALUES (
    @id, @user_id, @author_name, @author_avatar, @title, @content, @topic_key,
    @images, @music_url, @music_source, @music_copyright_promise,
    @likes, @shares, @views, @comments, @status, @is_top, @linked_goods_id, @linked_yard_id, @created_at
  )`).run(p)
}
console.log(`[seed-ext] posts ${posts.length} 条`)

/* ============ bookings（演示 2 条：自己的） ============ */
const bookings = [
  { id: 'b9001', yard_id: 'y4004', yard_name: '增城·耕读小院（总部）', cover: pic('yard-y4004-1'),
    owner_id: 'u1000', period: 'month', start_date: '2026-10-15', months: 1,
    guest_name: '大卫哥哥', guest_phone: '13800138000', remark: '希望有晨读角',
    amount: 1280000, status: 'confirmed', created_at: now - 2 * DAY,
  },
  { id: 'b9002', yard_id: 'y4003', yard_name: '大理·苍洱书院', cover: pic('yard-y4003-1'),
    owner_id: 'u1000', period: 'week', start_date: '2026-11-05', months: 1,
    guest_name: '大卫哥哥', guest_phone: '13800138000', remark: '4 人小聚',
    amount: 880000, status: 'pending', created_at: now - 1 * DAY,
  },
]

db.prepare(`DELETE FROM bookings`).run()
for (const b of bookings) {
  db.prepare(`INSERT OR REPLACE INTO bookings (
    id, yard_id, yard_name, cover, owner_id, period, start_date, months,
    guest_name, guest_phone, remark, amount, status, created_at
  ) VALUES (
    @id, @yard_id, @yard_name, @cover, @owner_id, @period, @start_date, @months,
    @guest_name, @guest_phone, @remark, @amount, @status, @created_at
  )`).run(b)
}
console.log(`[seed-ext] bookings ${bookings.length} 条`)

/* ============ 顺手补 4 个 user（u2001-u2011 让 author 看起来完整） ============ */
const extraUsers = [
  { id: 'u2001', openid: 'u2001', username: 'ahe', role: 'member', nickname: '阿禾', avatar: pic('ahe', 200, 200), level: '会员', level_name: '耕读会员', created_at: now - 100 * DAY },
  { id: 'u2002', openid: 'u2002', username: 'zhou', role: 'owner', nickname: '老周种田', avatar: pic('zhou', 200, 200), level: '管理员', level_name: '管理员', created_at: now - 200 * DAY },
  { id: 'u2003', openid: 'u2003', username: 'qinyuan', role: 'member', nickname: '沁园食记', avatar: pic('qinyuan', 200, 200), level: '会员', level_name: '耕读会员', created_at: now - 80 * DAY },
  { id: 'u2004', openid: 'u2004', username: 'aliang', role: 'member', nickname: '山里阿亮', avatar: pic('aliang', 200, 200), level: '会员', level_name: '耕读会员', created_at: now - 50 * DAY },
  { id: 'u2005', openid: 'u2005', username: 'laohe', role: 'owner', nickname: '茶山老何', avatar: pic('laohe', 200, 200), level: '管理员', level_name: '社长', created_at: now - 150 * DAY },
  { id: 'u2006', openid: 'u2006', username: 'lm', role: 'member', nickname: '湖畔老孟', avatar: pic('lm', 200, 200), level: '会员', level_name: '耕读会员', created_at: now - 60 * DAY },
  { id: 'u2007', openid: 'u2007', username: 'nanshan', role: 'member', nickname: '南山下', avatar: pic('nanshan', 200, 200), level: '会员', level_name: '耕读会员', created_at: now - 70 * DAY },
  { id: 'u2008', openid: 'u2008', username: 'mtx', role: 'owner', nickname: '墨小婷', avatar: pic('mtx', 200, 200), level: '会员', level_name: '社长', created_at: now - 40 * DAY },
  { id: 'u2009', openid: 'u2009', username: 'drchen', role: 'member', nickname: '陈医生', avatar: pic('drchen', 200, 200), level: '会员', level_name: '耕读会员', created_at: now - 90 * DAY },
  { id: 'u2010', openid: 'u2010', username: 'ys', role: 'member', nickname: '云深不知处', avatar: pic('ys', 200, 200), level: '会员', level_name: '耕读会员', created_at: now - 30 * DAY },
  { id: 'u2011', openid: 'u2011', username: 'zhang', role: 'owner', nickname: '徽州老张', avatar: pic('zhang', 200, 200), level: '会员', level_name: '社长', created_at: now - 110 * DAY },
]
for (const u of extraUsers) {
  // ⚠️ users.invite_code 是 UNIQUE：这里必须每人一个不同的邀请码。
  //    之前统一传 ''，导致 INSERT OR IGNORE 从第 2 个起全部被静默跳过 ——
  //    结果只有 u2001 真的进了用户表，其它作者查不到、访客空间直接 404。
  db.prepare(`INSERT OR IGNORE INTO users (
    id, openid, username, nickname, avatar, role, level, level_name,
    invite_code, wallet_pending, wallet_total, wallet_withdrawn, banned, created_at, updated_at
  ) VALUES (
    @id, @openid, @username, @nickname, @avatar, @role, @level, @level_name,
    @invite_code, 0, 0, 0, 0, @created_at, @created_at
  )`).run({ ...u, invite_code: 'GD-' + u.id.slice(1).toUpperCase() })
}
console.log(`[seed-ext] extra users ${extraUsers.length} 条`)

console.log('\n[seed-ext] ✅ 全部就绪')
if (require.main === module) process.exit(0)