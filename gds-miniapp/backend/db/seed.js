/**
 * 种子数据：从 gds-miniapp/src/mock 迁过来
 * - 与 mockUser 字段对齐（保证前端切真时无感）
 * - 执行：npm run db:seed（独立运行）；npm run db:reset 重建+种子
 */
const db = require('./index')

const now = Date.now()

// ---------- users ----------
const mockUser = {
  id: 'u1000',
  openid: 'u1000',
  username: 'davidge',
  role: 'member',
  nickname: '大卫哥哥',
  avatar: 'https://picsum.photos/seed/me/200/200',
  bio: '耕读传家，食安为本。\n在增城种点菜、读点书、做点检测。',
  level: '会员',
  levelName: '耕读会员',
  gender: 1,
  city: '广东·广州',
  stats: JSON.stringify({ posts: 12, likes: 386, favorites: 27, bookings: 3 }),
  memberExpireAt: now + 300 * 24 * 60 * 60 * 1000,
  createdAt: now - 400 * 24 * 60 * 60 * 1000,
  spaceBg: '',
  shopStatus: 'open',
  shopInfo: JSON.stringify({
    name: '大卫哥食材铺',
    category: '健康食材',
    contact: '13800138000',
    intro: '供港食品 / 初级农产品 / 勤邦检测认证',
    licenseUrl: '',
    approvedAt: now - 30 * 24 * 60 * 60 * 1000,
  }),
  inviteCode: 'GD-X9K2',
  inviterId: '',
  walletPending: 0,
  walletTotal: 0,
  walletWithdrawn: 0,
  banned: 0,
}

const adminUser = {
  id: 'admin',
  openid: 'admin',
  username: 'admin',
  role: 'admin',
  nickname: '系统管理员',
  avatar: 'https://picsum.photos/seed/admin/200/200',
  bio: '平台运营方',
  level: '会员',
  levelName: '管理员',
  gender: 0,
  city: '北京',
  stats: JSON.stringify({}),
  memberExpireAt: now + 3650 * 24 * 60 * 60 * 1000,
  createdAt: now - 1000 * 24 * 60 * 60 * 1000,
  spaceBg: '',
  shopStatus: 'open',
  shopInfo: JSON.stringify({}),
  inviteCode: 'GD-ADMIN',
  inviterId: '',
  walletPending: 0,
  walletTotal: 0,
  walletWithdrawn: 0,
  banned: 0,
}

const memberUser = {
  id: 'u1001',
  openid: 'u1001',
  username: 'xiaoli',
  role: 'member',
  nickname: '小李',
  avatar: 'https://picsum.photos/seed/xiaoli/200/200',
  bio: '爱种菜',
  level: '普通用户',
  levelName: '社员',
  gender: 2,
  city: '云南·昆明',
  stats: JSON.stringify({ posts: 3, likes: 28, favorites: 5, bookings: 0 }),
  memberExpireAt: now - 1000,
  createdAt: now - 30 * 24 * 60 * 60 * 1000,
  spaceBg: '',
  shopStatus: 'pending',                           // 演示待审店铺申请
  shopInfo: JSON.stringify({ name: '小李健康食材', category: '健康食材', contact: '13900001001', intro: '云南野生菌', licenseUrl: '' }),
  inviteCode: 'GD-XL01',
  inviterId: '',
  walletPending: 0,
  walletTotal: 0,
  walletWithdrawn: 0,
  banned: 0,
}

function insertUser(u) {
  db.prepare(`
    INSERT OR REPLACE INTO users (
      id, openid, username, nickname, avatar, bio, gender, city,
      level, level_name, role, stats, member_expire_at, created_at, updated_at,
      space_bg, shop_status, shop_info,
      invite_code, inviter_id,
      wallet_pending, wallet_total, wallet_withdrawn, banned
    ) VALUES (
      @id, @openid, @username, @nickname, @avatar, @bio, @gender, @city,
      @level, @levelName, @role, @stats, @memberExpireAt, @createdAt, @updatedAt,
      @spaceBg, @shopStatus, @shopInfo,
      @inviteCode, @inviterId,
      @walletPending, @walletTotal, @walletWithdrawn, @banned
    )
  `).run({ ...u, updatedAt: Date.now() })
}

