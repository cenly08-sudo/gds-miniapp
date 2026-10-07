/**
 * 环境与开关配置
 * 骨架期：USE_MOCK = true，全站走本地假数据，不需要后端即可跑通。
 * 接后端：把 USE_MOCK 改为 false，并填好 BASE_URLS。
 */

export const ENV = 'dev' // dev | staging | prod

export const BASE_URLS = {
  dev: 'https://dev-api.gengdushe.com/miniapp/v1',
  staging: 'https://stg-api.gengdushe.com/miniapp/v1',
  prod: 'https://api.gengdushe.com/miniapp/v1',
}

export const BASE_URL = BASE_URLS[ENV] || BASE_URLS.dev

/** 是否使用本地 mock 数据 */
export const USE_MOCK = true

/** 写操作（下单 / 订院子）是否走微信云函数（真实阶段开启） */
export const USE_CLOUD = false

/** 微信云开发环境 ID（USE_CLOUD 打开后填写） */
export const CLOUD_ENV = ''

/** 请求超时（ms） */
export const TIMEOUT = 15000

/** mock 模拟网络延迟（ms） */
export const MOCK_DELAY = 260
