/**
 * 全局常量与枚举
 * 所有「字典类」数据集中在此，避免散落在页面里。
 */

/** 发帖主题（引导性，不强制） */
export const TOPICS = [
  { key: 'tianyuan', name: '田园生活', color: '#2e6b4f', desc: '记录一蔬一饭、四时农事' },
  { key: 'gengdu', name: '耕读笔记', color: '#c8a15a', desc: '读书、写字、心得' },
  { key: 'laodong', name: '劳动手记', color: '#8a6d4b', desc: '下地、做饭、动手' },
  { key: 'jiankang', name: '健康饮食', color: '#4caf7d', desc: '食养、食谱、体质' },
  { key: 'shian', name: '食品安全', color: '#d9534f', desc: '检测、溯源、避坑' },
]

export const TOPIC_MAP = TOPICS.reduce((m, t) => ((m[t.key] = t), m), {})

/** 耕读广场排序 */
export const PLAZA_SORTS = [
  { key: 'hot', name: '最热' },
  { key: 'new', name: '最新' },
]

/** 入池门槛：任一指标达标即入池（2026-09-29 决策） */
export const PLAZA_THRESHOLD = 10

/** 健康食材分类 */
export const FOOD_CATEGORIES = [
  { key: 'all', name: '全部' },
  { key: 'gonggang', name: '供港食品' },
  { key: 'yaoshi', name: '药食同源' },
  { key: 'fresh', name: '时令生鲜' },
  { key: 'grain', name: '五谷杂粮' },
]

/** 小院类型 */
export const YARD_TYPES = [
  { key: 'all', name: '全部' },
  { key: 'country', name: '乡村院子' },
  { key: 'villa', name: '城市别墅' },
  { key: 'academy', name: '书院' },
  { key: 'branch', name: '耕读社分院' },
  { key: 'idle', name: '闲置房子' },
]

/** 预定周期 */
export const YARD_PERIODS = [
  { key: 'week', name: '按周', unit: '周' },
  { key: 'month', name: '按月', unit: '月' },
  { key: 'year', name: '按年', unit: '年' },
]

/** 预定状态 */
export const BOOKING_STATUS = {
  pending: { name: '待确认', color: '#e6a23c' },
  confirmed: { name: '已确认', color: '#2e6b4f' },
  paid: { name: '已收款', color: '#4caf7d' },
  cancelled: { name: '已取消', color: '#a8a8a8' },
}

/** 订单状态 */
export const ORDER_STATUS = {
  unpaid: { name: '待支付', color: '#e6a23c' },
  paid: { name: '待发货', color: '#2e6b4f' },
  shipped: { name: '已发货', color: '#4caf7d' },
  done: { name: '已完成', color: '#7c7c7c' },
  closed: { name: '已关闭', color: '#a8a8a8' },
}
