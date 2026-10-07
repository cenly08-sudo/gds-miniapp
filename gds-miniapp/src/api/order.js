import request from '@/utils/request'

/** 创建订单 @param {object} data { items:[{foodId,skuId,qty}], address, remark, payMethod } */
export const createOrder = (data) => request({ url: '/orders', method: 'POST', data })

/** 订单列表 @param {object} params { status } —— status 可选：unpaid/paid/shipped/done/closed */
export const getOrders = (params) => request({ url: '/orders', method: 'GET', data: params })

/** 订单详情 */
export const getOrderDetail = (id) => request({ url: `/orders/${id}` })

/** 支付成功回调（标记订单为待发货） */
export const payOrder = (id) => request({ url: `/orders/${id}/pay`, method: 'POST' })

/** 取消订单 */
export const cancelOrder = (id) => request({ url: `/orders/${id}/cancel`, method: 'POST' })

/** 确认收货（已发货 → 已完成） */
export const confirmReceive = (id) => request({ url: `/orders/${id}/confirm-receive`, method: 'POST' })

/**
 * Mock 调试：模拟后台发货（待发货 → 已发货）
 * 真实环境由 M6 运营后台触发，前端不暴露此入口。
 */
export const shipOrder = (id) => request({ url: `/orders/${id}/ship`, method: 'POST' })
