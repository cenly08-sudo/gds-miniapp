# 耕读社 · 订院子 SKILL（微信 AI 开发模式）

这是「耕读小院 → 订院子」这条链路的完整 SKILL 实现，用于验证**微信 AI 开发模式**到底怎么落地。

一句话说明它做到了什么：**用户在微信 AI 对话框里说「想找个院子住一个月」，AI 就能完成 找院子 → 看详情 → 查房态 → 提交预订 的全过程，中间不需要跳出对话框。**

---

## 一、目录结构

```
gds-bookyard-skill/
├─ app.json                          # 接入配置（独立分包 + agent.skills）
├─ page-meta.json                    # 页面元数据（格式待与官方文档核对）
├─ README.md
├─ skills/
│  └─ book-yard/                     # 一个 SKILL = 一个独立分包
│     ├─ SKILL.md                    # 业务 SOP（给 AI 看的流程与铁律）
│     ├─ mcp.json                    # 接口声明（AI 判断调不调、怎么填参数的依据）
│     ├─ index.js                    # 把原子接口注册给运行时
│     ├─ apis/                       # 原子接口：真正干活的函数
│     │  ├─ searchYards.js
│     │  ├─ getYardDetail.js
│     │  ├─ checkAvailability.js
│     │  ├─ createBooking.js
│     │  └─ listMyBookings.js
│     ├─ components/                 # 原子组件：对话流里的 GUI 卡片
│     │  ├─ yard-list-card/
│     │  ├─ yard-detail-card/
│     │  └─ booking-card/
│     └─ utils/
│        ├─ env.js                   # 云环境 ID（需要你替换）
│        ├─ db.js                    # 数据访问层（mock / 云数据库可切换）
│        ├─ mock-yards.js            # 本地演示数据
│        └─ format.js
└─ cloudfunctions/
   └─ createBooking/                 # 写操作走云函数
      ├─ index.js
      └─ package.json
```

---

## 二、跑起来（4 步）

### 第 1 步：申请开发模式

两个入口任选：
- 网页端：微信公众平台 → 基础功能 → AI 能力 → 选择「开发模式」
- 小程序端：微信开发者助手 → 管理 → 微信 AI 管理 → 选择「开发模式」

内测阶段需要审核通过。**审核通过前，代码可以在开发者工具里跑，但不要合进正式版本提审。**

### 第 2 步：替换云环境 ID

打开 `skills/book-yard/utils/env.js`，把 `ENV_ID` 换成你自己的云开发环境 ID。

> 如果你暂时还没开云开发：保持 `utils/db.js` 里的 `USE_MOCK = true` 即可，用本地演示数据先把链路跑通，`createBooking` 会返回一个模拟订单号。

### 第 3 步：合并进你的小程序工程

1. 把 `skills/` 目录整体拷到小程序根目录
2. 把 `cloudfunctions/createBooking/` 拷到云函数目录并在开发者工具里上传部署
3. 把 `app.json` 里的 `subPackages`、`agent`、`lazyCodeLoading`、`cloud` 四段配置合并进你自己的 `app.json`

### 第 4 步：在开发者工具里试

打开 AI 调试面板，试着说：
- 「想找个院子住一阵子」
- 「亳州有没有书院」
- 「这个多少钱」（点过卡片之后）
- 「下个月 1 号开始住一个月」
- 「我订的院子怎么样了」

---

## 三、接云开发数据库

把 `utils/db.js` 里的 `USE_MOCK` 改成 `false`，然后建两个集合：

### `yards`（院子）

| 字段 | 类型 | 说明 |
|---|---|---|
| `yardId` | string | 唯一标识，**建议加唯一索引** |
| `name` | string | 院子名称 |
| `coverImage` | string | 封面图 |
| `images` | array | 图集 |
| `region` | string | 地域 |
| `address` | string | 详细地址 |
| `area` / `rooms` | string | 面积 / 房型 |
| `yardType` | string | `country_yard` / `city_villa` / `academy` / `branch` / `idle_house` |
| `yardTypeLabel` | string | 中文类型名 |
| `facilities` | array | 设施 |
| `description` | string | 描述 |
| `pricePerWeek` / `pricePerMonth` / `pricePerYear` | number | 三档价格 |
| `availablePeriods` | array | 可预订周期，如 `["month","year"]` |
| `tags` | array | 标签 |
| `status` | string | `available` / `offline` |

### `bookings`（预订单）

| 字段 | 类型 | 说明 |
|---|---|---|
| `yardId` | string | 关联院子 |
| `yardName` | string | 冗余存一份，便于列表直接展示 |
| `openid` | string | 下单用户（云函数自动注入） |
| `periodType` | string | `week` / `month` / `year` |
| `startDate` / `endDate` | string | `YYYY-MM-DD` |
| `contactName` / `contactPhone` | string | 联系人 |
| `amount` | number | 金额 |
| `status` | string | `pending` / `confirmed` / `completed` / `cancelled` |
| `payMode` | string | 一期固定 `offline` |
| `createTime` | date | 服务端时间 |

**建议索引**：`bookings` 建 `yardId + status` 复合索引（房态查询会高频打这个组合）。

---

## 四、这个实现里，几个刻意的设计

对照微信官方的「最佳实践」，有四个点值得团队注意：

**1. 权重意识**
官方给的注意力权重是：接口返回 `content`（5★）> `mcp.json` 的接口/参数 `description`（4★）> `SKILL.md`（3★）。所以本项目把最关键的行为约束**写进了接口返回的 content 里**，而不是只写在 SKILL.md。比如 `createBooking` 里那句「本次未下单，**请勿告诉用户预订成功**」——这条如果只写在 SKILL.md，AI 有可能忽略。

**2. 「事实 + 动作」两段式**
每个 `content` 都是先陈述事实（"已找到 3 个院子"、"该时间段已被订走"），再给下一步动作指令（"请展示列表卡片"、"请询问是否改期"）。只有动作没有事实，AI 容易跳过用户确认直接往下走。

**3. 参数优先用 ID**
`mcp.json` 里所有 `yardId` / `bookingId` 的描述都写明了「必须来自上游接口返回的原值，禁止编造」。官方文档指出，用自然语言传参极易出错。

**4. 服务端二次校验房态**
`createBooking` 在云函数里**又查了一次**房态。这不是多余——用户确认信息的那几分钟里，院子完全可能被别人订走。

---

## 五、上线前必须处理

- [ ] **开发模式仍在内测，暂未开放代码提审。** 相关代码不要合入正式版本提交审核。
- [ ] `utils/env.js` 的 `ENV_ID` 换成真实环境 ID
- [ ] `utils/db.js` 的 `USE_MOCK` 改为 `false`
- [ ] 真实房源数据入库（`mock-yards.js` 里的图片是占位路径，需换真实图）
- [ ] `cloudfunctions/createBooking` 部署到云端
- [ ] `page-meta.json` 的**字段格式请与官方文档核对**（本项目按公开资料整理，未经官方文档逐字校验）
- [ ] `app.json` 的 `agent.skills[].name` 与官方后台申请到的 SKILL 名称保持一致

---

## 六、已知不确定项（如实标注）

以下几处基于公开资料实现，**正式开发前请以微信官方文档为准**：

1. `page-meta.json` 的字段结构
2. `wx.modelContext.createSkill()` / `registerAPI()` / `sendFollowUpMessage()` 的具体签名
3. `components/*/index.json` 是否需要在 `mcp.json` 之外额外声明
4. 开发模式对云开发 `wx.cloud` 的支持范围

官方文档入口：`https://developers.weixin.qq.com/miniprogram/dev/ai/guide.html`
