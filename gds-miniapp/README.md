# 耕读社小程序 · uni-app 三端工程

> 内容社区 + 健康食材电商 + 耕读小院预定，一套代码编译到 **微信小程序 / 支付宝小程序 / APP**。
> 当前进度：一期全模块骨架完成（内容域 / 食材闭环 / 小院浏览+预定 / 分角色后台 / 埋点），mock 数据驱动，待主体资质与真实素材接入。

## 一、技术栈（版本已实测锁定，勿升级）

| 项 | 版本 | 说明 |
|---|---|---|
| uni-app | `3.0.0-5020620260917001` | Vue 3 + Vite 版，全系包统一此版本 |
| uni-stacktracey | `2.0.2-5020620260917001` | ⚠️ 此包版本号与主包**不同步**，易错 |
| vite | `5.2.8` | vite-plugin-uni 的 peer 要求 |
| vue | `^3.4.21` | 实际解析 3.5.x |
| pinia | `^2.3.1` | 状态管理 |
| sass | `1.77.8` | 固定版本，避免新版 `legacy-js-api` 报错 |

安装约定：`--registry=https://registry.npmmirror.com`，且必须 `unset HTTP_PROXY HTTPS_PROXY`（走代理反而失败）。

## 二、常用命令

```bash
# 开发
npm run dev:mp-weixin   # 微信小程序（产物：dist/dev/mp-weixin）
npm run dev:h5          # H5 预览，localhost:5173，浏览器最快
npm run dev:mp-alipay / dev:app

# 构建
npm run build:mp-weixin # 产物：dist/build/mp-weixin（当前 1852K / 300 文件，红线 2MB）
npm run build:h5

# 工程化（2026-10-13 新增）
npm run check           # .vue 脚本块 ESM 语法自查（沙箱兼容版）
npm run verify          # check + build:mp-weixin 一条龙
npm run gen:imgs        # 重新生成 40 张本地占位图（PIL）
npm run gen:icons       # 重新生成 tabBar 图标（灰/绿双态）
npm run gen:foods       # 灌入 107 种药食同源食材（幂等）
npm run gen:posts       # 灌入 30 篇示例帖子（幂等）
npm run shots           # playwright 截 15 页手机视口图到 shots/

# 后端（真实云函数开发时）
npm run backend:install / backend:reset / backend:dev / dev:all
```

**微信端导入方式**：微信开发者工具 → 导入项目 → 目录选 `dist/build/mp-weixin`（或 dev 产物）。**必须用构建产物，不可导源码根**。图片已全部本地化，无需再勾「不校验合法域名」。

## 三、目录结构

```
gds-miniapp/
├── package.json / vite.config.js / index.html / project.config.json
├── scripts/               # 工程脚本：check-vue-esm / gen-* / shot-pages / open-mobile
├── shots/                 # 页面实拍截图（15 页 + verify/ 历史验证图）
├── backend/               # 真实后端（云函数 + DB 脚本，骨架）
└── src/
    ├── main.js / App.vue / pages.json / manifest.json / uni.scss
    ├── env.js             # ★ 环境开关：USE_MOCK / BASE_URLS / CLOUD_ENV
    ├── constants/         # 主题、分类、角色权限、订单状态机等字典
    ├── utils/             # request / auth / storage / format / security / privacy / track / pay / cloud*
    ├── mock/              # 本地假数据 + 路由分发（foods 111 种 / posts 30+ / yards / orders ...）
    ├── api/               # 业务接口层（post / food / yard / user / order / mgmt）
    ├── store/             # pinia（user / app / cart / track / message / cs / nav）
    ├── components/        # easycom 自动注册，gds-* 前缀（含 gds-privacy-modal）
    ├── static/            # mock/ 40 张占位图 + tabbar/ 8 张图标
    └── pages/             # 见下
```

## 四、页面清单（56 个 .vue，一期全量）

**内容域**：`index` 首页 · `plaza` 广场 · `rank` 榜单 · `space` 我的空间 · `post-edit` 发帖 · `post-detail` 详情 · `search` 全局搜索 · `message` 消息中心