insertUser(adminUser)
insertUser(mockUser)
insertUser(memberUser)

// ---------- shop_applications ----------
const apps = [
  { id: 'sa1', user_id: 'u1001', name: '小李健康食材', category: '健康食材', contact: '13900001001', intro: '做云南野生菌的，想加入平台', license_url: '', status: 'pending', created_at: now - 2 * 86400000 },
]
for (const a of apps) {
  db.prepare(`
    INSERT OR REPLACE INTO shop_applications (id, user_id, name, category, contact, intro, license_url, status, created_at)
    VALUES (@id, @user_id, @name, @category, @contact, @intro, @license_url, @status, @created_at)
  `).run(a)
}

// ---------- admin_logs（演示用 4 条） ----------
const logs = [
  { id: 'l1', actor_id: 'admin', actor_name: '系统管理员', action: '审核通过帖子', target: 'p1003', created_at: now - 5 * 3600000 },
  { id: 'l2', actor_id: 'admin', actor_name: '系统管理员', action: '上下架商品', target: 'f3002', created_at: now - 4 * 3600000 },
  { id: 'l3', actor_id: 'admin', actor_name: '系统管理员', action: '发货', target: 'o1003', created_at: now - 2 * 3600000 },
  { id: 'l4', actor_id: 'admin', actor_name: '系统管理员', action: '确认收货', target: 'o1002', created_at: now - 1 * 3600000 },
]
for (const l of logs) {
  db.prepare(`
    INSERT OR REPLACE INTO admin_logs (id, actor_id, actor_name, action, target, created_at)
    VALUES (@id, @actor_id, @actor_name, @action, @target, @created_at)
  `).run(l)
}

// ---------- orders（演示 1 个 paid 订单，方便查「待发货」） ----------
db.prepare(`
  INSERT OR REPLACE INTO orders (
    id, order_no, user_id, owner_id, inviter_id, total_amount, share_rebate_amount,
    address, remark, pay_method, status, paid_at, created_at, updated_at
  ) VALUES (
    'o1000', 'GD1700000000', 'u1000', 'u1000', '', 12800, 0,
    '{"name":"大卫哥哥","phone":"13800138000","detail":"广东·增城·耕读小院"}', '请尽快发货', 'wechat', 'paid', ?, ?, ?
  )
`).run(now - 1 * 3600000, now - 1 * 3600000, now - 1 * 3600000)

db.prepare(`
  INSERT OR REPLACE INTO order_items (order_id, food_id, name, image, sku_id, sku_name, price, qty, subtotal, share_rebate)
  VALUES ('o1000', 'f3001', '供港蔬菜礼盒', 'https://picsum.photos/seed/f3001/640/640', 'f3001-s1', '5kg 礼盒装', 12800, 1, 12800, 0)
`).run()

console.log('[seed] users/admin/shop_apps/admin_logs/orders 已就绪')
console.log('[seed] 当前用户清单:')
const users = db.prepare('SELECT id, role, nickname, shop_status, wallet_pending FROM users').all()
for (const u of users) console.log('  -', u)

