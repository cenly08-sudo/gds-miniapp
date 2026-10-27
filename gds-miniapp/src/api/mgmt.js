import request from '@/utils/request'
import { USE_MOCK } from '@/env'
import { cloudQuery } from '@/utils/cloud-query'
import { cloudCall } from '@/utils/cloud'
import { mockDirect } from '@/utils/mock-direct'

function mapOrder(doc) {
  if (!doc) return doc
  const { _id, ...rest } = doc
  return { ...rest, id: _id }
}

/* ---------------- 订单管理（后台） ---------------- */

/** 订单列表（可按 status 过滤：unpaid/paid/shipped/done/closed；scope=self 仅看自己店铺+院子） */
export const getMgmtOrders = (params) => {
  if (USE_MOCK) return request({ url: '/mgmt/orders', data: params })
  const where = params && params.status ? { status: params.status } : {}
  // scope='all'：后台需要跨用户看单，云函数侧会校验 admin / owner 角色
  return cloudQuery('orders', { where, limit: 100, scope: 'all' }, () =>
    mockDirect({ url: '/mgmt/orders', data: params })
  ).then((r) => ({
    list: (r.list || []).map(mapOrder),
    total: r.total || (r.list ? r.list.length : 0),
  }))
}

/** 后台发货（待发货 → 已发货），data: { expressCompany, expressNo } */
export const shipMgmtOrder = (id, data) => {
  if (USE_MOCK) return request({ url: `/mgmt/orders/${id}/ship`, method: 'POST', data })
  return cloudCall('orderAdmin', { action: 'ship', orderId: id, ...data })
}

/** 后台代客确认收货（已发货 → 已完成） */
export const confirmReceiveMgmtOrder = (id) => {
  if (USE_MOCK) return request({ url: `/mgmt/orders/${id}/confirm-receive`, method: 'POST' })
  return cloudCall('orderAdmin', { action: 'confirmReceive', orderId: id })
}

/** 后台关闭订单（仅未支付） */
export const closeMgmtOrder = (id) => {
  if (USE_MOCK) return request({ url: `/mgmt/orders/${id}/close`, method: 'POST' })
  return cloudCall('orderAdmin', { action: 'close', orderId: id })
}

/* ---------------- 商品管理（后台） ---------------- */

/** 商品列表（仅后台使用，结构同 /mgmt/goods） */
export const getMgmtGoods = () => request({ url: '/mgmt/goods' })

/** 商品详情 */
export const getMgmtGood = (id) => request({ url: `/mgmt/goods/${id}` })

/** 更新商品（PUT） */
export const updateMgmtGood = (id, data) => request({ url: `/mgmt/goods/${id}`, method: 'PUT', data })

/** 新建商品（POST） */
export const createMgmtGood = (data) => request({ url: '/mgmt/goods', method: 'POST', data })

/** 上下架（保留） */
export const toggleShelf = (id) => request({ url: `/mgmt/goods/${id}/toggle-shelf`, method: 'POST' })

/* ---------------- 院子管理（后台） ---------------- */

/** 院子列表（scope=self 仅看自己名下） */
export const getMgmtYards = (params) => request({ url: '/mgmt/yards', data: params })

/** 院子详情 */
export const getMgmtYard = (id) => request({ url: `/mgmt/yards/${id}` })

/** 上下架院子 */
export const toggleShelfYard = (id) => request({ url: `/mgmt/yards/${id}/toggle-shelf`, method: 'POST' })

/* ---------------- 店铺申请（普通用户提交） ---------------- */
export const submitShopApply = (data) => request({ url: '/users/me/shop-apply', method: 'POST', data })

/* ---------------- admin：导出 / 日志 / 店铺审核 ---------------- */
export const exportOrders = (params) => request({ url: '/admin/orders/export', data: params })
export const getAdminLogs = () => request({ url: '/admin/logs' })
export const getAdminShopApps = (params) => request({ url: '/admin/shop-apps', data: params })
export const approveShopApp = (id) => request({ url: `/admin/shop-apps/${id}/approve`, method: 'POST' })
export const rejectShopApp = (id, data) => request({ url: `/admin/shop-apps/${id}/reject`, method: 'POST', data })

/* ---------------- 钱包流水 ---------------- */
export const getWalletLedger = () => request({ url: '/wallet/ledger' })
