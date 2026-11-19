/**
 * 后台（分包）专用 API
 *
 * ⚠️ 这个文件曾经放在 src/api/mgmt.js，被微信「代码质量」判为
 *    「主包内不应存在主包未使用的 JS 文件」——因为它只被 pages/mgmt 下的
 *    分包页面引用，主包一行都没用到，却跟着主包一起下载。
 *
 *    搬到分包范围内（src/pages/mgmt/）后，它被编译进 mgmt 分包，
 *    普通用户不点「管理后台」就永远不会下载这 4KB。
 *
 *    所以**不要**再把它挪回 src/api/ —— 除非主包也开始用它。
 *    依赖方向是单向的：分包可以 require 主包（utils / env / constants），
 *    主包不能 require 分包。这里只 import 主包的东西，方向正确。
 */
import request from '@/utils/request'
import { USE_MOCK, USE_CLOUD_SHOP, USE_CLOUD_CONTENT } from '@/env'
import { cloudQuery, hasCloud } from '@/utils/cloud-query'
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

/**
 * 商品管理走 goodsAdmin 云函数 —— 归属隔离与店铺资质闸都在服务端，
 * 前端怎么改参数都拿不到别人的商品，这是商品管理唯一的可信边界。
 *
 * ⚠️ 开关语义：跟随 USE_CLOUD_SHOP（商城域），而不是 USE_MOCK。
 *    因为商品读写必须同源 —— 写进云却从本地读，会出现「保存成功但列表没有」。
 */
const useGoodsCloud = () => USE_CLOUD_SHOP && hasCloud()

/** 经营概览统计：与云函数 buildStats 同口径，本地兜底时才用得上 */
export function calcGoodsStats(list = [], stockWarnLine = 10) {
  let onSale = 0
  let offShelf = 0
  let lowStock = 0
  let totalSales = 0
  let totalStockValue = 0
  for (const f of list) {
    const stock = Number(f.stock) || 0
    const warn = Number(f.stockWarn) || stockWarnLine
    if (f.onShelf === false) offShelf++
    else onSale++
    if (stock <= warn) lowStock++
    totalSales += Number(f.sales) || 0
    totalStockValue += stock * (Number(f.price) || 0)
  }
  return {
    total: list.length,
    onSale,
    offShelf,
    lowStock,
    totalSales,
    totalStockValue,
  }
}

/** 本地（演示/无云）下的商品列表：筛选、排序、统计都在前端做一遍 */
async function localGoods(params = {}) {
  const raw = await mockDirect({ url: '/mgmt/goods' })
  let list = Array.isArray(raw) ? raw : raw && raw.list ? raw.list : []

  const { keyword, category, shelf, stock, sort, stockWarnLine = 10 } = params
  if (category && category !== 'all') list = list.filter((f) => f.category === category)
  if (shelf === 'on') list = list.filter((f) => f.onShelf !== false)
  if (shelf === 'off') list = list.filter((f) => f.onShelf === false)
  if (stock === 'low') list = list.filter((f) => (Number(f.stock) || 0) <= (Number(f.stockWarn) || stockWarnLine))
  if (keyword) {
    const kw = String(keyword).trim().toLowerCase()
    list = list.filter((f) => String(f.name || '').toLowerCase().includes(kw))
  }
  if (sort === 'sales') list.sort((a, b) => (Number(b.sales) || 0) - (Number(a.sales) || 0))
  else if (sort === 'stock') list.sort((a, b) => (Number(a.stock) || 0) - (Number(b.stock) || 0))
  else if (sort === 'price') list.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0))

  return { list, stats: calcGoodsStats(list, Number(stockWarnLine)) }
}

/**
 * 商品列表（商城后台）
 * @param {object} params { keyword, category, shelf:'on'|'off', stock:'low', sort, stockWarnLine }
 * @returns {Promise<{list:Array, stats:object}>}
 */
export async function getMgmtGoods(params = {}) {
  if (!useGoodsCloud()) return localGoods(params)
  try {
    const r = await cloudCall('goodsAdmin', { action: 'list', ...params })
    const list = r.list || []
    return { list, stats: r.stats || calcGoodsStats(list, Number(params.stockWarnLine) || 10) }
  } catch (e) {
    console.warn('[gds] goodsAdmin.list 失败，降级本地数据：', (e && e.message) || e)
    return localGoods(params)
  }
}

