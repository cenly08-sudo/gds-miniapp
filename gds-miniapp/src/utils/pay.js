/**
 * 支付封装
 * - 骨架期（USE_MOCK）：不调微信支付，直接标记订单为已支付，便于走通全流程。
 * - 真实环境：调用云函数 orderPay
 *     · 商户号已配置 → 返回 prepay 参数，调 wx.requestPayment 拉起微信支付（真扣款）
 *     · 商户号未配置（WX_PAY_ENABLED=false 或云函数无环境变量）→ 云端演示标记已支付，
 *       仍返回 success，保证「没有支付号也能跑通下单→支付→发货」全链路
 *
 * ⚠️ 上线前置（支付号到手后）：见 src/config/payment.js 顶部说明。
 */
import { USE_MOCK, USE_CLOUD_SHOP } from '@/env'
import { cloudCall } from '@/utils/cloud'
import { post } from '@/utils/request'

/** 商城域上云：支付走云函数 orderPay（真支付/演示由云函数侧商户配置决定） */
const SHOP_CLOUD = !USE_MOCK || USE_CLOUD_SHOP

/**
 * 请求支付
 * @param {object} order 订单对象（含 id）
 * @returns {Promise<{success:boolean, reason?:string, demo?:boolean}>}
 */
export async function requestPayment(order) {
  if (!SHOP_CLOUD) {
    // === 骨架期：模拟支付成功 ===
    await post(`/orders/${order.id}/pay`)
    return { success: true }
  }

  // === 真实环境：云函数 orderPay 决定走真支付还是演示 ===
  let r
  try {
    r = await cloudCall('orderPay', { orderId: order.id })
  } catch (e) {
    return { success: false, reason: 'cloud_error', message: (e && e.message) || '' }
  }

  // 云函数返回业务错误（无 prepay 时绝不是成功）
  // ⚠️ 这里必须显式判 ok：早期实现把「无 prepay」一律当成演示成功，
  //    会导致 403/404/409/503 全部被误报成"支付成功"。
  if (!r || r.ok === false) {
    const code = r && r.code
    return {
      success: false,
      reason: code === 503 || code === 403 ? 'gate' : 'failed',
      code,
      message: (r && r.message) || '支付请求失败',
    }
  }

  if (r.prepay) {
    // 真支付：拉起微信支付
    return await new Promise((resolve) => {
      uni.requestPayment({
        timeStamp: r.prepay.timeStamp,
        nonceStr: r.prepay.nonceStr,
        package: r.prepay.package,
        signType: r.prepay.signType, // 'RSA'
        paySign: r.prepay.paySign,
        success: () => resolve({ success: true }),
        fail: (err) => {
          const errMsg = String((err && err.errMsg) || '')
          const cancelled = errMsg.includes('cancel')
          // 保留微信原生错误信息（errno/errMsg），便于定位「违规/未接入发货管理」等平台侧问题
          resolve({
            success: false,
            reason: cancelled ? 'cancelled' : 'failed',
            errMsg,
            errno: err && err.errno,
          })
        },
      })
    })
  }

  // 未配置真支付：云端已标记已支付（演示）
  return { success: true, demo: true }
}
