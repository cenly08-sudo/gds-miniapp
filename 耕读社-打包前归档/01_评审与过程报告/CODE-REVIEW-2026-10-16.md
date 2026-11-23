# 耕读社小程序 · 代码审查与验收报告

审查人：DSH Agent（独立审查方）
审查日期：2026-10-16
审查对象：`C:\Users\Lenovo\WorkBuddy\2026-09-29-10-22-16\gds-miniapp`
基线提交：`7d11221 feat(security): 接入内容安全审核 —— UGC 类目上线的硬门槛`

---

## 一、验收结论（先说结论）

| 维度 | 结论 |
|---|---|
| **功能完整度（一期 P0）** | ✅ **通过** — 56 个页面、15 个后台模块，覆盖面显著超出 PRD 一期要求 |
| **可构建性** | ✅ **通过** — `npm run check` 62/62 文件通过；`npm run build:mp-weixin` → `DONE Build complete` |
| **可运行性** | ⚠️ **部分通过** — 前端可构建可预览；本地 Node 后端当前**无法启动**（见 D-1） |
| **安全（上架 blocker）** | ❌ **不通过** — 存在 3 项高危越权，其中 2 项已实测复现（见 A-1/A-2/A-3） |
| **合规（微信提审）** | ⚠️ **有风险** — 内容审核可被绕过，不满足 UGC 类目要求（见 A-1） |
| **总体建议** | **不上架**，先修 A-1/A-2/A-3 三项 blocker，再进入提审 |

> 一句话：**功能做得比要求的多，但安全做得比要求的少。** 前端完成度很高，后端鉴权是短板。

---

## 二、高危问题（上线 blocker）

### A-1 【严重】内容审核接口无鉴权，任何人可把违规内容"一键洗白"

**位置**：`backend/routes/security.js:328` 与 `:349`

```js
// 无 auth 中间件 —— 注释还写着"后台用"
router.post('/security/target/:type/:id/review', (req, res) => {
  const { status } = req.body || {}
  ...
  const text = status === 'pass' ? '人工放行' : '人工判定违规'
```

**实测复现**（本次审查真实发起，无任何 token）：

```
GET  /api/security/config                    -> HTTP 200
POST /api/security/media/submit              -> 200 {"auditStatus":"review"}   # 违规内容被转人工
POST /api/security/target/post/p9999/review  -> 200 {"ok":true,"updated":1,
                                                 "target":{"status":"pass","labels":["人工放行"]}}
```

**影响**：任何人（含未登录攻击者）可对自己被机审拦下的内容调用 `{"status":"pass"}` 完成放行。
这使得整套内容审核形同虚设 → **微信 UGC 类目审核必然不通过**。

**修复**：给这两个路由挂 `auth` + `adminOnly`，与 `routes/admin.js:28` 的写法保持一致。

---

### A-2 【严重】云函数 `orderAdmin` 零鉴权，普通用户可操作任意订单

**位置**：`backend/cloudfunctions/orderAdmin/index.js:5`

```js
 * 注意：角色校验由前端门禁负责；此处做状态合法性校验，避免非法跃迁。
```

代码只校验状态机（`unpaid→paid→shipped→done`），**完全没有校验调用者角色**。
第 12 行取到了 `OPENID` 却从未使用。

**影响**：任何登录用户可直接 `wx.cloud.callFunction({name:'orderAdmin', data:{action:'ship', orderId:'任意ID'}})`，
实现 **越权发货 / 越权关闭他人订单**。前端门禁（`utils/auth.js` 的 `requireRole`）对直连云函数的攻击者完全无效 —— 这是典型的 Broken Access Control。

**修复**：进入函数后立即 `db.collection('users').where({openid:OPENID})` 反查 `role`，
非 `admin`/`owner` 直接返回 403。可直接照抄 `shopApprove/index.js:14-18` 的写法（该项目已有正确范例）。

---

### A-3 【严重】云函数 `orderPay` 未校验订单归属（IDOR）

**位置**：`backend/cloudfunctions/orderPay/index.js:21-33`

```js
const orderRes = await db.collection('orders').doc(orderId).get()
const order = orderRes.data
if (!order) return { ok: false, code: 404, message: '订单不存在' }
if (order.status !== 'unpaid') return { ok: false, code: 409, ... }   // 只校验状态
// ❌ 从未校验 order.openid === OPENID
...
if (!cfg) {
  // 演示模式：直接标记已支付
  await db.collection('orders').doc(orderId).update({ data: { status: 'paid', paidAt: Date.now() } })
```

