# 耕读社小程序 · 后端 P0 骨架

> **P0 范围**：4 张核心表（users / wallet_ledger / invites / orders）+ 关键 API 路由  
> **本期不含**：yards / posts / foods / bookings 的真实路由（保留 mock，后端表已建好可平滑迁移）

## 双启动模式

### A. 本地 Node + SQLite（开发首选，5 分钟跑通）

```bash
cd gds-miniapp/backend
cp .env.example .env            # 默认配置即可
npm install                     # 一次性
npm run db:reset                # 重建表 + 种子（含 foods/admin/shop_apps 演示数据）
npm run dev                     # 启动后端 → http://localhost:3000
```

启动后用 curl 烟测：

```bash
curl http://localhost:3000/api/health
# {"ok":true,"time":1791620684730,"version":"0.1.0-p0"}

# 登录拿 token
TOKEN=$(curl -s -X POST -d '{}' http://localhost:3000/api/users/login | jq -r .token)

# 拉自己资料
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/users/me

# 看后台看板（需要 admin 角色，演示可手动改库）
node -e "require('better-sqlite3')('./data/gds.db').prepare('UPDATE users SET role=? WHERE id=?').run('admin','u1000')"
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/mgmt/dashboard
```

### B. 微信云开发（生产推荐，对接 wx-server-sdk）

**B1. 一键铺开（推荐）**：

```bash
cd gds-miniapp/backend
cp .env.example .env
npm install
npm run deploy:all gds-miniapp-env-12345    # 带 ID 一键跑（→ Step 1 写 ID → Step 2 部署云函数 → Step 3 迁移数据库）
```

不传 ID 走交互：

```bash
npm run deploy:all                            # 提示输入
npm run deploy:all -- --skip-db              # 只部署云函数不导出数据
```

**B2. 拆开执行**：

```bash
# Step 1：填 ID（自动校验格式 + 写两个文件 + 自动备份）
npm run setup:env -- gds-miniapp-env-12345

# Step 2：部署 4 个云函数到云开发（自动检测/安装 @cloudbase/cli）
npm run deploy:cloud                          # 真部署
npm run deploy:cloud:pack                     # 只打包不部署（产物在 dist/cloudfunctions/*.zip）

# Step 3：导出数据库迁移产物（MySQL + NoSQL 双形态）
npm run migrate:cloud
# 产物：
#   dist/migrate/mysql/all-in-one.sql    ← MySQL 服务（推荐）
#   dist/migrate/nosql/*.json            ← 云数据库 NoSQL 集合
```

**B3. 手动模式**（不想跑 cloudbase CLI）：`setup-env` 写入 ID → `deploy:cloud:pack` 打包 → 在云开发控制台"上传函数"逐个上传 zip → 数据库控制台"导入集合"选 JSON。

> 1. 微信开发者工具 → 云开发 → 创建环境（拿到 `env` ID）
> 2. 上方三条命令一键或拆开跑
> 3. 前端 `src/env.js`：`USE_MOCK = false` + `USE_CLOUD = true`

云函数清单：
- `processShareRebate` 订单支付后异步结算邀请人奖励
- `exportOrders` admin 导出订单 → xlsx 上传云存储
- `shopApprove` admin 审核店铺申请
- `createBooking` 院子预定（含房态二次校验）

## API 一览（与前端 mock 100% 对齐）

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| POST | /api/users/login | 微信登录（骨架期用 DEFAULT_OPENID） | 公开 |
| GET | /api/users/me | 当前用户资料 | 登录 |
| PUT | /api/users/me | 更新资料 | 本人 |
| GET | /api/users/me/invite | 邀请码+邀请数+累计奖励 | 本人 |
| POST | /api/users/me/bind-inviter | 一次性绑定推荐人 | 本人 |
| POST | /api/users/me/shop-apply | 提交开店申请 | 本人 |
| POST | /api/users/me/wallet/withdraw | 提现申请（满 50 元） | 本人 |
| GET | /api/wallet/ledger | 钱包流水 | 本人 |
| GET | /api/orders | 订单列表（?status=paid&scope=self） | 本人 |
| GET | /api/orders/:id | 订单详情 | 本人/owner |
| POST | /api/orders | 创建订单（自动算 share_rebate） | 本人 |
| POST | /api/orders/:id/pay | 支付（落分享奖励到 inviter） | 本人 |
| POST | /api/orders/:id/cancel | 取消未支付 | 本人 |
| POST | /api/orders/:id/confirm-receive | 确认收货 | 本人 |
| GET | /api/mgmt/orders | 后台订单列表（scope=self 过滤） | admin/owner |
| POST | /api/mgmt/orders/:id/ship | 后台发货 | admin/owner |
| POST | /api/mgmt/orders/:id/confirm-receive | 后台代确认收货 | admin/owner |
| POST | /api/mgmt/orders/:id/close | 后台关闭未支付 | admin/owner |
| GET | /api/mgmt/dashboard | 看板统计 | admin |
| GET | /api/admin/shop-apps | 店铺申请列表 | admin |
| POST | /api/admin/shop-apps/:id/approve | 通过申请 | admin |
| POST | /api/admin/shop-apps/:id/reject | 拒绝申请（带原因） | admin |
| GET | /api/admin/logs | 操作日志 | admin |
| GET | /api/admin/orders/export | 导出（mock 元数据，真实环境用云函数生成 xlsx） | admin |

## 4 张核心表