// ---------- foods（演示：从 mockFoods 摘 4 条带让利 + 4 条无让利） ----------
const foods = [
  { id: 'f3001', name: '供港蔬菜礼盒', category: 'gonggang', price: 12800, origin_price: 15800, unit: '盒', stock: 200,
    origin: '云南·昆明', spec: '5kg', cover: 'https://picsum.photos/seed/f3001/640/640',
    images: '["https://picsum.photos/seed/f3001a/640/640","https://picsum.photos/seed/f3001b/640/640"]',
    tags: '["供港","新鲜","有机"]',
    cert: '{"org":"勤邦检测","reportNo":"KB-2024-001","items":"农残/重金属/微生物 36 项"}',
    reports: '[{"title":"勤邦检测","org":"勤邦检测","reportNo":"KB-2024-001","date":"2024-03-15","result":"合格","items":"农残/重金属/微生物 36 项"}]',
    skus: '[{"id":"f3001-s1","name":"5kg 礼盒装","price":12800,"stock":200}]',
    is_group: 1, group_price: 11800, group_min: 3,
    share_rebate_rate: 0.10,
    desc: '执行供港蔬菜标准，采摘后 6 小时内进入冷链。每一批次留样备检，可追溯至地块。',
    created_by: 'u1000', shop_status: 'open', on_shelf: 1, created_at: now,
  },
  { id: 'f3002', name: '土鸡蛋', category: 'gonggang', price: 6800, origin_price: 7800, unit: '盒', stock: 500,
    origin: '湖北·恩施', spec: '30 枚', cover: 'https://picsum.photos/seed/f3002/640/640',
    images: '["https://picsum.photos/seed/f3002a/640/640"]', tags: '["土鸡蛋","散养"]',
    cert: '{"org":"勤邦检测","reportNo":"KB-2024-002","items":"抗生素/沙门氏菌"}',
    reports: '[{"title":"勤邦检测","org":"勤邦检测","reportNo":"KB-2024-002","date":"2024-04-01","result":"合格","items":"抗生素/沙门氏菌"}]',
    skus: '[{"id":"f3002-s1","name":"30 枚/盒","price":6800,"stock":500}]',
    is_group: 0, group_price: 0, group_min: 0,
    share_rebate_rate: 0,    // 无让利 → 邀请者 0 奖励（演示）
    desc: '湖北恩施散养土鸡蛋，富硒土壤，每盒 30 枚。',
    created_by: 'u1000', shop_status: 'open', on_shelf: 1, created_at: now,
  },
  { id: 'f3004', name: '宁夏枸杞', category: 'yaoshi', price: 4200, origin_price: 5200, unit: '袋', stock: 800,
    origin: '宁夏·中宁', spec: '250g 袋装', cover: 'https://picsum.photos/seed/f3004/640/640',
    images: '["https://picsum.photos/seed/f3004a/640/640"]', tags: '["初级农产品","枸杞"]',
    cert: '{"org":"勤邦检测","reportNo":"KB-2024-004","items":"二氧化硫/重金属/农残"}',
    reports: '[]', skus: '[{"id":"f3004-s1","name":"250g 袋装","price":4200,"stock":800}]',
    is_group: 1, group_price: 3900, group_min: 5,
    share_rebate_rate: 0.12, desc: '中宁头茬枸杞，颗粒饱满，干嚼微甜。初级农产品目录品种。',
    created_by: 'u1000', shop_status: 'open', on_shelf: 1, created_at: now,
  },
  { id: 'f3005', name: '四季食养礼盒', category: 'yaoshi', price: 19800, origin_price: 23800, unit: '盒', stock: 100,
    origin: '亳州', spec: '8 味装', cover: 'https://picsum.photos/seed/f3005/640/640',
    images: '["https://picsum.photos/seed/f3005a/640/640"]', tags: '["初级农产品","礼盒"]',
    cert: '{"org":"勤邦检测","reportNo":"KB-2024-005","items":"全项检测 56 项"}',
    reports: '[]', skus: '[{"id":"f3005-s1","name":"8 味装","price":19800,"stock":100}]',
    is_group: 1, group_price: 17800, group_min: 2,
    share_rebate_rate: 0.15, desc: '含山药、芡实、枸杞、黄菊、红枣、黑芝麻、陈皮、茯苓。每盒附本批次检测报告二维码。',
    created_by: 'u1000', shop_status: 'open', on_shelf: 1, created_at: now,
  },
]
for (const f of foods) {
  db.prepare(`
    INSERT OR REPLACE INTO foods (
      id, name, category, price, origin_price, unit, stock, origin, spec, cover, images, tags,
      cert, reports, skus, is_group, group_price, group_min, share_rebate_rate, desc,
      created_by, shop_status, on_shelf, created_at
    ) VALUES (
      @id, @name, @category, @price, @origin_price, @unit, @stock, @origin, @spec, @cover, @images, @tags,
      @cert, @reports, @skus, @is_group, @group_price, @group_min, @share_rebate_rate, @desc,
      @created_by, @shop_status, @on_shelf, @created_at
    )
  `).run(f)
}
console.log(`[seed] foods 已就绪：${foods.length} 条`)

// 被 init.js require 时不要提前退出，否则后面的 seed-extended 跑不到
if (require.main === module) process.exit(0)
