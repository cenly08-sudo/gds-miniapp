# 耕读社小程序 · 开发代码库

> 耕读社小程序：内容社区 + 健康食材电商 + 耕读小院预定（微信/支付宝小程序 + APP）。
> 本仓库包含两套**互不混编**的工程。

## 仓库结构

```
.
├── gds-miniapp/                 # ① uni-app 三端主工程（微信/支付宝/APP）—— 日常开发在这里
│   ├── src/                     # 源码
│   │   ├── pages/               # 17 个页面（index/food/order/yard/mine/space/plaza/post）
│   │   ├── components/          # 复用组件（gds-yard-card/gds-food-card/gds-sku-popup/gds-audio-bar）
│   │   ├── mock/                # 本地假数据 + 路由分发
│   │   ├── api/                 # 接口层（order.js/yard.js）
│   │   ├── store/               # pinia 状态（cart.js）
│   │   ├── utils/               # request/pay/format/auth/storage
│   │   ├── constants/           # 状态/类型常量
│   │   ├── pages.json           # 路由与分包配置
│   │   └── manifest.json        # 三端配置（含微信 appid）
│   ├── dist/build/mp-weixin/    # 微信端构建产物（导入微信开发者工具用）
│   └── dist/build/h5/           # H5 构建产物
│
├── gds-bookyard-skill/          # ② 微信原生 SKILL 分包（订院子垂直切片，单独维护）
│   ├── skills/book-yard/        # SKILL 四件套（SKILL.md/mcp.json/apis/components/utils）
│   ├── cloudfunctions/createBooking/  # 写操作云函数
│   ├── app.json
│   └── page-meta.json
│
├── 耕读社小程序-功能清单工作台.html  # 产品需求文档
└── 耕读社-订院子SKILL-对话演示.html  # SKILL 对话演示
```

## 快速开始

### 工程① gds-miniapp（uni-app 主工程）

```bash
cd gds-miniapp
npm install
npm run build:mp-weixin      # 构建微信小程序 → dist/build/mp-weixin
# 或开发模式
npm run dev:mp-weixin        # 监听变更，产出 dist/dev/mp-weixin
```
构建后用**微信开发者工具**导入 `gds-miniapp/dist/build/mp-weixin` 运行。
- AppID：`wx7a6801fcd5db5e95`（已配置在 manifest.json）
- 预览：H5 模式 `npm run dev:h5`，访问提示端口

### 工程② gds-bookyard-skill（SKILL 分包）

微信原生小程序独立分包，用于微信 AI「开发模式」的「订院子」垂直切片。
- `skills/book-yard/` —— SKILL 四件套（SKILL.md 业务 SOP + mcp.json 接口声明 + apis/ 原子接口 + components/ 卡片组件 + utils/ 工具）
- `cloudfunctions/createBooking/` —— 预定写操作云函数

> ⚠ 微信 AI「开发模式」仍在内测，SKILL 分包代码先开发、后随机窗口上线，不阻塞主版本提审。

## 约定

- **两套工程互不混编**：gds-miniapp 用 uni-app 编译三端；gds-bookyard-skill 是微信原生分包，独立维护。
- **改完 src/ 必须重跑构建**：`npm run build:mp-weixin`（或 build:h5），静态语法检查查不出跨文件导入错误。
- 构建产物（dist/）已在 .gitignore 排除，不纳入版本管理；clone 后需 `npm install` + 重新构建。

## 技术栈

| 层 | 选型 |
|---|---|
| 前端 | uni-app（Vue 3 + Vite），一套代码出微信/支付宝小程序 + APP |
| 状态 | pinia（购物车等） |
| 数据 | mock 假数据 + 路由分发（一期）；二期接微信云开发 |
| AI | 微信 AI 自动模式（一期）+ 开发模式 SKILL（二期） |
| 预定后端 | cloudfunctions/createBooking（云函数） |
