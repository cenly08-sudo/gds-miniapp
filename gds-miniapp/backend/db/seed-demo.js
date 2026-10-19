/**
 * 测试期演示种子（2026-10-16 追加）
 * ------------------------------------------------------------------
 * 背景：只跑 db/seed + db/seed-extended 时，帖子 12 条（其中只有 1 条是本人的）、
 *      食材 8 条、「我的帖子」接口还不存在 —— 测试阶段页面看起来是空的。
 *
 * 本文件补齐三样（与 src/mock 的测试期内容一一对应）：
 *   1) 帖子：18 条，其中 12 条作者是 u1000（大卫哥哥）—— 直接喂「我的空间 · 我的帖子」；
 *      6 条挂 linked_yard_id，即「院子贴」（p2001–p2004、p2006、p2005→y4010）。
 *   2) 小院：1 个「亳州药圃小院」（y4010），给初级农产品那条院子贴一个真实落点。
 *   3) 食材：23 条 —— 初级农产品 12 条 + 供港食品 4 条 + 时令生鲜 4 条 + 五谷杂粮 3 条。
 *   4) 图片一律用前端随包分发的本地图（/static/...），离线也不会白图。
 *
 * 独立运行：node db/seed-demo.js
 * 被 db/init.js 串起来跑：npm run db:reset
 *
 * 幂等：全部 INSERT OR REPLACE，不 DELETE —— 不会清掉 seed-extended 的数据。
 */
const db = require('./index')

const now = Date.now()
const HOUR = 3600 * 1000
const DAY = 24 * HOUR
/** 本地占位图（随前端包分发，离线可见） */
const ph = (n) => `/static/mock/ph-${String(n).padStart(2, '0')}.jpg`
const P = (name) => `/static/posts/${name}.jpg`

console.log('[seed-demo] 开始灌测试期演示数据...')

/* ============================================================
 * 一、帖子 18 条
 *  p2001–p2012 = u1000（大卫哥哥）本人 → 我的帖子
 *    其中 p2001–p2006 挂院子 → 院子贴
 *  p2013–p2018 = 其他社员
 * ============================================================ */
