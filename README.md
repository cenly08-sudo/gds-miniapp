# 耕读社小程序 · 开发代码库

> **内容社区 + 健康食材电商 + 耕读小院预定**，微信/支付宝小程序 + APP 三端。  
> 本仓库包含两套**互不混编**的工程，加上完整后端 P0 骨架。

## 仓库结构

```
.
├── gds-miniapp/                       # ① uni-app 三端主工程（微信/支付宝/APP）
│   ├── src/                           # 源码
│   │   ├── pages/                     # 30+ 个页面（含 mgmt/ 后台 15 页 + cs/ 待建）
│   │   ├── components/                # 9 个复用组件（gds-* 前缀）
│   │   ├── api/                       # 7 个接口集中层（user/order/food/yard/post/mgmt/...）
│   │   ├── store/                     # pinia（user/cart/app）
│   │   ├── utils/                     # request/auth/storage/format/security/privacy
│   │   ├── mock/                      # 本地假数据 + 路由分发（一期离线演示）
│   │   ├── constants/                 # 状态机/角色/MGMT_MODULES 等
│   │   ├── App.vue                    # 接收 inviter 绑定推荐关系
│   │   ├── env.js                     # 三模式开关（USE_MOCK / BASE_URL / CLOUD_ENV）
│   │   └── pages.json                 # 路由与分包
│   ├── backend/                       # ② P0 后端骨架（Node + Express + SQLite + JWT）
│   │   ├── routes/                    # users / orders / admin（23 个 API）
│   │   ├── db/                        # schema.sql + 4 张核心表 + 关联表
│   │   ├── cloudfunctions/            # 4 个云函数骨架（待云开发部署）
│   │   └── scripts/                   # 部署脚本（setup-env / deploy-cloud / migrate / deploy-all）
│   └── dist/build/                    # 微信/H5 构建产物（在 .gitignore）
│
├── gds-bookyard-skill/                # ③ 微信原生 SKILL 分包（订院子垂直切片）
│   ├── skills/book-yard/              # SKILL 四件套
│   └── cloudfunctions/createBooking/  # 写操作云函数
│
├── 耕读社小程序-功能清单工作台.html    # 产品需求文档
├── 耕读社-订院子SKILL-对话演示.html    # SKILL 对话演示
├── 耕读社-角色权限体检与改造报告.md    # 角色权限层落地记录
└── 耕读社-分角色管理后台功能矩阵.md    # 后台功能矩阵
```

## 快速开始

### ① uni-app 三端主工程（gds-miniapp）

```bash
cd gds-miniapp
npm install
npm run build:mp-weixin      # 微信小程序 → dist/build/mp-weixin
# 或开发模式
npm run dev:mp-weixin        # 监听变更
```

构建后用**微信开发者工具**导入 `gds-miniapp/dist/build/mp-weixin` 运行。
- AppID：`wx7a6801fcd5db5e95`（已配置在 manifest.json）

### ② P0 后端骨架（gds-miniapp/backend）

```bash
cd gds-miniapp/backend
cp .env.example .env         # 默认配置即可
npm run db:reset             # 重建 SQLite + 演示种子
npm run dev                   # 启动后端 → http://localhost:3000
```

前端切换到真后端：编辑 `src/env.js` 把 `USE_MOCK = false`，重跑构建。

### ③ 拿到 CLOUD_ENV ID 后的一键部署

```bash
cd gds-miniapp/backend
npm install
npm run deploy:all gds-miniapp-env-12345   # 填ID + 部署4云函数 + 迁移数据库
```

详见 `backend/README.md`。

### ④ 微信 AI SKILL（gds-bookyard-skill）

微信原生分包，独立维护。详见 `gds-bookyard-skill/README.md`。

## 模块清单

| 模块 | 状态 | 说明 |
|---|---|---|
| M1 我的空间 | ✅ | 图文发帖 + 主题引导 + 背景音乐 + 点赞/评论/转发 |
| M2 耕读广场 | ✅ | 达标帖子自动入池（浏览/点赞/分享 任一≥10），分类+排序+榜单 |
| M3 健康食材 | ✅ | 107 种药食同源食材（待真灌）+ 加购/下单/团购/检测报告 |
| M4 耕读小院 | ✅ | 瀑布流浏览 + 沉浸式看图（小红书/soul 风） + 在线预定（周/月/年） |
| M5 通用底座 | ✅ | 账号/角色/会员/消息/搜索/埋点 |
| M6 后台管理 | ✅ | 15 个后台页 + 分角色模块过滤 + admin 独享 |
| M7 AI 接入 | 🚧 | 微信 AI 自动模式已开 + SKILL 分包已建 + 后端 AI 调用待物料 |
| 分享奖励 | ✅ | 让利×30% 自动结算 + 钱包 + 流水 + 提现门槛 50 |
| 内容安全 | ✅ | mock 黑名单 → 真实环境切 wx.checkTextSecurity |
| 隐私弹窗 | ✅ | 通用组件就绪，AI 客服页可直接用 |

## 约定（项目工程纪律）

- **两套工程互不混编**：`gds-miniapp/`（uni-app 三端）↔ `gds-bookyard-skill/`（微信原生 SKILL 分包）
- **改完 src/ 必须重跑构建**：`npm run build:mp-weixin` / `build:h5`。静态语法检查查不出跨文件导入错误
- **构建产物在 .gitignore**：dist/、node_modules/、backend/.env、backend/data/*.db 均不入库
- **真后端切换**：`src/env.js` 的 `USE_MOCK` 开关 + `CLOUD_ENV` ID

## 技术栈

| 层 | 选型 |
|---|---|
| 前端 | uni-app 3.0.0-5020620260917001（Vue 3 + Vite），一套代码出微信/支付宝小程序 + APP |
| 状态 | pinia |
| 样式 | SCSS + 全局变量 + easycom 组件约定 |
| 数据 | mock 假数据（一期）/ 本地 Node + SQLite 后端（二期）/ 微信云开发（三期） |
| AI | 微信 AI 自动模式（一期）+ 开发模式 SKILL（二期） |
| 后端 | Node 18+ / Express 4 / better-sqlite3 / JWT |
| 部署 | 5 个 npm 命令一键填 ID + 部署云函数 + 迁移数据库 |

## 文档

- [产品需求工作台（可勾选）](耕读社小程序-功能清单工作台.html)
- [角色权限体检与改造报告](耕读社-角色权限体检与改造报告.md)
- [分角色管理后台功能矩阵](耕读社-分角色管理后台功能矩阵.md)
- [SKILL 对话演示](耕读社-订院子SKILL-对话演示.html)
- [后端 README](gds-miniapp/backend/README.md)