**影响**：拿到或猜到他人 `orderId` 即可**把他人订单标记为已支付**。
当前「演示模式」下直接白嫖；商户号接入后则可能触发真实的支付状态错乱。

**修复**：在状态校验前加 `if (order.openid !== OPENID) return { ok:false, code:403, message:'无权操作该订单' }`。

---

### A-4 【严重】`upload.js` 信任前端传入的 userId

**位置**：`backend/routes/upload.js:34-41`（注释已自认）

```js
 * 生产期：改为从 Authorization: Bearer <jwt> 解出，禁止信任前端传值
 *        —— 否则用户可以伪造成别人的 id，把文件写到别人的目录下
function currentUserId(req) {
  return (req.body && req.body.userId) || req.query.userId ||
         req.headers['x-user-id'] || 'u1000'
}
```

**影响**：任意用户可伪造成他人 ID 获取上传凭证，文件写入他人目录；并可通过伪造 `x-user-id: u1000` 绕过所有归属概念。

**修复**：改用 `req.user.id`（`auth` 中间件已能提供），删除 header/body 取值分支。

---

## 三、中危问题

### B-1 鉴权兜底逻辑等于"无 token 即登录"

**位置**：`backend/middleware/auth.js:17-24`

```js
// 骨架期：token 无效或缺失时，用 DEFAULT_OPENID 兜底
if (!payload) {
  const openid = process.env.DEFAULT_OPENID || 'u1000'
  const user = db.prepare('SELECT * FROM users WHERE openid = ? OR id = ?').get(openid, openid)
  if (!user) return res.status(401).json({ code: 401, message: '用户不存在' })
  req.user = rowToUser(user)   // ← 无 token 直接获得身份
  return next()
}
```

**影响**：所有走 `auth` 的接口在无 token 时都会以 `u1000` 身份通过。
本次核查 `u1000` 是 `role: 'member'`（非 admin），所以暂未直接构成提权到管理员 —— 但这是**测试期便利逻辑泄漏到生产**的典型模式，一旦 `DEFAULT_OPENID` 被改指 admin 用户即为完全沦陷。

**修复**：仅在 `NODE_ENV !== 'production'` 时启用兜底；生产环境 token 缺失直接 401。

### B-2 单帖音乐限制（PRD 明确要求）未见实现

PRD §4.1 与验收标准明确要求：**单帖 ≤5 首音乐、单曲 ≤10 分钟，超限拒绝保存**。
本次审查未在 `src/pages/post-edit/`、`src/api/post.js`、`backend/routes/posts.js` 中发现对应校验。
**需确认是否为有意延后**；若 PRD 仍要求，属功能缺口。

### B-3 后端当前无法启动（原生模块 ABI 不匹配）

```
Error: The module 'better_sqlite3.node' was compiled against a different Node.js version
using NODE_MODULE_VERSION 127. This version of Node.js requires NODE_MODULE_VERSION 137.
```

本机 Node 为 v24.19.0，而 `better-sqlite3` 编译于 Node 22。
**影响**：`npm run backend:dev` / `npm run dev:all` 当前直接失败，本地全链路联调无法进行。
**修复**：`cd backend && npm rebuild better-sqlite3`，或在仓库加 `.nvmrc` 锁定 Node 22。

### B-4 演示服务器 IP 硬编码 + 无鉴权暴露到局域网

**位置**：`scripts/serve-h5.cjs:59-62`

```js
server.listen(PORT, '0.0.0.0', () => {
  console.log('[serve-h5] LAN:  http://192.168.1.5:' + PORT)
```

- IP `192.168.1.5` 硬编码在启动日志（截图中的二维码亦基于此值）。当前恰好与本机 WLAN 地址一致，**换网络即失效**。
- 服务绑定 `0.0.0.0`，同网段任何设备可访问全部演示数据。

**修复**：启动时用 `os.networkInterfaces()` 动态取 IP；演示完毕及时停止（当前 8848 端口仍在监听，PID 24116）。

---

## 四、低危 / 建议