const posts = [
  {
    id: 'p2001', user_id: 'u1000', author_name: '大卫哥哥', author_avatar: ph(7),
    title: '增城小院翻第一遍地，手上磨出个茧', topic_key: 'tianyuan',
    content: '院子荒了两年，草根缠成一坨。今天先把第一垄翻出来，深翻 25 厘米，草根过筛留着沤肥。\n土是黏黏的红壤，掺了两筐腐熟谷壳和一把石灰，透气多了。\n这一垄准备种芥菜和萝卜，冬至前能吃上。',
    images: JSON.stringify([P('garden-beds'), P('garden-onion'), P('garden-water')]),
    likes: 86, shares: 6, views: 642, comments: 14, linked_goods_id: '', linked_yard_id: 'y4004',
    created_at: now - 3 * HOUR,
  },
  {
    id: 'p2002', user_id: 'u1000', author_name: '大卫哥哥', author_avatar: ph(7),
    title: '从化分院住了三晚，把手机放下了', topic_key: 'gengdu',
    content: '说是去分院，其实是去戒手机。信号一般，反而清净。\n早上六点起，扫院子、烧水、看书，一天只做三件事。\n第三晚躺下的时候，发现自己很久没这么早睡过了。',
    images: JSON.stringify([P('yard-lantern'), P('yard-pond'), P('yard-classic')]),
    likes: 132, shares: 11, views: 1180, comments: 21, linked_goods_id: '', linked_yard_id: 'y4004',
    created_at: now - 20 * HOUR,
  },
  {
    id: 'p2003', user_id: 'u1000', author_name: '大卫哥哥', author_avatar: ph(7),
    title: '紫阳书院的两天：上午讲学，下午种菜', topic_key: 'gengdu',
    content: '书院的节奏很妙——上午讲学，讲的是《四时读书乐》；下午下地，种的是冬天的白菜。\n讲完就干，干完就吃，吃完接着聊。学问没有悬在半空。\n临走带了一小袋书院自己晒的干菜，比什么伴手礼都实在。',
    images: JSON.stringify([P('yard-classic'), P('yard-bamboo'), P('yard-lantern')]),
    likes: 108, shares: 9, views: 926, comments: 17, linked_goods_id: '', linked_yard_id: 'y4003',
    created_at: now - 2 * DAY,
  },
  {
    id: 'p2004', user_id: 'u1000', author_name: '大卫哥哥', author_avatar: ph(7),
    title: '苍山脚下的清晨，比闹钟好用', topic_key: 'tianyuan',
    content: '六点不到，光先过来，从苍山顶上一路铺到院子里。\n不用定闹钟，鸟叫就够了。煮一壶水，坐着看云动。\n在这里住久了会明白，所谓"慢生活"不是躺平，是把注意力从屏幕搬回到天光上。',
    images: JSON.stringify([P('yard-village'), P('yard-pond')]),
    likes: 165, shares: 13, views: 1520, comments: 24, linked_goods_id: '', linked_yard_id: 'y4003',
    created_at: now - 3 * DAY,
  },
  {
    id: 'p2005', user_id: 'u1000', author_name: '大卫哥哥', author_avatar: ph(7),
    title: '亳州药圃小院：第一次分清白芍和赤芍', topic_key: 'jiankang',
    content: '在小院跟着老师傅认了两天药材，最直接的收获是把白芍和赤芍分开了——一个偏养血，一个偏清热，切片颜色也不一样。\n顺便见识了药材仓储：控温控湿、防虫熏蒸都有记录，不是网上说的"随便堆"。\n初级农产品的门槛，一半在选，一半在存。',
    images: JSON.stringify([P('herb-herbs'), P('herb-oriental'), P('herb-honey')]),
    likes: 94, shares: 8, views: 780, comments: 19, linked_goods_id: 'f3003', linked_yard_id: 'y4010',
    created_at: now - 4 * DAY,
  },
  {
    id: 'p2006', user_id: 'u1000', author_name: '大卫哥哥', author_avatar: ph(7),
    title: '莫干山竹林院，砍了半亩竹子的下午', topic_key: 'laodong',
    content: '竹林要过密才长得直，砍下来的老竹正好做篱笆和菜架。\n一个下午砍、拖、码，腰是真酸，但院子通气了，走进去风都不一样。\n顺手把笋壳收了一筐，回去沤肥。山里没有废物。',
    images: JSON.stringify([P('yard-bamboo'), P('yard-bamboo2')]),
    likes: 76, shares: 5, views: 530, comments: 11, linked_goods_id: '', linked_yard_id: 'y4002',
    created_at: now - 5 * DAY,
  },
  {
    id: 'p2007', user_id: 'u1000', author_name: '大卫哥哥', author_avatar: ph(7),
    title: '一张快检报告，先看这三行', topic_key: 'shian',
    content: '很多人拿到检测报告只看"合格"两个字。其实先看三行更实用：\n一、样品名称和批次——对不对得上你买的这批；\n二、检测项目——农残 68 项和 5 项，不是一回事；\n三、结论栏的"限量值"——检出值低于限量值才叫合格，不是"零检出"。\n"未检出"和"合格"中间，差着整个检测方法。',
    images: JSON.stringify([P('field-farm'), P('grain-seeds'), P('grain-millet')]),
    likes: 187, shares: 41, views: 2140, comments: 32, linked_goods_id: 'f3001', linked_yard_id: '',
    created_at: now - 26 * HOUR,
  },
  {
    id: 'p2008', user_id: 'u1000', author_name: '大卫哥哥', author_avatar: ph(7),
    title: '初级农产品不是药，第一件事是把量吃对', topic_key: 'jiankang',
    content: '后台被问最多的问题："这个能治什么？"\n我的回答一直是：初级农产品是食材，不是药，别指望它治病；能做的是把日常饮食调顺。\n第一件事是量。黄芪一天 5–10 克足够，起步 5 克；连着喝两周停三五天。\n第二件事是体质。怕冷和容易上火的人，同一样东西的吃法完全相反。\n有慢性病、在服药的，先问医生。',
    images: JSON.stringify([P('herb-herbs'), P('herb-goji')]),
    likes: 143, shares: 22, views: 1660, comments: 27, linked_goods_id: 'f3005', linked_yard_id: '',
    created_at: now - 30 * HOUR,
  },
  {
    id: 'p2009', user_id: 'u1000', author_name: '大卫哥哥', author_avatar: ph(7),
    title: '做食安这两年，我最怕的一句客套话', topic_key: 'shian',
    content: '最怕听到："我们这东西绝对没问题，不用检。"\n九年义务教育教会我一件事：没有数据的话，都是情绪。\n合格的底气不是"我保证"，是"这一批、这几项、这个机构、这个报告号"。\n所以我们的东西每一批都留样，报告随货可查。麻烦，但踏实。',
    images: JSON.stringify([P('field-rice')]),
    likes: 121, shares: 18, views: 1320, comments: 25, linked_goods_id: '', linked_yard_id: '',
    created_at: now - 34 * HOUR,
  },
  {
    id: 'p2010', user_id: 'u1000', author_name: '大卫哥哥', author_avatar: ph(7),
    title: '自己种的菜要不要检？我的答案是要', topic_key: 'laodong',
    content: '自家阳台种的菜也要检？要的，图个心里有数。\n用的是酶抑制率快检卡，掐了三片叶子，剪碎、浸提、滴卡，15 分钟出结果。\n结果是阴性。不是为了证明什么，是想把"检测"这件事做得跟洗菜一样日常。',
    images: JSON.stringify([P('garden-lettuce'), P('garden-beds')]),
    likes: 98, shares: 7, views: 720, comments: 16, linked_goods_id: '', linked_yard_id: '',
    created_at: now - 2 * DAY - 5 * HOUR,
  },
  {
    id: 'p2011', user_id: 'u1000', author_name: '大卫哥哥', author_avatar: ph(7),
    title: '供港标准严在哪？用两个数字说完', topic_key: 'shian',
    content: '同样是毒死蜱，供港执行香港《食物内除害剂残余规例》，不少项目限量比内地国标收紧 2–5 倍。\n举例：供港 ≤ 0.01mg/kg，国标 ≤ 0.05mg/kg。\n再加三条：备案地块先做土壤和水本底检测、批批检测留样、全程 0–4℃ 冷链不脱链。\n"同线同标同质"不是口号，是这几条堆出来的。',
    images: JSON.stringify([P('field-terrace'), P('field-farm'), P('food-soup')]),
    likes: 176, shares: 36, views: 1980, comments: 29, linked_goods_id: 'f3001', linked_yard_id: '',
    created_at: now - 2 * DAY - 9 * HOUR,
  },
  {
    id: 'p2012', user_id: 'u1000', author_name: '大卫哥哥', author_avatar: ph(7),
    title: '中宁枸杞我自己留了两袋，说说怎么吃', topic_key: 'jiankang',
    content: '头茬果颗粒饱满，干嚼微甜，不齁。\n我的吃法很朴素：早上泡水 10 粒左右，水温不要滚开，80℃ 就够，泡两遍后把枸杞一起吃掉。\n煲汤、煮粥也能放，但别久煮，最后五分钟下。\n一天 10–15 克比较合适，多吃也没用——枸杞不是糖，热量实打实。',
    images: JSON.stringify([P('herb-goji'), P('herb-goji-tea')]),
    likes: 134, shares: 15, views: 1420, comments: 23, linked_goods_id: 'f3004', linked_yard_id: '',
    created_at: now - 6 * DAY,
  },
  {
    id: 'p2013', user_id: 'u2001', author_name: '阿禾', author_avatar: ph(11),
    title: '婺源小院的桂花开了，香得整条巷子都是', topic_key: 'tianyuan',
    content: '今年开得晚，一场秋雨之后才全开。\n摘了小半篮做糖桂花，剩下的留着看。\n住在这里第四年，最舍不得的其实是这几棵树。',
    images: JSON.stringify([P('yard-village'), P('yard-bamboo'), P('yard-pond')]),
    likes: 156, shares: 14, views: 1490, comments: 26, linked_goods_id: '', linked_yard_id: 'y4001',
    created_at: now - 8 * HOUR,
  },
  {
    id: 'p2014', user_id: 'u2002', author_name: '老周种田', author_avatar: ph(13),
    title: '五谷杂粮怎么配才不会胀气', topic_key: 'jiankang',
    content: '很多人一上杂粮就胀，多半是比例和做法的问题。\n第一，别一次全换。白米里先掺三分之一杂粮，适应两周再加。\n第二，豆类必须泡够 6–8 小时，煮前换一次水。\n第三，小米、山药、南瓜这类好消化的先打底。\n杂粮是好东西，但肠胃需要台阶。',
    images: JSON.stringify([P('grain-mix'), P('grain-millet2')]),
    likes: 118, shares: 19, views: 1240, comments: 22, linked_goods_id: 'f3008', linked_yard_id: '',
    created_at: now - 14 * HOUR,
  },
  {
    id: 'p2015', user_id: 'u2004', author_name: '山里阿亮', author_avatar: ph(19),
    title: '霜降前把萝卜收了，最怕的是裂根', topic_key: 'laodong',
    content: '萝卜最怕的是"一干一湿"，根就裂了。\n收之前浇一次透水，土松了再拔，不容易断。\n拔出来削顶留 2 厘米，埋沙里存，能吃到过年。\n今年种了 60 棵，裂了 7 根，还算可以。',
    images: JSON.stringify([P('garden-beds'), P('garden-onion')]),
    likes: 89, shares: 6, views: 660, comments: 13, linked_goods_id: '', linked_yard_id: 'y4004',
    created_at: now - 22 * HOUR,
  },
  {
    id: 'p2016', user_id: 'u2003', author_name: '沁园食记', author_avatar: ph(23),
    title: '买菜看三样，比只比价格有用', topic_key: 'shian',
    content: '第一看标签：产地、生产日期、批次，三样齐不齐。\n第二看状态：叶菜断口是否新鲜、根茎有没有返潮发霉。\n第三看渠道：有没有可查的检测信息。\n价格便宜是好事，但便宜到不讲道理的时候，就要问一句为什么。',
    images: JSON.stringify([P('garden-lettuce'), P('field-farm'), P('grain-seeds')]),
    likes: 141, shares: 27, views: 1580, comments: 24, linked_goods_id: '', linked_yard_id: '',
    created_at: now - 28 * HOUR,
  },
  {
    id: 'p2017', user_id: 'u2006', author_name: '湖畔老孟', author_avatar: ph(29),
    title: '陈皮为什么越陈越贵？我拆了一罐看', topic_key: 'jiankang',
    content: '把家里放了五年的新会陈皮和一罐新的摆一起，差别肉眼可见：\n老的油室细密、颜色深褐，闻起来是醇香不是果香；新的偏橙黄，香气冲。\n老师说关键在储存：避光、防潮、防虫，每年翻晒一两次。\n放不好的陈皮，五年也是废的。',
    images: JSON.stringify([P('herb-honey2'), P('herb-juhua')]),
    likes: 127, shares: 16, views: 1380, comments: 20, linked_goods_id: '', linked_yard_id: '',
    created_at: now - 36 * HOUR,
  },
  {
    id: 'p2018', user_id: 'u2010', author_name: '云深不知处', author_avatar: ph(31),
    title: '在洱海边住了五天，把一本书读完了', topic_key: 'gengdu',
    content: '带了一本一直没读完的书，本来打算每天看一点，结果第二天就一口气读完了。\n旅修民宿的好处是，你不需要安排什么，时间自己会填满。\n回来之后我把手机上读书 App 的提醒关了——看书这件事，不该被提醒。',
    images: JSON.stringify([P('yard-pond'), P('yard-village')]),
    likes: 112, shares: 10, views: 1050, comments: 18, linked_goods_id: '', linked_yard_id: '',
    created_at: now - 40 * HOUR,
  },
]