/** 商品详情（归属不对云函数返回 403） */
export async function getMgmtGood(id) {
  if (!useGoodsCloud()) return mockDirect({ url: `/mgmt/goods/${id}` })
  try {
    const r = await cloudCall('goodsAdmin', { action: 'detail', id })
    return r.goods
  } catch (e) {
    console.warn('[gds] goodsAdmin.detail 失败，降级本地数据：', (e && e.message) || e)
    return mockDirect({ url: `/mgmt/goods/${id}` })
  }
}

/** 新建商品；返回带上服务端算出的 auditStatus */
export async function createMgmtGood(data) {
  if (!useGoodsCloud()) return mockDirect({ url: '/mgmt/goods', method: 'POST', data })
  return cloudCall('goodsAdmin', { action: 'create', ...normalizeGoodsPayload(data) })
}

/** 更新商品（白名单字段，服务端再校验一次） */
export async function updateMgmtGood(id, data) {
  if (!useGoodsCloud()) return mockDirect({ url: `/mgmt/goods/${id}`, method: 'PUT', data })
  return cloudCall('goodsAdmin', { action: 'update', id, ...normalizeGoodsPayload(data) })
}

/** 上下架 */
export async function toggleShelf(id, onShelf) {
  if (!useGoodsCloud()) return mockDirect({ url: `/mgmt/goods/${id}/toggle-shelf`, method: 'POST' })
  return cloudCall('goodsAdmin', { action: 'shelf', id, onShelf: !!onShelf })
}

/**
 * 认领无归属商品到当前账号（仅平台管理员）
 * 用于把灌种子进来的历史商品划到真实店主名下 —— 严格归属过滤后，
 * 没有这一步会让后台看起来空空如也。
 */
export async function claimMgmtGoods(ownerId) {
  if (!useGoodsCloud()) return { ok: false, claimed: 0, message: '本地演示模式无需认领' }
  return cloudCall('goodsAdmin', { action: 'claim', ownerId })
}

/** 删除（服务端软删，保留历史订单引用） */
export async function removeMgmtGood(id) {
  if (!useGoodsCloud()) return mockDirect({ url: `/mgmt/goods/${id}`, method: 'DELETE' })
  return cloudCall('goodsAdmin', { action: 'remove', id })
}

/**
 * 表单 payload → 云函数入参
 * 只做「字段对齐」，不做安全过滤 —— 过滤是服务端的事（EDITABLE 白名单）。
 */
function normalizeGoodsPayload(data = {}) {
  const out = { ...data }
  // 金额类字段前端按「元」收集，云库统一「分」
  ;['price', 'originPrice', 'groupPrice'].forEach((k) => {
    if (k in out) out[k] = Math.round(Number(out[k]) || 0)
  })
  ;['stock', 'stockWarn', 'groupMin'].forEach((k) => {
    if (k in out) out[k] = Math.round(Number(out[k]) || 0)
  })
  if ('cover' in out) {
    out.images = out.cover ? [out.cover] : []
    delete out.cover
  }
  // 检测报告：表单只填一句话，云库存 reports 结构（与 mock 同口径）
  if ('testReport' in out) {
    const txt = String(out.testReport || '').trim()
    out.reports = txt
      ? [{ title: '勤邦检测', org: '勤邦检测', reportNo: '', date: '', result: '合格', items: txt }]
      : []
    delete out.testReport
  }
  return out
}

/* ---------------- 院子管理（后台） ---------------- */

/** 院子列表（scope=self 仅看自己名下） */
const useYardCloud = () => !USE_MOCK || USE_CLOUD_CONTENT
export const getMgmtYards = (params = {}) => useYardCloud()
  ? cloudCall('yardAdmin', { action: 'list', scope: params.scope }).then((result) => result.list || [])
  : request({ url: '/mgmt/yards', data: params })

/** 院子详情 */
export const getMgmtYard = (id) => useYardCloud()
  ? cloudCall('yardAdmin', { action: 'detail', id }).then((result) => result.yard)
  : request({ url: `/mgmt/yards/${id}` })

/** 院子与公开展示使用同一个云端集合，失败时不伪装成本地保存成功。 */
export const saveMgmtYard = (id, data) => useYardCloud()
  ? cloudCall('yardAdmin', { action: id ? 'update' : 'create', id, data }).then((result) => result.yard)
  : request({ url: id ? `/mgmt/yards/${id}` : '/mgmt/yards', method: id ? 'PUT' : 'POST', data })

/** 上下架院子 */
export const toggleShelfYard = (id, onShelf) => useYardCloud()
  ? cloudCall('yardAdmin', { action: 'shelf', id, onShelf })
  : request({ url: `/mgmt/yards/${id}/toggle-shelf`, method: 'POST' })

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