| 表 | 关键字段 | 用途 |
|---|---|---|
| **users** | id, openid, role, wallet_pending, wallet_total, invite_code, inviter_id, shop_status, shop_info, space_bg | 账号/角色/钱包/邀请/店铺资质/空间背景 |
| **wallet_ledger** | user_id, type, amount, before_balance, after_balance, memo, ref_order_id | 入账/出账/退款流水，追溯每分钱 |
| **invites** | inviter_id, invitee_id, invite_code | 推荐关系（users.inviter_id 是简化的快速索引） |
| **orders** | user_id, owner_id, inviter_id, total_amount, share_rebate_amount, status, express_company, express_no | 订单 + 店铺主 + 邀请人 + 物流 |

**外加 4 张关联表**（schema 已建好，P0 路由没接，后端就绪即可平滑迁移）：
- shop_applications（开店申请队列）
- admin_logs（管理操作日志）
- order_items（订单商品明细）
- posts / post_comments / foods / yards / bookings（保留 mock）

## 状态机与权限

### 订单状态机
`unpaid → paid(待发货) → shipped(已发货) → done(已完成)`，任何状态可 `→ closed`（仅 unpaid 直关）

### 权限矩阵
| 路径 | admin | owner/member | guest |
|---|---|---|---|
| /api/users/me | ✅ | ✅ | ❌（DEFAULT_OPENID 兜底 = u1000） |
| /api/admin/* | ✅ | ❌ 403 | ❌ 403 |
| /api/mgmt/orders?scope=self | 全量 | 自己 | 全量（骨架期无 role 限制） |
| /api/mgmt/orders（无 scope） | 全量 | 全量（演示） | 全量（演示） |
| /api/mgmt/dashboard | ✅ | ❌ 403 | ❌ 403 |

## 完整链路 demo（curl 一遍跑通分享奖励）

```bash
# 0. 准备：让 u1000 绑定 u1001 为推荐人
node -e "require('better-sqlite3')('./data/gds.db').prepare('UPDATE users SET inviter_id=? WHERE id=?').run('u1001','u1000')"

# 1. 登录拿 token
TOKEN=$(curl -s -X POST -d '{}' http://localhost:3000/api/users/login | jq -r .token)

# 2. u1000 下单 f3001（10% 让利 × 30% = 3% × 12800 = 384 分）
ORDER=$(curl -s -X POST -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"items":[{"foodId":"f3001","skuId":"f3001-s1","qty":1}],"address":{"name":"x","phone":"1","detail":"x"}}' \
  http://localhost:3000/api/orders)

OID=$(echo $ORDER | jq -r .id)
echo "订单：$OID，金额 $(echo $ORDER | jq -r .totalAmount) 分，分享奖励 $(echo $ORDER | jq -r .shareRebateAmount) 分"

# 3. 支付
curl -X POST http://localhost:3000/api/orders/$OID/pay

# 4. u1001 钱包 +384，ledger 多一条
node -e "const db=require('better-sqlite3')('./data/gds.db');console.log('u1001 wallet:',db.prepare('SELECT wallet_pending FROM users WHERE id=?').get('u1001'));console.log('ledger:',db.prepare('SELECT * FROM wallet_ledger WHERE user_id=?').all('u1001'));"
```

## 切换到真实后端（前端 1 行代码）

`src/env.js`：

```js
export const USE_MOCK = false                                              // ← 改这里
export const BASE_URL = 'http://localhost:3000/api'                       // ← 本地
// export const BASE_URL = 'https://api.gengdushe.com/miniapp/v1'         // ← 生产
```

然后：
```bash
cd gds-miniapp
npm run build:mp-weixin   # 重新构建
```

构建产物导入微信开发者工具即可，所有路由（除 yards/posts/foods/bookings）走真后端。

## 已知边界

- **P0 不接的路由**：yards / posts / foods / comments / bookings 仍走 mock。schema 已建，后端就绪后逐个替换 mock 路由即可
- **支付**：本地用 mock `/api/orders/:id/pay`（直接 unpaid→paid）；生产接 `wx.requestPayment` + 后端验签
- **JWT**：骨架期 token 无效时用 `DEFAULT_OPENID` 兜底。生产必须改成「无效 token 返 401」
- **管理员角色**：mock 阶段手动 `UPDATE users SET role='admin' WHERE id='u1000'`；生产由后端 `GET /users/me` 下发 role 字段
- **跨用户演示**：mock 阶段只有一个 mockUser 持久对象，分享奖励会累加到同一用户；生产用真实 userId 隔离
- **构建产物一致性**：删 `backend/data/gds.db` 即完整重置；删除前 `npm run db:seed` 备份

## 拿到云开发 ID 后的部署脚本（4 个）

| 命令 | 功能 |
|---|---|
| `npm run setup:env -- <envId>` | 一键把 CLOUD_ENV 同步写入 `src/env.js` 与 `backend/.env`，含格式校验+备份 |
| `npm run deploy:cloud` | 部署 4 个云函数（自动检测/安装 `@cloudbase/cli`） |
| `npm run deploy:cloud:pack` | 只打包到 `dist/cloudfunctions/*.zip`，手动上传控制台 |
| `npm run migrate:cloud` | 把 `gds.db` 导出为 MySQL SQL + NoSQL JSON 双形态 |
| `npm run deploy:all -- <envId>` | 上面三件事一键串起来（含交互式输入） |

脚本位置：`backend/scripts/`。失败会留 `.env.bak` / `env.js.bak`，随时回滚。

### 拿 ID 后的"3 行流程"（最快）

```bash
cd gds-miniapp/backend
npm install                                       # 首次装依赖（同时自动装 @cloudbase/cli）
npm run deploy:all gds-miniapp-env-12345          # 一键跑完：填ID + 部署4个云函数 + 导出数据
```

完成后登录 `src/env.js` 把 `USE_MOCK = false`，重跑 `npm run build:mp-weixin` 即可切真。