| 编号 | 问题 | 位置 |
|---|---|---|
| C-1 | `CLOUD_API_KEY` 硬编码在源码（JWT 形制，含 `is_system_admin:true`），构建后进入小程序包可被提取 | `src/env.js:42` |
| C-2 | `backend/.env` 含 `JWT_SECRET=local-dev-only-change-me`，与 `.env.bak` 同时存在，需确认未被提交 | `backend/.env` |
| C-3 | `CORS_ORIGIN=*` 且 `server.js` 注释「生产请收紧」，上线前须改为白名单 | `backend/.env:7` |
| C-4 | `utils/security.js` 中 `realCheckText` 在接口失败时**降级放行**（`resolve({pass:true})`），与文件头注释「调用失败默认转人工」自相矛盾 | `src/utils/security.js:85-94` |
| C-5 | `queryAuditStatus` 查不到即返回 `pass`，注释称「宁可漏拦」——提审场景下方向偏乐观 | `src/utils/security.js:244-252` |
| C-6 | 30 天 JWT 有效期偏长，无刷新/吊销机制 | `backend/.env:4` |

---

## 五、做得好的部分（应予肯定）

审查不是只挑错，以下实现质量明显高于同类骨架项目：

1. **云函数安全实践并非普遍缺失** —— `myData`（按 openid 隔离）、`exportOrders`（反查 role 校验 admin）、`shopApprove`（同）、`getUploadToken`（一律取 OPENID，注释明确「绝不接受前端传入」）**四者鉴权正确**。问题在于执行**不一致**：最关键的支付与后台操作恰是裸奔的。修复时应以这四个为范本统一。
2. **内容审核的异步设计理解正确** —— `utils/security.js` 文件头准确指出微信 `mediaCheckAsync` 是异步回调、不可同步阻塞用户，并明确「绝不能让用户卡在 loading 上」。这是对微信能力的正确认知。
3. **订单状态机严谨** —— 明确 `unpaid→paid→shipped→done→closed` 且「仅 unpaid 可取消」，云函数侧做了非法跃迁拦截。
4. **工程纪律好** —— 版本锁定（README 注明「勿升级」，含 `uni-stacktracey` 版本号不同步的坑）、`npm run verify` 一条龙、主包 2MB 红线意识、必备踩坑清单。
5. **文档诚实** —— README §七「待用户补齐」如实列出 AppID/域名/资质等外部依赖，未粉饰。

---

## 六、修复优先级

| 优先级 | 项 | 预估 |
|---|---|---|
| **P0（上架前必须）** | A-1 审核接口加鉴权 | 15 分钟 |
| **P0** | A-2 `orderAdmin` 加角色校验 | 20 分钟 |
| **P0** | A-3 `orderPay` 加归属校验 | 10 分钟 |
| **P0** | A-4 `upload.js` 改用 `req.user.id` | 20 分钟 |
| **P1（提审前）** | B-1 `auth` 兜底限开发环境 | 15 分钟 |
| **P1** | B-3 `npm rebuild better-sqlite3` 恢复后端可启动 | 5 分钟 |
| **P1** | C-4 `security.js` 降级策略改为「转人工」 | 10 分钟 |
| **P2** | C-1 `CLOUD_API_KEY` 移入云函数 | 40 分钟 |
| **P2** | B-4 演示脚本动态取 IP | 10 分钟 |
| **P2** | B-2 确认音乐限制是否仍需实现 | 待定 |

---

## 七、复验方式

修复后建议按此顺序复验（各项均可复现）：

```bash
# 1. 静态 + 构建
cd gds-miniapp && npm run verify          # 期望：0 失败 + DONE Build complete

# 2. 后端可启动（B-3 修复后）
cd backend && npm rebuild better-sqlite3 && npm run dev

# 3. 越权复验（A-1）—— 期望返回 401/403 而非 200
curl -X POST http://localhost:3000/api/security/target/post/p9999/review \
     -H "Content-Type: application/json" -d "{\"status\":\"pass\"}"
# 修复前：200 {"ok":true,...,"status":"pass"}   ← 本次实测结果
# 修复后：401 或 403

# 4. 云函数越权复验（A-2/A-3）
#    在开发者工具 console 中以非 admin 身份调用：
#    wx.cloud.callFunction({name:'orderAdmin', data:{action:'ship', orderId:'<他人订单>'}})
#    期望：{ok:false, code:403}
```

