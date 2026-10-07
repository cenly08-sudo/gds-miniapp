/**
 * 支付封装
 * - 骨架期（USE_MOCK）：不调微信支付，直接标记订单为已支付，便于走通全流程。
 * - 真实环境：服务端下发 prepay 参数，调 wx.requestPayment 拉起微信支付。
 *
 * ⚠️ 上线前置：需微信支付商户号 + 食品经营许可，并在小程序后台配置 request 合法域名。
 *    一期若资质未齐，可暂用「货到付款 / 线下转账」并在订单备注，二期再切真支付。
 */
import { USE_MOCK } from '@/env'
import { post } from '@/utils/request'

/**
 * 请求支付
 * @param {object} order 订单对象（含 id / totalAmount）
 * @returns {Promise<{success:boolean, reason?:string}>}
 */
export async function requestPayment(order) {
  if (USE_MOCK) {
    // === 骨架期：模拟支付成功 ===
    await post(`/orders/${order.id}/pay`)
    return { success: true }
  }

  // === 真实环境接入点 ===
  // 1) 服务端创建支付单，下发 prepay 参数
  // const prepay = await post(`/orders/${order.id}/prepay`)
  //   // 返回 { timeStamp, nonceStr, package, signType, paySign }
  //
  // 2) 拉起微信支付
  // return new Promise((resolve) => {
  //   uni.requestPayment({
  //     timeStamp: prepay.timeStamp,
  //     nonceStr: prepay.nonceStr,
  //     package: prepay.package,
  //     signType: prepay.signType, // 'RSA' | 'MD5'
  //     paySign: prepay.paySign,
  //     success: () => resolve({ success: true }),
  //     fail: (err) => {
  //       const cancelled = String(err.errMsg || '').includes('cancel')
  //       resolve({ success: false, reason: cancelled ? 'cancelled' : 'failed' })
  //     },
  //   })
  // })

  // 占位：真实分支未开启时，禁止静默成功
  return { success: false, reason: 'payment_not_configured' }
}
