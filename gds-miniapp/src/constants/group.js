/**
 * 社区团购（团长制）常量
 *
 * 业务模型：
 *   团长（group_leaders，需 admin 审核）
 *     └─ 自提点（group_pickups，一个团长可有多个）
 *          └─ 团期（groups，团长发起的一次开团）
 *               └─ 跟单（group_orders，邻居们的下单记录）
 *
 * 与既有循环的区别：
 *   · 商城是「人找货」即时配送，团购是「团长找人」按期自提
 *   · 团购不复用 cart/order-confirm 流程 —— 它先跟单进团，截单后才真正生成支付订单
 */

/** 团长申请状态 */
export const LEADER_STATUS = {
  pending: '待审核',
  approved: '已通过',
  rejected: '已驳回',
}

/**
 * 团期状态机
 * recruiting 招募中 → locked 已截单（成团）→ delivering 配送中 → done 已完成
 *                   ↘ closed 流团（未达门槛，自动退款）
 */
export const GROUP_STATUS = {
  recruiting: '招募中',
  locked: '已成团',
  delivering: '配送中',
  done: '已完成',
  closed: '已流团',
}

/** 团期状态对应的视觉色（与设计系统一致） */
export const GROUP_STATUS_COLOR = {
  recruiting: '#2e6b4f',
  locked: '#c8a15a',
  delivering: '#4c90c0',
  done: '#7a766c',
  closed: '#9a9a9a',
}

/** 跟单状态 */
export const GROUP_ORDER_STATUS = {
  unpaid: '待付款',
  paid: '已付款',
  picked: '已提货',
  refunded: '已退款',
}

/** 默认佣金比例（%），admin 可在审核时调整 */
export const DEFAULT_COMMISSION_RATE = 5

/** 团期默认有效期：7 天 */
export const DEFAULT_GROUP_DAYS = 7

/** 自提时间文案：截单后第 2 天 16:00 自提 */
export const DEFAULT_PICKUP_HOUR = 16

/**
 * 计算团进度（0-100）
 * @param {object} g 团期
 * @returns {{percent:number, label:string, reached:boolean}}
 */
export function groupProgress(g) {
  if (!g) return { percent: 0, label: '—', reached: false }
  const target = Number(g.minAmount || 0) // 单位：分
  const cur = Number((g.stats && g.stats.amount) || 0)
  if (target <= 0) {
    // 没设金额门槛时按人数算
    const minQty = Number(g.minQty || 0)
    const curQty = Number((g.stats && g.stats.qty) || 0)
    const p = minQty > 0 ? Math.min(100, Math.round((curQty / minQty) * 100)) : 100
    return { percent: p, label: `${curQty}/${minQty} 件`, reached: curQty >= minQty }
  }
  const p = Math.min(100, Math.round((cur / target) * 100))
  return {
    percent: p,
    label: `¥${(cur / 100).toFixed(0)} / ¥${(target / 100).toFixed(0)}`,
    reached: cur >= target,
  }
}

/**
 * 团期是否还能跟单
 * @param {object} g 团期
 * @returns {boolean}
 */
export function canJoin(g) {
  if (!g) return false
  if (g.status !== 'recruiting') return false
  if (g.endAt && g.endAt < Date.now()) return false
  return true
}

/** 距截单倒计时文案 */
export function countdownText(g) {
  if (!g || !g.endAt) return ''
  const left = Number(g.endAt) - Date.now()
  if (left <= 0) return '已截单'
  const d = Math.floor(left / 86400000)
  const h = Math.floor((left % 86400000) / 3600000)
  const m = Math.floor((left % 3600000) / 60000)
  if (d > 0) return `剩 ${d} 天 ${h} 小时`
  if (h > 0) return `剩 ${h} 小时 ${m} 分`
  return `剩 ${m} 分钟`
}