---

## 八、审查范围声明

**已审查**：`src/` 全部 56 页面 + 28 组件 + utils（security/auth/cloud/pay/upload/request）；
`backend/` 全部 9 路由 + 15 云函数 + 鉴权中间件 + schema；工程脚本与环境配置。

**未覆盖**（建议后续补充）：
- 真机运行与微信开发者工具内的实际交互验证
- 支付链路端到端（无商户号，仅静态审查）
- 性能与主包体积实测（README 称 1852K，本次未复测）
- PRD 逐条功能点比对（本次聚焦安全与质量，功能覆盖度按 README 自述采信）

---

*本报告所有"实测复现"结论均在本机真实执行；所有"位置"引用均指向实际读取的代码行。*

---

# 附录：修复复验记录（2026-10-16 第二轮）

复验人：DSH Agent　复验对象：P0 四项修复

## 复验方法说明

`better-sqlite3` 在本机 Node 24 下无预编译包、且无 VS 工具链，本地后端**无法正常启动**。
为不依赖环境即可验证真实路由代码，采用 `Module._load` 注入内存 stub 顶替数据库层，
**加载并运行的是仓库中实际被修改的 `routes/security.js` 与 `middleware/auth.js`**。

> ⚠️ 复验过程中曾因**测试夹具失真**（stub 恒定返回 admin 用户，导致 `adminOnly` 被绕过）
> 误判 A-1「仍可打穿」。改用按 `payload.id` 返回对应用户的夹具后复测，确认为夹具问题，
> **A-1 实际修复有效**。此处如实记录，以免后续复核被错误结论误导。

## 复验结果

| 项 | 验证方式 | 修复前 | 修复后 | 结论 |
|---|---|---|---|---|
| **A-1** | 无 token POST 复审接口 | `200 {"status":"pass"}` | `401 未登录` | ✅ 通过 |
| **A-1** | 伪造 token | — | `401 登录状态已失效` | ✅ 通过 |
| **A-1** | **member 角色**复审他人内容 | 可放行 | **`403`，状态仍为 `review`** | ✅ 通过 |
| **A-1** | admin 复审（防误杀） | — | `200`，状态转 `pass` | ✅ 通过 |
| **A-2** | 代码审查 + 权限模型核对 | 零角色校验 | 服务端反查 OPENID；`ship` 仅 admin，`confirmReceive`/`close` 限买家本人或 admin | ✅ 通过 |
| **A-3** | 代码审查 + 字段一致性 | 无归属校验 | `order.openid !== OPENID` → `403` | ✅ 通过 |
| **A-4** | 路由挂载核对 | 信任前端 `userId` | `/upload/policy` 挂 `auth`，仅取 `req.user.id` | ✅ 通过 |
| **B-1** | 中间件逻辑核对 | 无 token 即放行 | 默认 401；兜底需显式 `AUTH_DEV_FALLBACK=1` | ✅ 通过 |
| 构建 | `npm run verify` | — | 62/62 通过 + `DONE Build complete` | ✅ 通过 |

## A-2 附带改进（超出要求）

原要求仅「加角色校验」，实际实现为**分级权限模型**：
- `ship`（发货）→ 仅 admin
- `confirmReceive`（确认收货）/ `close`（关闭）→ 买家本人 **或** admin

比原方案更贴合业务。字段一致性已核对：`orderCreate` 写入 `openid`，与 `orderAdmin`/`orderPay` 读取的字段名一致。

## 仍未解决

| 项 | 状态 | 影响 |
|---|---|---|
| **B-3** 后端无法启动 | ❌ 未修复 | 本地全链路联调不可用；`npm rebuild` 失败（缺 VS 工具链），需装 Node 22 或 VS Build Tools |
| **C-1** `CLOUD_API_KEY` 硬编码 | ❌ 未修复 | 构建产物可提取密钥 |
| **B-2** 单帖≤5首/单曲≤10分钟 | ❓ 未见实现 | PRD 明确要求，需确认是否延后 |
| **B-4** 演示脚本 IP 硬编码 | ❌ 未修复 | `serve-h5.cjs:61` |

## 复验结论

**P0 四项 blocker 全部解除**，安全层面已具备进入提审准备的条件。
但 B-3 影响本地联调、C-1 涉及密钥外泄，建议在**正式提审前**一并处理。
