import request from '@/utils/request'
import { USE_MOCK } from '@/env'
import { cloudCall } from '@/utils/cloud'
import { cloudQuery } from '@/utils/cloud-query'

/** 云库订单文档 → 前端字段（_id 重命名为 id） */
function mapOrder(doc) {
  if (!doc) return doc
  const { _id, ...rest } = doc
  return { ...rest, id: _id }
}

/** 创建订单 @param {object} data { items:[{foodId,skuId,qty}], address, remark, payMethod } */
export const createOrder = (data) => {
  if (USE_MOCK) return request({ url: '/orders', method: 'POST', data })
  return cloudCall('orderCreate', data).then((r) => ({
    id: r.orderId,
    orderNo: r.orderNo,
    totalAmount: r.totalAmount,
  }))
}

/** 我的订单列表 @param {object} params { status } —— status: unpaid/paid/shipped/done/closed */
export const getOrders = (params) => {
  if (USE_MOCK) return request({ url: '/orders', method: 'GET', data: params })
  const where = params && params.status ? { status: params.status } : {}
  return cloudCall('myData', { collection: 'orders', status: params && params.status }).then((r) => ({
    list: (r.list || []).map(mapOrder),
    total: r.total || (r.list ? r.list.length : 0),
  }))
}

/** 订单详情 */
export const getOrderDetail = (id) => {
  if (USE_MOCK) return request({ url: `/orders/${id}` })
  return cloudQuery('orders', { where: { _id: id }, limit: 1 }).then((r) => {
    const doc = r.list && r.list[0]
    return doc ? mapOrder(doc) : null
  })
}

/** 支付成功回调（标记订单为待发货） */
export const payOrder = (id) => {
  if (USE_MOCK) return request({ url: `/orders/${id}/pay`, method: 'POST' })
  return cloudCall('orderPay', { orderId: id })
}

/** 取消订单（仅未支付） */
export const cancelOrder = (id) => {
  if (USE_MOCK) return request({ url: `/orders/${id}/cancel`, method: 'POST' })
  return cloudCall('orderAdmin', { action: 'close', orderId: id })
}

/** 确认收货（已发货 → 已完成） */
export const confirmReceive = (id) => {
  if (USE_MOCK) return request({ url: `/orders/${id}/confirm-receive`, method: 'POST' })
  return cloudCall('orderAdmin', { action: 'confirmReceive', orderId: id })
}

/**
 * Mock 调试：模拟后台发货（待发货 → 已发货）
 * 真实环境由 M6 运营后台触发（云函数 orderAdmin ship），前端不暴露此入口。
 */
export const shipOrder = (id) => {
  if (USE_MOCK) return request({ url: `/orders/${id}/ship`, method: 'POST' })
  return cloudCall('orderAdmin', { action: 'ship', orderId: id })
}
