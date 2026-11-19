# Web 运营管理后台 · 部署与运营手册

> 面向一期上线后的运营人员：在电脑浏览器里发布/管理商品、处理订单发货、审核内容与店铺资质。
> 后台与小程序**共用同一套云数据库**，改完立即在小程序生效。
> 版本：v1.2 ｜ 更新：2026-11-18

---

> ## 🟢 2026-11-18 云端全部就绪（可直接使用）
>
> 云函数、网关、管理员账号、静态页**全部部署并实测打通**：
>
> | 项 | 状态 | 值 / 备注 |
> |---|---|---|
> | `webAdmin`/`auditAdmin`/`shopApprove` 云函数 | ✅ 已部署 | 此前漏登记进打包脚本，云端一直搜不到，本次已补 |
> | `WEBADMIN_SECRET` | ✅ 已配 | 值在 `backend/.env`，勿外泄；改它会使所有登录态失效 |
> | `web_admins` 集合 | ✅ 已建 | 已有 1 个 super_admin 账号（大卫哥哥） |
> | HTTP 访问路径 | ✅ `/webAdmin` | 见下方完整 URL |
> | 登录链路 | ✅ 实测 | 真实账号登录返回 token + 12h 有效期 |
> | 管理员账号 | ✅ 已建 | 账号 `admin`，绑定 openid `oiID4xcz...`（大卫哥哥），role=`super_admin` |
> | 账号管理（创建/停用/重置/删除运营者） | ✅ 已完成 | 仅 super_admin 可见/可用，见 §2.1 |
> | 静态页 + `config.js` | ✅ 已部署 | 公网可访问，见下方网址 |
>
> **🌐 后台访问地址（直接浏览器打开）：**
> ```
> https://gengdushe166-d8go6gztgb6805c4f-1511348659.tcloudbaseapp.com/
> ```
> **登录账号：`admin`　初始密码：`Gds@2026Admin`**（登录后请到「账号设置」改掉）
>
> **网关 URL（已填进 `config.js` 的 `GATEWAY_URL`）：**
> ```
> https://gengdushe166-d8go6gztgb6805c4f.service.tcloudbase.com/webAdmin
> ```
> （结尾不带 `/`）
>
> ### 权限模型
> - `super_admin`（1 个，大卫哥哥）：全部权限 + **账号管理**（创建/停用/重置密码/删除运营者、分配角色、绑定 openid）。不能降级/删除最后一个 super_admin，不能删自己。
> - `admin`（运营者）：只管业务（商品/订单/审核/店铺），**看不到也进不了**账号管理页（前端隐藏 + 后端 403 双保险）。
>
> ⚠️ 踩坑记录：
> 1. `webAdmin` 走 HTTP 访问服务时，POST 的 JSON 在 `event.body` 里、`event.action` 为空——已在入口加 body 解析（v1.1 修复）。
> 2. `UpdateFunctionCode` 后云接入路径可能短时指向旧代码/失效，如遇异常重绑路径（先删后建，有冷却期，`APICreated` 就重试到 OK，并用 `list-gw.cjs` 确认）。
> 3. **云密钥 node-sdk 直连时 `add({data:doc})` 会静默丢字段**（只留 `_id`）——`init-web-admin.cjs` 已改为「先建空记录 → `where({_id}).update()` 写字段」并加回读校验。但**云函数内 wx-server-sdk 不受影响**（`add({data:doc})` 正常），两者别混用。
> 4. `tcb`（CloudBase CLI）默认登录态可能是别的账号，报 `Env not exist in your account` 时先 `tcb logout` 再用 `.env` 云密钥 `tcb login --apiKeyId <id> --apiKey <key>` 登录。

---

## 0. 架构一览（先看懂再操作）

```
运营人员浏览器
   │  账号密码登录（HMAC token，12h）
   ▼
Web 后台静态页（腾讯云静态托管，默认域名 xxx.tcloudbaseapp.com）
   │  POST { action:'call', module, data:{...} }
   ▼
webAdmin 云函数【唯一开 HTTP 访问服务】
   │  验 token → 查 web_admins → 注入可信 openid
   ▼
goodsAdmin / orderAdmin / shopApprove / auditAdmin / dataQuery
   │  内部 callFunction（不开 HTTP，小程序端 OPENID 鉴权照常）
   ▼
云数据库（与小程序同源）
```

**为什么这样设计**：小程序云函数靠微信注入的 `OPENID` 鉴权，Web 后台走 HTTP 访问时 `OPENID` 恒为空。所以加一层网关，用账号密码验明运营身份后，以管理员微信身份（`bindOpenid`）内部调用现有云函数——业务逻辑零改动，安全边界清晰。

**安全要点**：
- 只有 `webAdmin` 开 HTTP 访问服务，其余函数一律不开 → 外部无法直连管理函数。
- 运营账号密码 scrypt 加盐存储，token 服务端 HMAC 签名，前端无法伪造身份。
- token 存 sessionStorage（关标签页即失效），不落 localStorage。

---

## 1. 部署云函数

