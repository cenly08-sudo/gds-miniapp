/**
 * 环境与开关配置（模板 · 不含任何密钥）
 *
 * 复制本文件为 env.js，按需填值：
 *   cp src/env.example.js src/env.js
 *
 * 三种模式：
 *  1. USE_MOCK = true        → 全站走本地 mock（默认，骨架期/离线演示）
 *  2. USE_MOCK = false 且不走云函数 → 走 BASE_URL（Node 后端或生产 API）
 *  3. USE_CLOUD = true        → 写操作走 wx.cloud.callFunction（云开发）
 *
 * 切换后端：把 USE_MOCK 改 false + 填 BASE_URL，重新 npm run build:mp-weixin
 * 启动本地后端：cd backend && npm run dev（默认 http://localhost:3000/api）
 */

export const ENV = 'dev' // dev | staging | prod

export const BASE_URLS = {
  // 本地 Node + SQLite 后端（P0 落地）
  local: 'http://localhost:3000/api',
  // 真实生产（占位，待域名 + ICP 备案后填）
  dev: 'https://dev-api.gengdushe.com/miniapp/v1',
  staging: 'https://stg-api.gengdushe.com/miniapp/v1',
  prod: 'https://api.gengdushe.com/miniapp/v1',
}

export const BASE_URL = BASE_URLS[ENV] || BASE_URLS.dev

/** 是否使用本地 mock 数据（P0：true = 离线跑通，false = 走后端） */
export const USE_MOCK = true

/** 写操作（下单 / 订院子）是否走微信云函数（真实阶段开启） */
export const USE_CLOUD = false

/** 微信云开发环境 ID（USE_CLOUD 打开后填写）—— 申请方式见 README.md「AI 小程序成长计划」章节 */
export const CLOUD_ENV = ''

/** 腾讯云 CloudBase Base URL（混元模型 OpenAI 协议入口）—— 申请后在控制台 → AI → 快速开始页复制 */
export const CLOUD_BASE_URL = 'https://YOUR-ENV-ID.api.tcloudbasegateway.com/v1/ai/cloudbase'

/** 腾讯云 CloudBase API Key（混元模型鉴权）—— 控制台 → 环境管理 → API Key → 新建 */
export const CLOUD_API_KEY = ''

/** 请求超时（ms） */
export const TIMEOUT = 15000

/** mock 模拟网络延迟（ms） */
export const MOCK_DELAY = 260