for (const p of posts) {
  db.prepare(`INSERT OR REPLACE INTO posts (
    id, user_id, author_name, author_avatar, title, content, topic_key,
    images, music_url, music_source, music_copyright_promise,
    likes, shares, views, comments, status, is_top, linked_goods_id, linked_yard_id, created_at
  ) VALUES (
    @id, @user_id, @author_name, @author_avatar, @title, @content, @topic_key,
    @images, '', 'none', 0,
    @likes, @shares, @views, @comments, 'approved', 0, @linked_goods_id, @linked_yard_id, @created_at
  )`).run(p)
}
console.log(`[seed-demo] posts ${posts.length} 条（其中本人 ${posts.filter((p) => p.user_id === 'u1000').length} 条、院子贴 ${posts.filter((p) => p.linked_yard_id).length} 条）`)

/* ============================================================
 * 一·补、小院 1 个
 * 让「亳州药圃小院」这条院子贴有真实落点（原 seed 的 9 个院子里没有亳州）
 * ============================================================ */
const yards = [
  {
    id: 'y4010', name: '亳州药圃小院', type: 'country', city: '安徽·亳州', area: '谯城区',
    cover: P('herb-herbs'),
    images: JSON.stringify([P('herb-herbs'), P('herb-oriental'), P('herb-honey'), P('herb-juhua'), P('herb-goji'), P('herb-yam-soup')]),
    tags: JSON.stringify(['初级农产品', '药圃', '认药材']),
    price_week: 480000, price_month: 1680000, price_year: 16800000,
    owner_type: '园主', owner_id: 'u1000',
    copy: '前院晒药、后院种圃。跟着老师傅认药材，春天来最好。',
    on_shelf: 1, available: 1, created_at: now - 20 * DAY,
  },
]
for (const y of yards) {
  db.prepare(`INSERT OR REPLACE INTO yards (
    id, name, type, city, area, cover, images, tags, price_week, price_month, price_year,
    owner_type, owner_id, copy, bgm, on_shelf, available, created_at
  ) VALUES (
    @id, @name, @type, @city, @area, @cover, @images, @tags, @price_week, @price_month, @price_year,
    @owner_type, @owner_id, @copy, '', @on_shelf, @available, @created_at
  )`).run(y)
}
console.log(`[seed-demo] yards ${yards.length} 条`)

