import request from '@/utils/request'

/* ---------------- 订单管理（后台） ---------------- */

/** 订单列表（可按 status 过滤：unpaid/paid/shipped/done/closed；scope=self 仅看自己店铺+院子） */
export const getMgmtOrders = (params) => request({ url: '/mgmt/orders', data: params })

/** 后台发货（待发货 → 已发货），data: { expressCompany, expressNo } */
export const shipMgmtOrder = (id, data) => request({ url: `/mgmt/orders/${id}/ship`, method: 'POST', data })

/** 后台代客确认收货（已发货 → 已完成） */
export const confirmReceiveMgmtOrder = (id) => request({ url: `/mgmt/orders/${id}/confirm-receive`, method: 'POST' })

/** 后台关闭订单（仅未支付） */
export const closeMgmtOrder = (id) => request({ url: `/mgmt/orders/${id}/close`, method: 'POST' })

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
