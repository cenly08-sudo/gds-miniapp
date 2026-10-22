# 耕读社 (GengDuShe) Mini Program — Content Community + Health-Food E-commerce + Farmstay Booking

[![License](https://img.shields.io/badge/License-Proprietary-red.svg)](LICENSE)
[![uni-app](https://img.shields.io/badge/uni--app-3.0%20(Vue%203)-2ecc71.svg)](https://uniapp.dcloud.net.cn/)
[![Node](https://img.shields.io/badge/Node-18%2B-339933.svg)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Backend-Express%204-000000.svg)](https://expressjs.com/)
[![AI](https://img.shields.io/badge/AI-WeChat%20Skill%20%2B%20LLM-blueviolet.svg)](https://developers.weixin.qq.com/)

A complete **mini-program product** for a rural-lifestyle community: user-generated content (UGC), a curated health-food store built around "medicine and food homology" (药食同源) ingredients, and farmstay (耕读小院) reservations — shipping on **WeChat, Alipay, and App** from a single codebase, with an **AI-native WeChat skill** layer and a Node.js backend skeleton.

---

## Why this project

A full-stack, multi-platform mini-program product built to production shape:

- **One codebase, three platforms** — uni-app (Vue 3 + Vite) compiles to WeChat Mini Program, Alipay Mini Program, and App.
- **Rich feature surface** — UGC feed with gamified moderation, e-commerce with group-buy and sharing rewards, and a booking flow — all in one app.
- **AI integration** — a WeChat **AI Skill** (native mini-program capability) for conversational booking and an LLM agent layer, plus a cloud-function backend.
- **Clean architecture** — separated front-end, backend (Node + Express + SQLite + JWT), cloud functions, and mock-data offline mode for development.

---

## Feature modules

| Module | Status | Description |
|---|---|---|
| M1 My Space | ✅ | Image/text posts, topic guidance, BGM, likes/comments/shares |
| M2 GengDu Plaza | ✅ | Auto-curated feed (threshold-based), categories, sorting, rankings |
| M3 Health Food | ✅ | 107 "medicine-food homology" ingredients, cart/order/group-buy, lab reports |
| M4 Farmstay (耕读小院) | ✅ | Waterfall browsing, immersive viewer, weekly/monthly/yearly booking |
| M5 Shared Base | ✅ | Accounts, roles, membership, messages, search, analytics events |
| M6 Admin Console | ✅ | 15 admin pages, role-based module filtering, admin-only controls |
| M7 AI Integration | 🚧 | WeChat AI auto-mode on, Skill sub-package built, backend AI calls pending assets |
| Sharing Rewards | ✅ | 30% margin auto-settlement, wallet, ledger, withdrawal threshold |
| Content Safety | ✅ | Mock blacklist → real env switches to wx.checkTextSecurity |
| Privacy Consent | ✅ | Reusable component, ready for AI support page |

---

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | uni-app 3.0 (Vue 3 + Vite) → WeChat / Alipay / App |
| State | Pinia |
| Styling | SCSS + global variables + easycom conventions |
| Data | Mock (phase 1) / local Node + SQLite (phase 2) / WeChat Cloud (phase 3) |
| AI | WeChat AI auto-mode (phase 1) + dev-mode Skill (phase 2) |
| Backend | Node 18+ / Express 4 / better-sqlite3 / JWT |
| Deployment | 5 npm commands: fill env ID + deploy cloud functions + migrate DB |

---

## Quick start

### ① uni-app main project (`gds-miniapp`)

```bash
cd gds-miniapp
npm install
npm run build:mp-weixin       # build → dist/build/mp-weixin
# or watch mode
npm run dev:mp-weixin
```

Import `gds-miniapp/dist/build/mp-weixin` in **WeChat DevTools** to run.
AppID: `wx7a6801fcd5db5e95` (already set in `manifest.json`).

### ② Backend skeleton (`gds-miniapp/backend`)

```bash
cd gds-miniapp/backend
cp .env.example .env          # defaults are fine
npm run db:reset              # rebuild SQLite + demo seed
npm run dev                    # backend → http://localhost:3000
```

To point the frontend at the real backend, set `USE_MOCK = false` in `src/env.js` and rebuild.

### ③ One-command cloud deploy (once you have a CLOUD_ENV ID)

```bash
cd gds-miniapp/backend
npm install
npm run deploy:all gds-miniapp-env-12345   # fill ID + deploy 4 cloud functions + migrate DB
```

### ④ WeChat AI Skill (`gds-bookyard-skill`)

A native WeChat sub-package maintained separately. See `gds-bookyard-skill/README.md`.

---

## Repository layout

```text
.
├── gds-miniapp/                    # ① uni-app main project (WeChat / Alipay / App)
│   ├── src/
│   │   ├── pages/                  # 30+ pages (incl. mgmt/ admin, cs/ future)
│   │   ├── components/             # 9 reusable gds-* components
│   │   ├── api/                    # 7 API layers (user/order/food/yard/post/mgmt/...)
│   │   ├── store/                  # Pinia (user / cart / app)
│   │   ├── utils/                  # request / auth / storage / format / security / privacy
│   │   ├── mock/                   # local fake data + routing (offline demo)
│   │   ├── constants/              # state machines, roles, MGMT_MODULES
│   │   ├── App.vue                 # inviter binding on launch
│   │   ├── env.js                  # USE_MOCK / BASE_URL / CLOUD_ENV switches
│   │   └── pages.json              # routing & subpackages
│   ├── backend/                    # ② Node + Express + SQLite + JWT (23 APIs)
│   │   ├── routes/                 # users / orders / admin
│   │   ├── db/                     # schema.sql + core tables + relations
│   │   ├── cloudfunctions/         # 4 cloud-function skeletons
│   │   └── scripts/                # setup-env / deploy-cloud / migrate / deploy-all
│   └── dist/build/                 # build artifacts (gitignored)
│
├── gds-bookyard-skill/             # ③ WeChat native Skill sub-package (farmstay slice)
│   ├── skills/book-yard/           # Skill 4-piece set
│   └── cloudfunctions/createBooking/
│
├── 耕读社小程序-功能清单工作台.html  # product requirements workbook
├── 耕读社-订院子SKILL-对话演示.html   # Skill conversation demo
├── 耕读社-角色权限体检与改造报告.md   # role-permission implementation notes
└── 耕读社-分角色管理后台功能矩阵.md   # admin console feature matrix
```

---

## Project discipline

- **Two projects stay separate:** `gds-miniapp/` (uni-app) ↔ `gds-bookyard-skill/` (native WeChat Skill).
- **Always rebuild after editing `src/`:** `npm run build:mp-weixin` / `build:h5`. Static linting cannot catch cross-file import errors.
- **Build artifacts are gitignored:** `dist/`, `node_modules/`, `backend/.env`, `backend/data/*.db`.
- **Real-backend switch:** `USE_MOCK` in `src/env.js` + `CLOUD_ENV` ID.

---

## Docs

- [Product requirements workbook (checkable)](耕读社小程序-功能清单工作台.html)
- [Role-permission audit & refactor report](耕读社-角色权限体检与改造报告.md)
- [Role-based admin console feature matrix](耕读社-分角色管理后台功能矩阵.md)
- [Skill conversation demo](耕读社-订院子SKILL-对话演示.html)
- [Backend README](gds-miniapp/backend/README.md)