/* ============================================================
 * 二、食材 23 条（补足分类失衡：原供港 1 / 时鲜 1 / 五谷 2）
 * ============================================================ */
const cert = (no, items, date) => ({
  cert: JSON.stringify({ org: '勤邦检测', reportNo: no, items }),
  reports: JSON.stringify([{ title: items, org: '勤邦检测', reportNo: no, date, result: '合格', items }]),
})

const foods = [
  // ---------- 初级农产品 12 条 ----------
  { id: 'f5001', name: '内蒙武川黄芪片', category: 'yaoshi', price: 4600, origin_price: 5900, unit: '袋', stock: 900,
    origin: '内蒙古·武川', spec: '250g / 袋', cover: P('herb-herbs'),
    images: JSON.stringify([P('herb-herbs'), P('herb-oriental')]), tags: JSON.stringify(['初级农产品', '斜切片', '无硫']),
    ...cert('KB-2026-5001', '二氧化硫/重金属', '2026-09-10'),
    skus: JSON.stringify([{ id: 'f5001-s1', name: '250g 袋装', price: 4600, stock: 900 }]),
    is_group: 1, group_price: 4200, group_min: 3, share_rebate_rate: 0.10,
    desc: '武川三年生黄芪，主根斜切成片，断面菊花心明显。无硫熏、自然晾晒。日常入汤入粥，单次 5–10 克为宜，连喝两周停三五天。',
    created_at: now - 12 * DAY },
  { id: 'f5002', name: '甘肃岷县当归片', category: 'yaoshi', price: 5800, origin_price: 7200, unit: '袋', stock: 760,
    origin: '甘肃·岷县', spec: '250g / 袋', cover: P('herb-oriental'),
    images: JSON.stringify([P('herb-oriental'), P('herb-herbs')]), tags: JSON.stringify(['初级农产品', '道地产区', '全归头']),
    ...cert('KB-2026-5002', '二氧化硫/重金属/农残', '2026-09-12'),
    skus: JSON.stringify([{ id: 'f5002-s1', name: '250g 袋装', price: 5800, stock: 760 }]),
    is_group: 0, group_price: 0, group_min: 0, share_rebate_rate: 0.08,
    desc: '岷县当归，个头匀称、香气浓。切片断面油润。煲汤炖肉放两三片即可，气味偏重，量不宜多。',
    created_at: now - 12 * DAY },
  { id: 'f5003', name: '亳州茯苓丁', category: 'yaoshi', price: 3200, origin_price: 4000, unit: '袋', stock: 1200,
    origin: '安徽·亳州', spec: '300g / 袋', cover: P('herb-herbs'),
    images: JSON.stringify([P('herb-herbs'), P('herb-honey')]), tags: JSON.stringify(['初级农产品', '手工切丁', '洁白无硫']),
    ...cert('KB-2026-5003', '二氧化硫/重金属', '2026-09-14'),
    skus: JSON.stringify([{ id: 'f5003-s1', name: '300g 袋装', price: 3200, stock: 1200 }]),
    is_group: 1, group_price: 2900, group_min: 2, share_rebate_rate: 0.10,
    desc: '云南茯苓运至亳州加工，手工切丁、自然阴干。煮粥、煲汤、做茯苓饼都合适，口感粉糯。',
    created_at: now - 11 * DAY },
  { id: 'f5004', name: '亳州芡实（鸡头米）', category: 'yaoshi', price: 6600, origin_price: 8200, unit: '罐', stock: 520,
    origin: '安徽·亳州', spec: '500g / 罐', cover: P('grain-seeds'),
    images: JSON.stringify([P('grain-seeds'), P('grain-mix')]), tags: JSON.stringify(['初级农产品', '整粒', '秋采']),
    ...cert('KB-2026-5004', '黄曲霉毒素/重金属', '2026-09-16'),
    skus: JSON.stringify([{ id: 'f5004-s1', name: '500g 罐装', price: 6600, stock: 520 }]),
    is_group: 0, group_price: 0, group_min: 0, share_rebate_rate: 0.12,
    desc: '当年秋采芡实，整粒饱满、色泽米白。煮前泡 2 小时，与山药、小米同煮，软糯清香。',
    created_at: now - 11 * DAY },
  { id: 'f5005', name: '宁夏中宁枸杞（头茬特级）', category: 'yaoshi', price: 5200, origin_price: 6800, unit: '袋', stock: 1500,
    origin: '宁夏·中宁', spec: '250g / 袋', cover: P('herb-goji'),
    images: JSON.stringify([P('herb-goji'), P('herb-goji-tea')]), tags: JSON.stringify(['初级农产品', '头茬果', '免洗即食']),
    ...cert('KB-2026-5005', '二氧化硫/农残/重金属', '2026-09-18'),
    skus: JSON.stringify([{ id: 'f5005-s1', name: '250g 袋装', price: 5200, stock: 900 }, { id: 'f5005-s2', name: '500g 家庭装', price: 9600, stock: 600 }]),
    is_group: 1, group_price: 4800, group_min: 3, share_rebate_rate: 0.10,
    desc: '中宁头茬果，颗粒饱满、干嚼微甜。80℃ 左右温水冲泡，泡两遍后连果一起吃掉。一天 10–15 克即可，多吃无益。',
    created_at: now - 10 * DAY },
  { id: 'f5006', name: '新疆若羌灰枣', category: 'yaoshi', price: 3800, origin_price: 4800, unit: '袋', stock: 1100,
    origin: '新疆·若羌', spec: '500g / 袋', cover: P('grain-mix'),
    images: JSON.stringify([P('grain-mix'), P('grain-seeds')]), tags: JSON.stringify(['初级农产品', '自然吊干', '皮薄核小']),
    ...cert('KB-2026-5006', '农残/重金属', '2026-09-19'),
    skus: JSON.stringify([{ id: 'f5006-s1', name: '500g 袋装', price: 3800, stock: 1100 }]),
    is_group: 0, group_price: 0, group_min: 0, share_rebate_rate: 0.10,
    desc: '若羌灰枣，树上自然吊干，皮薄核小、肉厚。煮粥、蒸糕、配茶都行，含糖量高，一天三五颗足够。',
    created_at: now - 10 * DAY },
  { id: 'f5007', name: '新会陈皮（三年陈）', category: 'yaoshi', price: 8800, origin_price: 10800, unit: '罐', stock: 420,
    origin: '广东·江门新会', spec: '200g / 罐', cover: P('herb-honey2'),
    images: JSON.stringify([P('herb-honey2'), P('herb-juhua')]), tags: JSON.stringify(['初级农产品', '三年陈', '干仓储存']),
    ...cert('KB-2026-5007', '黄曲霉毒素/二氧化硫', '2026-09-20'),
    skus: JSON.stringify([{ id: 'f5007-s1', name: '200g 罐装', price: 8800, stock: 420 }]),
    is_group: 0, group_price: 0, group_min: 0, share_rebate_rate: 0.12,
    desc: '新会柑皮三年陈，干仓避光储存。油室细密、气味醇香。泡茶、煲汤、炖肉各放一小瓣，去腥提香。存放注意防潮防虫。',
    created_at: now - 9 * DAY },
  { id: 'f5008', name: '亳州贡菊', category: 'yaoshi', price: 4200, origin_price: 5200, unit: '罐', stock: 800,
    origin: '安徽·亳州', spec: '50g / 罐', cover: P('herb-juhua'),
    images: JSON.stringify([P('herb-juhua'), P('herb-juhua-tea')]), tags: JSON.stringify(['初级农产品', '朵大瓣厚', '无硫']),
    ...cert('KB-2026-5008', '二氧化硫/重金属', '2026-09-21'),
    skus: JSON.stringify([{ id: 'f5008-s1', name: '50g 罐装', price: 4200, stock: 800 }]),
    is_group: 1, group_price: 3900, group_min: 2, share_rebate_rate: 0.10,
    desc: '亳州贡菊，朵大瓣厚、色白微黄。85℃ 冲泡，出汤清亮。泡茶选花蕾，煮梨汤选全开的花。菊花茶只是好喝的茶，别指望它治病。',
    created_at: now - 9 * DAY },
  { id: 'f5009', name: '广西桂圆肉（无核）', category: 'yaoshi', price: 5600, origin_price: 7000, unit: '罐', stock: 660,
    origin: '广西·玉林', spec: '400g / 罐', cover: P('herb-honey'),
    images: JSON.stringify([P('herb-honey'), P('herb-honey2')]), tags: JSON.stringify(['初级农产品', '无核', '低温烘干']),
    ...cert('KB-2026-5009', '二氧化硫/重金属', '2026-09-22'),
    skus: JSON.stringify([{ id: 'f5009-s1', name: '400g 罐装', price: 5600, stock: 660 }]),
    is_group: 0, group_price: 0, group_min: 0, share_rebate_rate: 0.10,
    desc: '玉林石硖桂圆，去核低温烘干，色泽琥珀、肉厚。煮银耳羹、配红枣枸杞都好。含糖高，一次十来粒即可。',
    created_at: now - 8 * DAY },
  { id: 'f5010', name: '云南文山三七粉（超细）', category: 'yaoshi', price: 12800, origin_price: 15800, unit: '罐', stock: 380,
    origin: '云南·文山', spec: '120g / 罐', cover: P('herb-oriental'),
    images: JSON.stringify([P('herb-oriental'), P('herb-herbs')]), tags: JSON.stringify(['初级农产品', '超微粉', '可溯源']),
    ...cert('KB-2026-5010', '重金属/农残/二氧化硫', '2026-09-23'),
    skus: JSON.stringify([{ id: 'f5010-s1', name: '120g 罐装', price: 12800, stock: 380 }]),
    is_group: 1, group_price: 11800, group_min: 2, share_rebate_rate: 0.15,
    desc: '文山三年生三七主根，超微粉碎至 300 目以上，一罐一码可溯源。温水送服，一天 3 克以内。正在服药、备孕及孕期人群请先咨询医生。',
    created_at: now - 8 * DAY },
  { id: 'f5011', name: '亳州黑芝麻（熟）', category: 'yaoshi', price: 2800, origin_price: 3600, unit: '袋', stock: 1400,
    origin: '安徽·亳州', spec: '500g / 袋', cover: P('grain-seeds'),
    images: JSON.stringify([P('grain-seeds'), P('grain-millet')]), tags: JSON.stringify(['初级农产品', '九蒸九晒', '即食']),
    ...cert('KB-2026-5011', '黄曲霉毒素/重金属', '2026-09-24'),
    skus: JSON.stringify([{ id: 'f5011-s1', name: '500g 袋装', price: 2800, stock: 1400 }]),
    is_group: 1, group_price: 2600, group_min: 2, share_rebate_rate: 0.08,
    desc: '黑芝麻蒸晒后炒熟，香而不苦、直接可食。撒在粥里、拌进糊里都行。芝麻油脂高，一天一到两勺足够。',
    created_at: now - 7 * DAY },
  { id: 'f5012', name: '亳州桑葚干', category: 'yaoshi', price: 3400, origin_price: 4400, unit: '袋', stock: 880,
    origin: '安徽·亳州', spec: '250g / 袋', cover: P('herb-rose-dry'),
    images: JSON.stringify([P('herb-rose-dry'), P('herb-rose-cup')]), tags: JSON.stringify(['初级农产品', '无添加糖', '自然晾晒']),
    ...cert('KB-2026-5012', '二氧化硫/重金属', '2026-09-25'),
    skus: JSON.stringify([{ id: 'f5012-s1', name: '250g 袋装', price: 3400, stock: 880 }]),
    is_group: 0, group_price: 0, group_min: 0, share_rebate_rate: 0.10,
    desc: '亳州桑葚自然晾晒，不加糖不染色，果粒完整。泡水呈紫红色，配枸杞、菊花都好喝。开袋后密封防潮。',
    created_at: now - 7 * DAY },

  // ---------- 供港食品 4 条 ----------
  { id: 'f6001', name: '供港菜心 · 增城基地', category: 'gonggang', price: 3600, origin_price: 4600, unit: '箱', stock: 600,
    origin: '广东·增城供港基地', spec: '2.5kg / 箱', cover: P('garden-onion'),
    images: JSON.stringify([P('garden-onion'), P('garden-beds')]), tags: JSON.stringify(['供港标准', '当日现采', '冷链直发']),
    ...cert('KB-2026-6001', '农残 68 项/重金属', '2026-10-08'),
    skus: JSON.stringify([{ id: 'f6001-s1', name: '2.5kg 标准箱', price: 3600, stock: 400 }, { id: 'f6001-s2', name: '5kg 家庭箱', price: 6800, stock: 200 }]),
    is_group: 1, group_price: 3300, group_min: 3, share_rebate_rate: 0.10,
    desc: '增城备案地块种植，采后 6 小时内预冷至 0–4℃ 并进入冷链。每批留样备查，随货可查检测报告编号。',
    created_at: now - 6 * DAY },
  { id: 'f6002', name: '供港芥兰', category: 'gonggang', price: 4200, origin_price: 5200, unit: '箱', stock: 480,
    origin: '广东·增城供港基地', spec: '2.5kg / 箱', cover: P('garden-lettuce'),
    images: JSON.stringify([P('garden-lettuce'), P('garden-beds')]), tags: JSON.stringify(['供港标准', '茎脆叶嫩', '冷链直发']),
    ...cert('KB-2026-6002', '农残 68 项', '2026-10-09'),
    skus: JSON.stringify([{ id: 'f6002-s1', name: '2.5kg 标准箱', price: 4200, stock: 480 }]),
    is_group: 0, group_price: 0, group_min: 0, share_rebate_rate: 0.10,
    desc: '执行供港蔬菜标准，茎粗脆、叶色深绿。采后 6 小时冷链锁鲜，适合白灼、清炒。',
    created_at: now - 6 * DAY },
  { id: 'f6003', name: '同线同标同质 · 鲜鸡蛋', category: 'gonggang', price: 5800, origin_price: 6800, unit: '盒', stock: 900,
    origin: '广东·清远', spec: '30 枚 / 盒', cover: P('food-dimsum'),
    images: JSON.stringify([P('food-dimsum'), P('grain-seeds')]), tags: JSON.stringify(['供港标准', '同线同标同质', '可溯源']),
    ...cert('KB-2026-6003', '沙门氏菌/抗生素残留', '2026-10-07'),
    skus: JSON.stringify([{ id: 'f6003-s1', name: '30 枚 / 盒', price: 5800, stock: 900 }]),
    is_group: 1, group_price: 5400, group_min: 2, share_rebate_rate: 0.08,
    desc: '供港蛋鸡场同一条产线、同一标准生产。每枚蛋喷码可追溯到批次，冷藏 0–7℃ 保存。',
    created_at: now - 5 * DAY },
  { id: 'f6004', name: '供港冰鲜清远鸡', category: 'gonggang', price: 12800, origin_price: 14800, unit: '只', stock: 260,
    origin: '广东·清远', spec: '约 1.2kg / 只', cover: P('food-soup'),
    images: JSON.stringify([P('food-soup'), P('food-dimsum')]), tags: JSON.stringify(['供港标准', '冰鲜不冷冻', '检验检疫']),
    ...cert('KB-2026-6004', '兽药残留/微生物', '2026-10-06'),
    skus: JSON.stringify([{ id: 'f6004-s1', name: '整只（约 1.2kg）', price: 12800, stock: 260 }]),
    is_group: 0, group_price: 0, group_min: 0, share_rebate_rate: 0.12,
    desc: '供港标准养殖，出栏检验检疫合格后冰鲜（0–4℃）配送，不冷冻。皮薄肉紧，白切、煲汤都合适。收后建议 3 天内食用。',
    created_at: now - 5 * DAY },

  // ---------- 时令生鲜 4 条 ----------
  { id: 'f6005', name: '增城迟菜心（当季）', category: 'fresh', price: 2600, origin_price: 3400, unit: '把', stock: 700,
    origin: '广东·增城', spec: '1.5kg / 把', cover: P('garden-lettuce'),
    images: JSON.stringify([P('garden-lettuce'), P('garden-beds')]), tags: JSON.stringify(['当季', '带霜更甜', '基地直发']),
    ...cert('KB-2026-6005', '农残 20 项', '2026-10-10'),
    skus: JSON.stringify([{ id: 'f6005-s1', name: '1.5kg / 把', price: 2600, stock: 700 }]),
    is_group: 0, group_price: 0, group_min: 0, share_rebate_rate: 0.08,
    desc: '冬至前后的迟菜心最甜，打过霜更好吃。清炒、白灼、滚汤都行，梗要削去老皮。',
    created_at: now - 4 * DAY },
  { id: 'f6006', name: '云南露天番茄', category: 'fresh', price: 2900, origin_price: 3800, unit: '箱', stock: 560,
    origin: '云南·曲靖', spec: '2.5kg / 箱', cover: P('garden-beds'),
    images: JSON.stringify([P('garden-beds'), P('field-farm')]), tags: JSON.stringify(['露天种植', '自然成熟', '沙瓤']),
    ...cert('KB-2026-6006', '农残 20 项/重金属', '2026-10-11'),
    skus: JSON.stringify([{ id: 'f6006-s1', name: '2.5kg / 箱', price: 2900, stock: 560 }]),
    is_group: 1, group_price: 2600, group_min: 3, share_rebate_rate: 0.08,
    desc: '高原露天种植，日照足、昼夜温差大，糖度更高。自然挂红采摘，不是催熟。收到后阴凉通风处放两天更沙。',
    created_at: now - 4 * DAY },
  { id: 'f6007', name: '山东章丘大葱', category: 'fresh', price: 2200, origin_price: 2900, unit: '捆', stock: 620,
    origin: '山东·济南章丘', spec: '2.5kg / 捆', cover: P('field-farm'),
    images: JSON.stringify([P('field-farm'), P('garden-onion')]), tags: JSON.stringify(['当季', '葱白长', '辛辣适中']),
    ...cert('KB-2026-6007', '农残 20 项', '2026-10-12'),
    skus: JSON.stringify([{ id: 'f6007-s1', name: '2.5kg / 捆', price: 2200, stock: 620 }]),
    is_group: 0, group_price: 0, group_min: 0, share_rebate_rate: 0.08,
    desc: '章丘大葱葱白长、口感脆。炒菜、卷饼、蘸酱都行。带泥保存更久，吃前再洗。',
    created_at: now - 3 * DAY },
  { id: 'f6008', name: '海南小台农芒', category: 'fresh', price: 3900, origin_price: 4900, unit: '箱', stock: 430,
    origin: '海南·三亚', spec: '2.5kg / 箱', cover: P('field-terrace'),
    images: JSON.stringify([P('field-terrace'), P('yard-village')]), tags: JSON.stringify(['当季', '树上熟', '皮薄核小']),
    ...cert('KB-2026-6008', '农残 20 项', '2026-10-12'),
    skus: JSON.stringify([{ id: 'f6008-s1', name: '2.5kg / 箱', price: 3900, stock: 430 }]),
    is_group: 1, group_price: 3600, group_min: 3, share_rebate_rate: 0.10,
    desc: '三亚小台农，皮薄核小、纤维少。收到后常温催熟至微香带软再吃，冷藏后风味更清甜。',
    created_at: now - 3 * DAY },

  // ---------- 五谷杂粮 3 条 ----------
  { id: 'f6009', name: '五常稻花香大米（当季新米）', category: 'grain', price: 8900, origin_price: 10900, unit: '袋', stock: 800,
    origin: '黑龙江·五常', spec: '5kg / 袋', cover: P('grain-millet'),
    images: JSON.stringify([P('grain-millet'), P('field-rice')]), tags: JSON.stringify(['当季新米', '稻花香 2 号', '真空包装']),
    ...cert('KB-2026-6009', '重金属/黄曲霉毒素', '2026-10-05'),
    skus: JSON.stringify([{ id: 'f6009-s1', name: '5kg 真空装', price: 8900, stock: 500 }, { id: 'f6009-s2', name: '10kg 家庭装', price: 16800, stock: 300 }]),
    is_group: 1, group_price: 8400, group_min: 2, share_rebate_rate: 0.10,
    desc: '当年新米，五常稻花香 2 号，米粒细长、饭香明显。真空包装锁鲜，开袋后密封防潮、尽快吃完。',
    created_at: now - 2 * DAY },
  { id: 'f6010', name: '河北蔚县小米', category: 'grain', price: 3600, origin_price: 4600, unit: '袋', stock: 900,
    origin: '河北·张家口蔚县', spec: '2.5kg / 袋', cover: P('grain-millet2'),
    images: JSON.stringify([P('grain-millet2'), P('grain-millet')]), tags: JSON.stringify(['当季', '颗粒金黄', '易出油']),
    ...cert('KB-2026-6010', '重金属/黄曲霉毒素', '2026-10-05'),
    skus: JSON.stringify([{ id: 'f6010-s1', name: '2.5kg / 袋', price: 3600, stock: 900 }]),
    is_group: 0, group_price: 0, group_min: 0, share_rebate_rate: 0.08,
    desc: '蔚县贡米产区，颗粒金黄、熬煮易出米油。小米粥、二米饭都合适。小米好消化，适合作为杂粮入门。',
    created_at: now - 2 * DAY },
  { id: 'f6011', name: '云南红河梯田红米', category: 'grain', price: 4600, origin_price: 5800, unit: '袋', stock: 520,
    origin: '云南·红河', spec: '2.5kg / 袋', cover: P('grain-mix'),
    images: JSON.stringify([P('grain-mix'), P('field-terrace')]), tags: JSON.stringify(['当季', '哈尼梯田', '糙米口感']),
    ...cert('KB-2026-6011', '重金属/农残', '2026-10-06'),
    skus: JSON.stringify([{ id: 'f6011-s1', name: '2.5kg / 袋', price: 4600, stock: 520 }]),
    is_group: 0, group_price: 0, group_min: 0, share_rebate_rate: 0.10,
    desc: '哈尼梯田红米，保留部分皮层，口感偏糙、米香浓。建议先按 1:3 掺白米，适应肠胃后再逐步增加比例。',
    created_at: now - 2 * DAY },
]