### 1.1 需要部署的函数

| 函数 | 作用 | 本次是否新增/改动 |
|---|---|---|
| `webAdmin` | 后台网关（登录/鉴权/转发） | **新增** |
| `auditAdmin` | 内容审核队列/复核/回写 | **新增** |
| `orderAdmin` | 订单发货/关闭（补了可信 openid 兜底） | 改动 |
| `shopApprove` | 店铺审核（补兜底 + list + 字段兼容） | 改动 |
| `dataQuery` | 通用查询（补了可信 openid 兜底） | 改动 |
| `goodsAdmin` | 商品管理（已支持可信 openid，无需改） | 复用 |

### 1.2 设置网关密钥（必做）

`webAdmin` 依赖环境变量 `WEBADMIN_SECRET` 签 token。**不配就无法登录**，且绝不退回弱默认。

在腾讯云云开发控制台 → 云函数 → `webAdmin` → 配置 → 环境变量，添加：

```
WEBADMIN_SECRET = 一串长随机字符串（建议 32 位以上，如 openssl rand -hex 32 生成）
```

> 记下这串值但不要外泄。改了它，所有已登录 token 立即失效（需重新登录）。

### 1.3 部署命令

在 `backend/` 目录执行（脚本读 `.env`，指向线上环境 `gengdushe166-...`，**不要用 deploy-one.cjs，那个硬编码了废弃旧环境**）：

```bash
cd backend
node scripts/deploy-tcb-direct.js webAdmin auditAdmin orderAdmin shopApprove dataQuery goodsAdmin
```

看到每个函数前面 `✓` 即成功。部署后到控制台确认 6 个函数都在、状态正常。

> `config.json` 里 `openapi` 权限：`goodsAdmin` 需要 `security.msgSecCheck`（已有），其余函数空即可。

---

## 2. 初始化运营账号（必做，仅一次）

运营账号存在云数据库 `web_admins` 集合，密码加盐哈希，需用脚本写入。

### 2.1 前提：确认绑定的管理员 openid

Web 后台所有管理动作以绑定账号的身份落到业务数据上。该账号必须是 `users` 集合里 `role='admin'` 的微信用户。

可在云开发控制台 → 数据库 → `users` 集合，找到管理员记录，复制其 `openid` 和确认 `role='admin'`。

### 2.2 执行初始化脚本

在 `backend/` 目录：

```bash
node scripts/init-web-admin.cjs <账号> <密码> <绑定的admin微信openid> [显示名]
```

例如：

```bash
node scripts/init-web-admin.cjs admin 'Gds@2026strong' oABC123xxxxxxxx 张运营
```

脚本会：
- 校验绑定的 openid 在 `users` 集合且 `role='admin'`（绑错会拒绝，防止后台无权操作）
- scrypt 加盐哈希密码（不存明文）
- 写入 `web_admins` 集合（同账号覆盖式重置）

要重置密码或换绑定账号，重跑此命令即可。

> ✅ **当前线上已执行**：`admin` / 绑定 `oiID4xcz...`（大卫哥哥）/ role=`super_admin`。
> 一般运营无需再跑此脚本——日常增删运营者走下面的后台界面。

### 2.3 日常账号管理（在后台界面操作，不用脚本）

超级管理员登录后，左侧「系统 → 账号管理」可以：

| 操作 | 说明 |
|---|---|
| 新建运营者 | 填账号/初始密码/显示名；可指定绑定的微信 openid（决定其业务操作以哪个 admin 身份落库，一般留空用主管理员身份） |
| 停用 / 启用 | 停用后该账号立即无法登录（已签发的 token 也会在下次请求被拒） |
| 重置密码 | 管理员直接给运营者设新密码，运营者下次登录用新密码 |
| 删除 | 不可删自己、不可删最后一个 super_admin |

**权限边界（前端隐藏 + 后端 403 双保险）**：
- 只有 `role='super_admin'` 才看得到「账号管理」菜单、才能调账号管理接口。
- 普通运营者（`admin`）即使手改地址栏 `#admins` 也会被挡回看板；直接调后端接口返回 `403 仅超级管理员可管理账号`。
- 新建的运营者固定是 `admin` 角色，系统不允许通过界面创建/提升第二个 super_admin（防止权限扩散）。

后端接口（网关直接 action，仅 super_admin）：`adminList` / `adminCreate` / `adminUpdate` / `adminResetPassword` / `adminRemove`，实现在 `webAdmin/index.js`。

---

## 3. 开通 webAdmin 的 HTTP 访问服务

Web 后台要能公网调用网关，需给 `webAdmin` 开 HTTP 访问服务，拿到一个腾讯云默认域名地址。

1. 云开发控制台 → 云函数 → `webAdmin` → **HTTP 访问服务**（或「触发管理」→「HTTP 访问服务」）
2. 开通后记下完整访问路径，形如：
   ```
   https://gengdushe166-xxx.ap-shanghai.app.tcloudbase.com/webAdmin
   ```
   （**结尾不要带 `/`**）
