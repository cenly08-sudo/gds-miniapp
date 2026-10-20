/**
 * 微信支付配置（生产就绪 · 配置即上线）
 *
 * 当「支付号到手、主体落实」后，只需：
 *   1) 把 WX_PAY_ENABLED 置 true
 *   2) 在微信支付商户平台 + 小程序后台填好信息
 *   3) 在 CloudBase 控制台给 orderPay / payNotify 云函数配置环境变量：
 *        WXPAY_MCH_ID / WXPAY_APP_ID / WXPAY_SERIAL_NO /
 *        WXPAY_PRIVATE_KEY / WXPAY_API_V3_KEY / WXPAY_NOTIFY_URL
 *   4) 把 payNotify 配置为 HTTP 触发，并将公网地址填到商户平台「支付通知地址」
 *
 * 未配置（WX_PAY_ENABLED=false 或云函数无商户环境变量）时，整套下单/支付流程
 * 仍可在演示模式跑通（云端标记「已支付」，不真扣款），便于上线前全链路自测。
 */
export const WX_PAY_ENABLED = false

/** 小程序 AppID（与 env.js CLOUD_ENV 同主体） */
export const WX_PAY_APP_ID = 'wx0c4b2344c6dd562a'

/**
 * 商户号 / 证书 / 密钥 —— 不在此硬编码（避免入库泄露）。
 * 真实值通过 CloudBase 云函数环境变量注入（见上方说明）。
 * 以下仅占位说明字段含义。
 */
export const WX_PAY_PLACEHOLDER = {
  mchId: '微信支付商户号（如 1900000000）',
  serialNo: '商户 API 证书序列号',
  apiV3Key: 'APIv3 密钥（32 字节）',
  notifyUrl: 'payNotify 云函数的 HTTP 触发公网地址',
}

/**
 * 支付模式自检：前端是否应走真支付。
 * 最终是否真支付由「前端开关 + 云函数商户环境变量」共同决定，
 * 只要云函数侧没配商户号，会自动降级为演示模式。
 */
export function isRealPayReady() {
  return WX_PAY_ENABLED === true
}
