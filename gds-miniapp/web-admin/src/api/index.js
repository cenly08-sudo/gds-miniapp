/**
 * 业务 API：把网关 action 映射成语义化方法
 * ----------------------------------------------------------------------------
 * 协议：{ action:'call', module, data:{ 目标云函数入参 } }
 * 网关验明身份后内部 callFunction 转发，并注入可信 openid。
 */
import { callGateway } from './client'

/** 统一包装：网关 call + 目标模块 + 目标 action */
const invoke = (module, data) => callGateway({ action: 'call', module, data })

/* ---------------- 认证 ---------------- */
export const authApi = {
  login: (username, password) => callGateway({ action: 'login', username, password }, false),
  whoami: () => callGateway({ action: 'whoami' }),
  changePassword: (oldPassword, newPassword) =>
    callGateway({ action: 'changePassword', oldPassword, newPassword }),
}

/* ---------------- 商品（goodsAdmin） ---------------- */
export const goodsApi = {
  // admin 用 scope=all 看全平台
  list: (params = {}) => invoke('goods', { action: 'list', scope: 'all', ...params }),
  detail: (id) => invoke('goods', { action: 'detail', id }),
  create: (data) => invoke('goods', { action: 'create', ...data }),
  update: (data) => invoke('goods', { action: 'update', ...data }),
  review: (id, status, reason = '') => invoke('goods', { action: 'review', id, status, reason }),
  shelf: (id, onShelf) => invoke('goods', { action: 'shelf', id, onShelf }),
  remove: (id) => invoke('goods', { action: 'remove', id }),
  uploadImageToken: (size, ext = 'jpg') => invoke('upload', { biz: 'img', size, ext }),
}

/* ---------------- 订单（dataQuery 读 + orderAdmin 写） ---------------- */
export const orderApi = {
  list: (params = {}) =>
    invoke('query', {
      collection: 'orders', scope: 'all',
      limit: params.limit || 100,
      orderBy: params.orderBy || { field: 'createdAt', dir: 'desc' },
      where: params.where || {},
    }),
  ship: (orderId, expressCompany, expressNo) =>
    invoke('order', { action: 'ship', orderId, expressCompany, expressNo }),
  close: (orderId) => invoke('order', { action: 'close', orderId }),
  confirmReceive: (orderId) => invoke('order', { action: 'confirmReceive', orderId }),
}

/* ---------------- 院子预定（bookings） ---------------- */
export const bookingApi = {
  list: (params = {}) =>
    invoke('query', {
      collection: 'bookings', scope: 'all',
      limit: params.limit || 100,
      orderBy: params.orderBy || { field: 'created_at', dir: 'desc' },
      where: params.where || {},
    }),
}

/* ---------------- 院子管理（yards） ---------------- */
export const yardApi = {
  list: (params = {}) =>
    invoke('query', {
      collection: 'yards', scope: 'all',
      limit: params.limit || 200,
      orderBy: params.orderBy || { field: 'updatedAt', dir: 'desc' },
      where: params.where || {},
    }),
}

/* ---------------- 内容审核（auditAdmin） ---------------- */
export const auditApi = {
  list: (params = {}) => invoke('audit', { action: 'list', ...params }),
  detail: (targetType, targetId) =>
    invoke('audit', { action: 'detail', targetType, targetId }),
  review: (targetType, targetId, status, reason) =>
    invoke('audit', { action: 'review', targetType, targetId, status, reason }),
  taskReview: (traceId, status, reason) =>
    invoke('audit', { action: 'taskReview', traceId, status, reason }),
}

/* ---------------- 店铺审核（shopApprove） ---------------- */
export const shopApi = {
  list: (status = 'pending') => invoke('shop', { action: 'list', status }),
  approve: (applicationId) => invoke('shop', { action: 'approve', applicationId }),
  reject: (applicationId, reason) => invoke('shop', { action: 'reject', applicationId, reason }),
}

/* ---------------- 数据看板统计 ---------------- */
export const dashboardApi = {
  stats: () => callGateway({ action: 'dashboardStats' }),
}

/* ---------------- 通用查询（dataQuery）：看板统计 ---------------- */
export const queryApi = {
  collection: (collection, params = {}) =>
    invoke('query', { collection, scope: 'all', limit: params.limit || 100, ...params }),
}

/* ---------------- 账号管理（仅 super_admin，网关直接 action） ---------------- */
export const userApi = {
  list: (params = {}) => invoke('users', { action: 'list', ...params }),
  detail: (id) => invoke('users', { action: 'detail', id }),
  updateRole: (id, role) => invoke('users', { action: 'updateRole', id, role }),
}

/* ---------------- 账号管理（仅 super_admin，网关直接 action） ---------------- */
export const adminApi = {
  list: () => callGateway({ action: 'adminList' }),
  create: (data) => callGateway({ action: 'adminCreate', ...data }),
  update: (data) => callGateway({ action: 'adminUpdate', ...data }),
  resetPassword: (id, newPassword) =>
    callGateway({ action: 'adminResetPassword', id, newPassword }),
  remove: (id) => callGateway({ action: 'adminRemove', id }),
}