3. **务必确认其余 5 个函数（goodsAdmin/orderAdmin/shopApprove/auditAdmin/dataQuery）没有开 HTTP 访问服务** —— 它们只允许被小程序 `callFunction` 和网关注入调用。这是安全边界，开了等于把管理接口暴露到公网。

---

## 4. 部署 Web 后台静态页

### 4.1 本地构建

在项目根目录（复用根工程的 Vue/Vite 依赖，无需额外安装）：

```bash
npm run build:web
```

产物在 `dist/web-admin/`，包含：
```
index.html
config.js      ← 运行时配置，部署后可直接改
assets/*.js / *.css
```

### 4.2 上传静态托管

1. 云开发控制台 → **静态网站托管** → 上传 `dist/web-admin/` 里的**全部文件**（保持目录结构）
2. 开通后得到默认域名，形如 `gengdushe166-xxx.tcloudbaseapp.com`
3. 该域名**腾讯云已备案**，一期无需自有域名、无需域名 ICP 备案

### 4.3 填入网关地址

编辑静态托管里的 `config.js`（改完立即生效，不用重新构建）：

```js
window.__WEBADMIN_CONFIG__ = {
  GATEWAY_URL: 'https://gengdushe166-xxx.ap-shanghai.app.tcloudbase.com/webAdmin',
}
```

填第 3 步拿到的 `webAdmin` HTTP 访问地址。

### 4.4 本地开发预览（可选）

```bash
npm run dev:web
```

浏览器打开 `http://127.0.0.1:5199`。本地调试时把 `web-admin/public/config.js` 的 `GATEWAY_URL` 临时填成云端网关地址。

---

## 5. 端到端验证清单

部署完成后按顺序验证，全通过才算就绪：

| # | 验证项 | 预期 |
|---|---|---|
| 1 | 打开后台域名 | 出现登录页 |
| 2 | 用初始化账号登录 | 进入数据看板，右上角显示账号名 |
| 3 | 刷新页面 | 保持登录（sessionStorage 未关标签页） |
| 4 | 商品管理 → 新建商品 | 填写保存后列表出现该商品 |
| 5 | 商品 上架/下架 | 状态切换，小程序端同步可见/隐藏 |
| 6 | 订单管理 → 待发货 → 发货 | 填单号后状态变「已发货」，小程序可看到物流 |
| 7 | 内容审核 → 通过/下架 | 帖子审核状态变化，小程序可见性同步 |
| 8 | 店铺审核 → 通过 | 店主可开始发布商品 |
| 9 | 账号设置 → 改密码 | 提示重新登录，新密码可登录 |
| 10 | 退出登录 | 回到登录页，后退无法访问内部页 |

---

## 6. 运营人员使用说明

### 6.1 商品发布流程

1. 进入「商品管理」→ 右上角「新建商品」
2. 填写名称、类目、售价（元）、库存、产地、规格等
3. **图片必须填公网 https 地址**（CDN 上传后的地址），每行一个；本地路径会被服务端拒绝
4. 需要多规格的添加 SKU；检测报告说明写在「商品详情」
5. 勾选「立即上架」→ 保存 → 小程序立即展示
6. 名称/详情变更会触发文本安全审核；图片由异步媒体审核把关

> 金额输入用「元」，系统自动转「分」存储（与小程序一致）。

### 6.2 订单发货

1. 「订单管理」→ 筛选「待发货」
2. 点「发货」→ 选快递公司、填真实单号 → 确认
3. 订单状态自动变「已发货」，小程序端可见物流信息

### 6.3 内容审核

- 审核队列列出 `pending/review/risky` 的内容（帖子/商品/院子）
- 「查看详情」看命中的媒体任务和标签
- 「通过」→ 内容恢复公开；「下架」→ 判定违规，业务对象同步下架
- 只有 `pass` 状态对普通用户可见，其余仅作者可见

### 6.4 店铺资质审核

- 待审核列表点「查看资质」核对营业执照图
- 通过 → 店主获得发布商品权限；拒绝 → 填原因

---

## 7. 红线与注意事项

1. **只给 webAdmin 开 HTTP 访问服务**，其余管理函数开了等于把后台暴露公网。
2. `WEBADMIN_SECRET` 必须配置且保密；泄露后立即更换并重置所有登录态。
3. 运营账号绑定的 openid 必须是真实 admin，否则所有业务操作会被目标函数 403 拒绝。
4. 图片必须是公网 https 地址——这是云写入闸的硬要求，也是内容审核能跑的前提。
5. `config.js` 的网关地址写错会「无法连接服务器」，改它不用重新构建，但**清浏览器缓存**后才生效。
6. 后台与小程序共用云数据库，误删/误下架会直接影响线上用户，操作前确认。
7. 二期开放多商户、上独立域名后，可再评估是否需要更细的 RBAC 与操作审计。

---

## 8. 相关文档

- `云函数部署清单-提审前.md` — 小程序侧云函数部署
- `审核回调地址接入-操作清单.md` — 微信审核回调接入（NODE/云函数两条路线）
- `小程序备案SOP.md` — 备案与提审节奏
