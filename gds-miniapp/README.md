# 耕读社小程序 · uni-app 三端工程

> 内容社区 + 健康食材电商 + 耕读小院预定，一套代码编译到 **微信小程序 / 支付宝小程序 / APP**。

## 一、技术栈（版本已实测锁定）

| 项 | 版本 | 说明 |
|---|---|---|
| uni-app | `3.0.0-5020620260917001` | Vue 3 + Vite 版 |
| vite | `5.2.8` | vite-plugin-uni 的 peer 要求 |
| vue | `^3.4.21` | 实际会解析到 3.5.x，向后兼容 |
| pinia | `^2.3.1` | 状态管理 |
| sass | `1.77.8` | 固定此版本，避免新版 `legacy-js-api` 报错 |
| uni-stacktracey | `2.0.2-5020620260917001` | 注意：此包版本号与主包**不同步** |

## 二、运行

```bash
npm install          # 依赖安装
npm run dev:mp-weixin   # 微信小程序（产物：dist/dev/mp-weixin）
npm run dev:mp-alipay   # 支付宝小程序
npm run dev:h5          # H5 预览（最快，浏览器直接看）
npm run dev:app         # APP
```

**微信端导入方式**：微信开发者工具 → 导入项目 → 目录选 `gds-miniapp/dist/dev/mp-weixin`。
导入后务必在「详情 → 本地设置」勾选 **不校验合法域名**（mock 图片来自 picsum.photos）。

## 三、目录结构

```
gds-miniapp/
├── package.json / vite.config.js / index.html
└── src/
    ├── main.js               # 应用入口，注册 pinia + 全局 $fmt
    ├── App.vue               # 全局样式 + 启动静默登录
    ├── pages.json            # 路由 + tabBar + easycom
    ├── manifest.json         # 各端配置（appid 待填）
    ├── uni.scss              # 设计变量（宣纸底 / 耕读绿 / 麦金 / 土褐）
    ├── env.js                # ★ 环境开关：USE_MOCK / BASE_URL / USE_CLOUD
    ├── constants/index.js    # 主题、分类、状态等字典
    ├── utils/
    │   ├── request.js        # 统一请求（token / 错误码 / mock 分流）
    │   ├── auth.js           # 静默登录 / 登录守卫
    │   ├── storage.js        # 本地存储（gds_ 前缀）
    │   └── format.js         # 时间 / 数量 / 价格格式化
    ├── mock/                 # 本地假数据 + 路由分发（骨架期全部走这里）
    ├── api/                  # 业务接口层（post / food / yard / user）
    ├── store/                # pinia（user / app）
    ├── components/           # easycom 自动注册，命名 gds-xxx
    └── pages/                # 7 个页面
```

## 四、本期（一期）已完成

| 页面 | 路径 | 状态 |
|---|---|---|
| 首页 | `pages/index/index` | ✅ 四大模块入口 + 广场精选 + 食材/院子推荐 |
| 耕读广场 | `pages/plaza/plaza` | ✅ 最热/最新、话题筛选、搜索、分页、入池规则说明 |
| 我的空间 | `pages/space/space` | ✅ 资料卡、数据统计、背景音乐、我的帖子 |
| 发帖 | `pages/post-edit/post-edit` | ✅ 标题/正文/图片/主题/背景音乐/挂载商品或院子 + 草稿自动保存 |
| 帖子详情 | `pages/post-detail/post-detail` | ✅ 图文、音频播放、挂载跳转、点赞/评论/分享 |
| 我的 | `pages/mine/mine` | ✅ 交易/内容/设置入口（占位） |
| 模块占位 | `pages/module-placeholder/*` | ⏳ 健康食材、耕读小院入口页 |

**通用组件**：`gds-navbar`（自定义导航）、`gds-post-card`（瀑布流/列表双形态）、`gds-image-uploader`、`gds-audio-bar`、`gds-tag`、`gds-empty`、`gds-section-title`。

## 五、关键实现说明

### 1. 入池规则（2026-09-29 定案）
`constants/index.js` 里 `PLAZA_THRESHOLD = 10`。**浏览 / 点赞 / 分享 任一 ≥ 10** 即入池，判定逻辑在 `mock/index.js` 的 `qualifyPlaza()`。
广场页有个细节：取消点赞后若该帖不再达标，会**实时从广场移除**并提示用户 —— 这体现了"任一指标"的动态性。

### 2. 背景音乐的版权防线
发帖页「上传音乐」必须先勾选版权承诺，否则 `publish()` 会拦下。这是**最容易踩的法律坑**（详见功能清单第 4 问）。
平台曲库 `bgmLibrary` 是兜底方案，正式阶段需换成有商用授权的曲库。

### 3. mock 一把开关
`src/env.js` 的 `USE_MOCK = true` 时，`request()` 全部走本地假数据，**不连后端也能跑通全流程**。
接后端只需：`USE_MOCK = false` + 填 `BASE_URLS`。

### 4. 三端兼容
- 所有 API 用 `uni.*`，未出现 `wx.*`（云开发/微信 AI 那部分除外，见下）
- 页面生命周期用 `@dcloudio/uni-app` 的 composable（`onLoad` / `onShow` / `onPullDownRefresh` …）
- 条件编译用 `// #ifdef MP-WEIXIN`（见 `store/app.js` 取胶囊按钮高度）

## 六、与 `gds-bookyard-skill/` 的关系（重要）

微信 AI 的 SKILL 依赖 `wx.modelContext` / `wx.cloud`，且**强制独立分包**，uni-app 支持有限。
因此本工程与 SKILL 工程是**两套代码**：

- `gds-miniapp/`（本工程）：uni-app 三端主包，做用户界面与业务
- `gds-bookyard-skill/`：微信端**原生** SKILL 分包，单独维护，最后以分包形式并入微信版本

**不要把 SKILL 的代码合进本工程的 `src/`**，两边的构建体系不同。

## 七、开工前需补齐

| 项 | 归属 | 说明 |
|---|---|---|
| 小程序 AppID | 用户 | `manifest.json` → `mp-weixin.appid` / `mp-alipay` |
| 服务器域名 + HTTPS | 用户 | 微信后台配置 request/uploadFile/downloadFile 白名单 |
| 微信云开发环境 ID | 用户 | `env.js` → `CLOUD_ENV`，开启 `USE_CLOUD` 后用于写操作 |
| tabBar 图标 | 待补 | 当前为**纯文字 tabBar**（微信允许），有图标体验更好 |
| 真实素材 | 用户 | 107 种食材数据、房源实拍、检测报告 |
| CDN 域名 | 用户 | 替换 mock 的 picsum.photos 占位图 |

## 八、已知限制

- **图片走 picsum.photos**，仅用于骨架期占位；真机不勾"不校验域名"会加载失败
- **音频 URL 是占位链接**，播放会失败（`gds-audio-bar` 已做错误兜底，不会崩）
- **tabBar 无图标**，微信端显示为文字
- 健康食材 / 耕读小院为**入口占位页**，尚未实现业务
- `uni.chooseMessageFile` 选音频**仅微信端可用**，支付宝端需另做适配

## 九、下一步建议

1. 先跑 `npm run dev:h5` 在浏览器把交互过一遍（最快）
2. 再接 **健康食材 浏览 → 下单 → 后台发货**（能真正上线的变现闭环）
3. 拿到 AppID 后配域名白名单，做真机预览
