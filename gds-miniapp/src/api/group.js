/**
 * 团购 API 层
 *
 * 双通道：
 *   USE_MOCK=true  → 本地 mock 引擎（内存 + storage，演示链路自洽）
 *   USE_MOCK=false → 云函数 groupBuy（服务端二次校验，唯一真源）
 *
 * 页面只从这里取数，不直接碰 wx.cloud，也不直接碰 mock。
 * 云端抛错时降级到 mock 并记一笔降级原因（避免整页白屏）。
 */
import { USE_MOCK } from '@/env'
import { cloudCall } from '@/utils/cloud'
import * as mock from '@/mock/group'

let lastSource = USE_MOCK ? 'mock' : 'cloud'
let lastError = ''

export function getGroupDiag() {
  return { source: lastSource, error: lastError }
}

/**
 * 声明「管理后台」身份后再取数。
 * 真实环境：角色由服务端按 openid 查 users.role 判定，本方法空转，不存在越权风险。
 * 演示环境：mock 没有登录态，靠这个开关区分「后台视角」与「普通用户视角」。
 */
export function setAdminMode(v) {
  mock.setAdminMode(v)
}

/**
 * 统一分发
 * @param {string} action 云函数动作名
 * @param {object} payload 参数
 * @param {string} mockMethod mock 引擎里的同名方法
 */
async function dispatch(action, payload, mockMethod) {
  if (USE_MOCK) return mock[mockMethod](payload || {})
  try {
    const res = await cloudCall('groupBuy', Object.assign({ action }, payload))
    lastSource = 'cloud'
    lastError = ''
    return res
  } catch (e) {
    lastSource = 'mock'
    lastError = (e && (e.errMsg || e.message)) || String(e || 'unknown')
    console.warn(`[gds] 团购云调用 ${action} 失败，降级本地演示数据：`, lastError)
    return mock[mockMethod](payload || {})
  }
}

/* ---------------- 读侧 ---------------- */

/** 当前用户的团长身份（是否已通过 / 是否有待审申请） */
export const bootstrap = () => dispatch('bootstrap', {}, 'bootstrap')

/** 自提点列表 @param {object} p { leaderId? } */
export const listPickups = (p) => dispatch('listPickups', p, 'listPickups')

/**
 * 团期列表
 * @param {object} p { status?, pickupId?, leaderId?, keyword?, limit? }
 *   status 支持逗号分隔：'recruiting,locked'
 */
export const listGroups = (p) => dispatch('listGroups', p, 'listGroups')

/** 团期详情（含跟单列表、是否本人发起） */
export const groupDetail = (groupId) => dispatch('groupDetail', { groupId }, 'groupDetail')

/** 我的团购：我参与的团 + 我的跟单 + 我发起的团 */
export const myGroups = () => dispatch('myGroups', {}, 'myGroups')

/** 团长申请队列（管理后台） @param {object} p { status? } */
export const listLeaders = (p) => dispatch('listLeaders', p, 'listLeaders')

/** 某团期的全部跟单（团长 / admin） */
export const listGroupOrders = (groupId) => dispatch('listGroupOrders', { groupId }, 'listGroupOrders')

/* ---------------- 团长申请 / 审核 ---------------- */

export const applyLeader = (form) => dispatch('applyLeader', { form }, 'applyLeader')

/**
 * 团长审核
 * @param {object} p { leaderId, approve, rejectReason?, commissionRate? }
 */
export const auditLeader = (p) => dispatch('auditLeader', p, 'auditLeader')

/* ---------------- 自提点维护 ---------------- */

export const upsertPickup = (pickup) => dispatch('upsertPickup', { pickup }, 'upsertPickup')
export const removePickup = (id) => dispatch('removePickup', { id }, 'removePickup')

/* ---------------- 团期 ---------------- */

export const createGroup = (group) => dispatch('createGroup', { group }, 'createGroup')

/** 跟单 @param {object} p { groupId, items:[{foodId,skuId,qty}], nickname?, avatar?, remark? } */
export const joinGroup = (p) => dispatch('joinGroup', p, 'joinGroup')

/** 团长推进团期状态：locked / delivering / done / closed */
export const updateGroupStatus = (groupId, status) =>
  dispatch('updateGroupStatus', { groupId, status }, 'updateGroupStatus')

/** 自提核销（仅已付款跟单） */
export const pickupConfirm = (orderId) => dispatch('pickupConfirm', { orderId }, 'pickupConfirm')

/* ---------------- 仅演示环境可用 ---------------- */

/** 本地演示：待审申请直接通过（真实环境由管理后台走 auditLeader） */
export function devApproveLeader() {
  if (USE_MOCK) return mock.devApproveLeader()
  return Promise.reject(new Error('真实环境请在管理后台审核团长'))
}

/** 本地演示：跟单置为已付款（真实环境走微信支付，受支付总闸控制） */
export function devPayGroupOrder(orderId) {
  if (USE_MOCK) return mock.payGroupOrder(orderId)
  return Promise.reject(new Error('真实环境请通过微信支付完成付款'))
}

/** 本地演示：开团选品的候选商品（真实环境直接读 foods 集合） */
export function candidateFoods() {
  if (USE_MOCK) return mock.candidateFoods()
  return Promise.resolve({ ok: true, list: [] })
}

/** 本地演示：重置团购演示数据 */
export function resetGroupDemo() {
  if (USE_MOCK) {
    mock.resetSeed()
    return Promise.resolve({ ok: true })
  }
  return Promise.reject(new Error('真实环境不可重置数据'))
}