for (const f of foods) {
  db.prepare(`INSERT OR REPLACE INTO foods (
    id, name, category, price, origin_price, unit, stock, origin, spec, cover, images,
    tags, cert, reports, skus, is_group, group_price, group_min, share_rebate_rate, desc,
    created_by, shop_status, on_shelf, created_at
  ) VALUES (
    @id, @name, @category, @price, @origin_price, @unit, @stock, @origin, @spec, @cover, @images,
    @tags, @cert, @reports, @skus, @is_group, @group_price, @group_min, @share_rebate_rate, @desc,
    'u1000', 'open', 1, @created_at
  )`).run(f)
}
console.log(`[seed-demo] foods ${foods.length} 条`)

/* ============================================================
 * 三、汇总
 * ============================================================ */
const stat = (sql) => db.prepare(sql).get()
console.log('\n[seed-demo] ✅ 完毕，当前数据量：')
console.log('  posts  总数', stat('SELECT COUNT(*) c FROM posts').c,
  '/ 其中 u1000', stat("SELECT COUNT(*) c FROM posts WHERE user_id='u1000'").c,
  '/ 院子贴', stat("SELECT COUNT(*) c FROM posts WHERE linked_yard_id != ''").c)
console.log('  yards  总数', stat('SELECT COUNT(*) c FROM yards').c)
for (const row of db.prepare('SELECT category, COUNT(*) c FROM foods GROUP BY category ORDER BY c DESC').all()) {
  console.log('  foods  ' + row.category.padEnd(9), row.c)
}

if (require.main === module) process.exit(0)