**食材（M3 闭环）**：`food/index` 列表 · `food/detail` 详情（团购双价+检测报告）· `food/cart` 购物车 · `order/confirm` 下单 · `order/list` · `order/detail`（运单展示+复制）

**小院（M4）**：`yard/index` 瀑布流 · `yard/immersive` 沉浸详情（背景音乐+赞评转）· `yard/book` 预定 · `yard/book-list` 我的预定

**我的 / 服务**：`mine` · `cs/chat` AI 客服（隐私弹窗）· `ai/*` · `module-placeholder`

**分角色后台（mgmt，15 模块）**：dashboard（待发货红点/GMV）· analytics（埋点行为分析）· posts / yards / yard-edit / goods / goods-edit / orders（发货+快递）· members / users / shops / shop-apply / wallet-detail / profile / logs / settings / index

## 五、关键实现说明

### 1. 入池规则（2026-10-02 定案，勿改）
`PLAZA_THRESHOLD = 10`，**浏览/点赞/分享任一 ≥ 10 即自动入池**（平台初期定位全量入池）。判定在 `mock/index.js` 的 `qualifyPlaza()`。

### 2. mock 一把开关
`src/env.js` `USE_MOCK = true` 时全部走本地假数据。接后端只需 `USE_MOCK = false` + 填 `BASE_URLS`。api 层自带 `if(USE_MOCK)` 保护，云函数分支已预留。

### 3. 角色权限（mock 驱动，后端就绪后由 /users/me 的 role 字段接管）
四角色 `admin/owner/member/guest`；`store/user.js` 的 `can(perm)` + `utils/auth.js` 的 `requireRole(perm)` 守卫。「我的」页有四角色一键切换（演示）。

### 4. 埋点
`utils/track.js` → `store/track.js`（本地持久化 500 条）→ 后台 `mgmt/analytics` 页实时查看。已覆盖 12 类事件：app_show / post_view / post_like / post_comment / post_share / post_publish / search / food_view / cart_add / yard_view / yard_book / order_submit。真实环境可对接云函数 `/track`。

### 5. 合规（提审前已落地）
- 内容安全：`utils/security.js`（mock 关键词兜底，真机自动切 `wx.checkTextSecurity`），发帖/评论调用点已接
- 隐私弹窗：`gds-privacy-modal` + `utils/privacy.js`（PRIVACY_KEYS），AI 客服页已接

### 6. 订单状态机（M3/M4 后台共用）
`unpaid → paid(待发货) → shipped(已发货) → done(已完成) → closed(已关闭)`；仅 unpaid 可取消。

### 7. 三端兼容
全用 `uni.*` API + `@dcloudio/uni-app` composable；条件编译 `// #ifdef MP-WEIXIN`。微信 AI SKILL 是**另一套原生工程**（`../gds-bookyard-skill/`），不要合入本工程。

## 六、改代码后必做（踩坑纪律）

1. `npm run verify`（语法自查 + 构建）——静态检查查不出跨文件导入/导出不匹配，**必须真编译**
2. scss 变量只用 `uni.scss` 里存在的（`$gds-text` / `$gds-text-sub` / `$gds-text-light`，没有 `$gds-text-title`）
3. 生命周期钩子必须显式 import（漏 import = 真机白屏且无报错）
4. 主包体积盯紧 2MB 红线：大头是 `static/mock/`，超标就调 `gen-mock-imgs.py` 的 SIZE/quality 重生成

## 七、待用户补齐（外部输入）

| 项 | 说明 |
|---|---|
| 小程序 AppID | `manifest.json` → `mp-weixin.appid` |
| 服务器域名 + HTTPS | 微信后台 request/uploadFile 白名单 |
| 云开发环境 ID | `env.js` → `CLOUD_ENV`（成长计划环境已建：gds-miniapp-d8g2147h6dc3668fe） |
| 真实素材 | 食材实拍、房源实拍、真实背景音乐、检测报告扫描件 |
| 资质 | 企业认证 / ICP+小程序备案 / 食品经营许可 / 微信支付商户号（本人办理） |
