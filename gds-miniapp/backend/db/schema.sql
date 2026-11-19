-- =====================================================================
-- 耕读社小程序后端 P0 schema
-- 核心 4 表：users / wallet_ledger / invites / orders
-- 关联表（备迁移用，本次 P0 不接路由）：shop_applications / admin_logs / posts / comments / yards / foods / bookings
-- =====================================================================

-- ---------- 1. users（用户 / 钱包 / 店铺 / 推荐关系） ----------
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,                    -- u + 数字（mockUser.id）
  openid        TEXT UNIQUE,                         -- 微信 OPENID（云开发自动注入；本地默认 u1000）
  username      TEXT,                                -- 登录账号（不可改）
  nickname      TEXT NOT NULL DEFAULT '',
  avatar        TEXT DEFAULT '',
  bio           TEXT DEFAULT '',
  gender        INTEGER DEFAULT 0,                   -- 0=保密 1=男 2=女
  city          TEXT DEFAULT '',
  level         TEXT DEFAULT '普通用户',             -- 普通用户/会员
  level_name    TEXT DEFAULT '普通用户',
  role          TEXT NOT NULL DEFAULT 'member',      -- admin/owner/member/guest
  role_badge    TEXT,                                -- JSON: { text, bg }
  stats         TEXT DEFAULT '{}',                   -- JSON: { posts, likes, favorites, bookings }
  member_expire_at INTEGER,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,

  -- 个人空间背景
  space_bg      TEXT DEFAULT '',                     -- URL（mock 阶段本地路径；后端图床就绪后改 CDN URL）

  -- 店铺资质
  shop_status   TEXT DEFAULT 'none',                 -- none/pending/open/rejected/closed
  shop_info     TEXT DEFAULT '{}',                   -- JSON: { name, category, contact, intro, licenseUrl, approvedAt }

  -- 分享奖励
  invite_code   TEXT UNIQUE,                         -- 用户邀请码（GD-XXXX）
  inviter_id    TEXT DEFAULT '',                     -- 推荐人 user id（一次性绑定）
  wallet_pending INTEGER NOT NULL DEFAULT 0,         -- 可提现余额（分）
  wallet_total  INTEGER NOT NULL DEFAULT 0,          -- 累计收入（分）
  wallet_withdrawn INTEGER NOT NULL DEFAULT 0,       -- 累计提现（分）

  -- 后台标识
  banned        INTEGER NOT NULL DEFAULT 0           -- 0/1 是否禁言
);
CREATE INDEX IF NOT EXISTS idx_users_openid ON users(openid);
CREATE INDEX IF NOT EXISTS idx_users_inviter ON users(inviter_id);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- ---------- 2. wallet_ledger（钱包流水） ----------
CREATE TABLE IF NOT EXISTS wallet_ledger (
  id          TEXT PRIMARY KEY,                      -- wl + 时间戳
  user_id     TEXT NOT NULL,                         -- 受益用户
  type        TEXT NOT NULL,                         -- reward/withdraw/refund
  amount      INTEGER NOT NULL,                      -- 正入账 / 负出账（分）
  before_balance INTEGER NOT NULL,
  after_balance  INTEGER NOT NULL,
  memo        TEXT DEFAULT '',
  ref_order_id TEXT DEFAULT '',                      -- 关联订单
  created_at  INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_ledger_user ON wallet_ledger(user_id, created_at DESC);

-- ---------- 3. invites（邀请关系） ----------
-- 留作关系追溯；当前 inviter_id 在 users 表已可表达，必要时冗余
CREATE TABLE IF NOT EXISTS invites (
  id          TEXT PRIMARY KEY,
  inviter_id  TEXT NOT NULL,                         -- 邀请人
  invitee_id  TEXT NOT NULL,                         -- 被邀请人
  invite_code TEXT NOT NULL,                         -- 邀请人当时的邀请码
  created_at  INTEGER NOT NULL,
  UNIQUE(invitee_id),                               -- 一个用户只能被邀请一次
  FOREIGN KEY (inviter_id) REFERENCES users(id),
  FOREIGN KEY (invitee_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_invites_inviter ON invites(inviter_id);

-- ---------- 4. orders（订单） ----------
CREATE TABLE IF NOT EXISTS orders (
  id            TEXT PRIMARY KEY,                    -- o + 数字
  order_no      TEXT UNIQUE NOT NULL,                -- GD + 时间戳
  user_id       TEXT NOT NULL,                       -- 下单人
  owner_id      TEXT NOT NULL,                       -- 店铺主（决定后台过滤）
  inviter_id    TEXT DEFAULT '',                     -- 邀请人（按订单结算）
  total_amount  INTEGER NOT NULL,                    -- 分
  share_rebate_amount INTEGER NOT NULL DEFAULT 0,    -- 本单分享奖励（分）
  address       TEXT DEFAULT '{}',                   -- JSON: { name, phone, detail }
  remark        TEXT DEFAULT '',
  pay_method    TEXT DEFAULT 'wechat',               -- wechat / mock
  status        TEXT NOT NULL DEFAULT 'unpaid',      -- unpaid/paid/shipped/done/closed
  express_company TEXT DEFAULT '',
  express_no    TEXT DEFAULT '',
  paid_at       INTEGER,
  shipped_at    INTEGER,
  done_at       INTEGER,
  closed_at     INTEGER,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_owner ON orders(owner_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, created_at DESC);

-- ---------- 4.1 orders_items（订单商品明细） ----------
CREATE TABLE IF NOT EXISTS order_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id    TEXT NOT NULL,
  food_id     TEXT NOT NULL,
  name        TEXT NOT NULL,
  image       TEXT DEFAULT '',
  sku_id      TEXT DEFAULT '',
  sku_name    TEXT DEFAULT '',
  price       INTEGER NOT NULL,                      -- 单价（分）
  qty         INTEGER NOT NULL,
  subtotal    INTEGER NOT NULL,
  share_rebate INTEGER NOT NULL DEFAULT 0,           -- 单件分摊的分享奖励
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id);

-- =====================================================================
-- 关联表（P0 不接路由，schema 备用）
-- =====================================================================

-- 店铺申请队列（admin 审核用）
CREATE TABLE IF NOT EXISTS shop_applications (
  id          TEXT PRIMARY KEY,                      -- sa + 时间戳
  user_id     TEXT NOT NULL,
  name        TEXT NOT NULL,
  category    TEXT NOT NULL DEFAULT '健康食材',
  contact     TEXT DEFAULT '',
  intro       TEXT DEFAULT '',
  license_url TEXT DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'pending',       -- pending/approved/rejected
  reject_reason TEXT DEFAULT '',
  approved_at INTEGER,
  rejected_at INTEGER,
  created_at  INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_shopapps_status ON shop_applications(status, created_at DESC);

-- 管理操作日志（admin 端可见）
CREATE TABLE IF NOT EXISTS admin_logs (
  id          TEXT PRIMARY KEY,
  actor_id    TEXT NOT NULL,                         -- 操作人 user id
  actor_name  TEXT NOT NULL,
  action      TEXT NOT NULL,                         -- 中文动作
  target      TEXT DEFAULT '',                       -- 对象 id/订单号
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_logs_actor ON admin_logs(actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_logs_time ON admin_logs(created_at DESC);

-- 帖子
CREATE TABLE IF NOT EXISTS posts (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_avatar TEXT DEFAULT '',
  title       TEXT NOT NULL,
  content     TEXT NOT NULL,
  topic_key   TEXT DEFAULT '',
  images      TEXT DEFAULT '[]',                     -- JSON array
  music_url   TEXT DEFAULT '',
  music_source TEXT DEFAULT 'none',                  -- none/upload/origin
  music_copyright_promise INTEGER DEFAULT 0,
  likes       INTEGER NOT NULL DEFAULT 0,
  shares      INTEGER NOT NULL DEFAULT 0,
  views       INTEGER NOT NULL DEFAULT 0,
  comments    INTEGER NOT NULL DEFAULT 0,
  status      TEXT DEFAULT 'pending',                -- pending/approved/rejected
  is_top      INTEGER DEFAULT 0,
  linked_goods_id TEXT DEFAULT '',
  linked_yard_id  TEXT DEFAULT '',
  created_at  INTEGER NOT NULL
);

-- 帖子评论
CREATE TABLE IF NOT EXISTS post_comments (
  id          TEXT PRIMARY KEY,
  post_id     TEXT NOT NULL,
  user_id     TEXT NOT NULL,
  user_name   TEXT NOT NULL,
  avatar      TEXT DEFAULT '',
  content     TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_comments_post ON post_comments(post_id, created_at DESC);

-- 食材
CREATE TABLE IF NOT EXISTS foods (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  category    TEXT DEFAULT 'gonggang',
  price       INTEGER NOT NULL,
  origin_price INTEGER DEFAULT 0,
  unit        TEXT DEFAULT '份',
  stock       INTEGER DEFAULT 0,
  origin      TEXT DEFAULT '',
  spec        TEXT DEFAULT '',
  cover       TEXT DEFAULT '',
  images      TEXT DEFAULT '[]',
  tags        TEXT DEFAULT '[]',
  cert        TEXT DEFAULT '{}',
  reports     TEXT DEFAULT '[]',
  skus        TEXT DEFAULT '[]',
  is_group    INTEGER DEFAULT 0,
  group_price INTEGER DEFAULT 0,
  group_min   INTEGER DEFAULT 0,
  share_rebate_rate REAL DEFAULT 0,                  -- 商家让利比例（0-1）
  desc        TEXT DEFAULT '',
  created_by  TEXT,                                  -- 店主 user id
  shop_status TEXT DEFAULT 'open',
  on_shelf    INTEGER DEFAULT 1,
  created_at  INTEGER
);

-- 院子
CREATE TABLE IF NOT EXISTS yards (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  type        TEXT DEFAULT 'villa',
  city        TEXT DEFAULT '',
  area        TEXT DEFAULT '',
  cover       TEXT DEFAULT '',
  images      TEXT DEFAULT '[]',
  tags        TEXT DEFAULT '[]',
  price_week  INTEGER DEFAULT 0,
  price_month INTEGER DEFAULT 0,
  price_year  INTEGER DEFAULT 0,
  owner_type  TEXT DEFAULT '园主',
  owner_id    TEXT,
  copy        TEXT DEFAULT '',
  bgm         TEXT DEFAULT '',
  on_shelf    INTEGER DEFAULT 1,
  available   INTEGER DEFAULT 1,
  created_at  INTEGER
);

-- 院子预定
CREATE TABLE IF NOT EXISTS bookings (
  id          TEXT PRIMARY KEY,
  user_id     TEXT DEFAULT '',                         -- 预定人，服务端从登录态写入
  yard_id     TEXT NOT NULL,
  yard_name   TEXT NOT NULL,
  cover       TEXT DEFAULT '',
  owner_id    TEXT,
  period      TEXT DEFAULT 'month',
  start_date  TEXT DEFAULT '',
  months      INTEGER DEFAULT 1,
  guest_name  TEXT DEFAULT '',
  guest_phone TEXT DEFAULT '',
  remark      TEXT DEFAULT '',
  amount      INTEGER DEFAULT 0,
  status      TEXT DEFAULT 'pending',                -- pending/confirmed/paid/cancelled
  created_at  INTEGER NOT NULL
);

-- 举报（帖子 / 评论 / 用户 三类）
-- status: pending(待处理) / resolved(已受理) / rejected(已驳回)
CREATE TABLE IF NOT EXISTS reports (
  id            TEXT PRIMARY KEY,
  reporter_id   TEXT NOT NULL,                       -- 举报人 user id
  target_type   TEXT NOT NULL,                        -- post / comment / user
  target_id     TEXT NOT NULL,                        -- 被举报对象 id（user 类即被举报人 id）
  target_user_id TEXT DEFAULT '',                     -- 被举报内容/用户的归属 user id（便于后台定位与统计）
  reason        TEXT NOT NULL,                        -- 举报原因（见 REPORT_REASONS）
  detail        TEXT DEFAULT '',                      -- 补充说明
  status        TEXT DEFAULT 'pending',               -- pending / resolved / rejected
  handler_id    TEXT DEFAULT '',                      -- 处理人（admin id）
  handle_action TEXT DEFAULT '',                      -- 处理动作：dismiss(驳回) / warn(警告) / hide(下架内容) / ban(封禁用户)
  handle_note   TEXT DEFAULT '',
  created_at    INTEGER NOT NULL,
  handled_at    INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);
CREATE INDEX IF NOT EXISTS idx_reports_target ON reports(target_type, target_id);

-- 用户屏蔽关系（A 屏蔽 B 后，A 的 feed / 访客空间不再出现 B 的内容）
CREATE TABLE IF NOT EXISTS block_lists (
  id          TEXT PRIMARY KEY,
  blocker_id  TEXT NOT NULL,                           -- 发起屏蔽的人
  blocked_id  TEXT NOT NULL,                           -- 被屏蔽的人
  created_at  INTEGER NOT NULL,
  UNIQUE(blocker_id, blocked_id)
);
CREATE INDEX IF NOT EXISTS idx_block_blocker ON block_lists(blocker_id);
