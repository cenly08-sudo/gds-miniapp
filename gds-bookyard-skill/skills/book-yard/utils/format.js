// skills/book-yard/utils/format.js

const PERIOD_LABEL = { week: '周', month: '月', year: '年' }
const STATUS_LABEL = {
  pending: '待确认',
  confirmed: '已确认',
  completed: '已完成',
  cancelled: '已取消'
}

function periodLabel(p) {
  return PERIOD_LABEL[p] || '月'
}

function statusLabel(s) {
  return STATUS_LABEL[s] || '待确认'
}

function money(n) {
  const v = Math.round(Number(n) || 0)
  return '¥' + v.toLocaleString('zh-CN')
}

// 两个 YYYY-MM-DD 之间的天数差
function daysBetween(startDate, endDate) {
  const a = new Date(startDate + 'T00:00:00')
  const b = new Date(endDate + 'T00:00:00')
  if (isNaN(a.getTime()) || isNaN(b.getTime())) return NaN
  return Math.round((b - a) / 86400000)
}

// 根据入住天数推断计价周期：<=10 天用周，<=400 天用月，否则用年
function inferPeriod(days) {
  if (!days || isNaN(days) || days <= 0) return null
  if (days <= 10) return 'week'
  if (days <= 400) return 'month'
  return 'year'
}

// 日期格式校验
function isValidDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = new Date(s + 'T00:00:00')
  return !isNaN(d.getTime())
}

// 给用户看的日期文案：2026-10-01 → 10月1日
function humanDate(s) {
  if (!isValidDate(s)) return s
  const parts = s.split('-')
  return Number(parts[1]) + '月' + Number(parts[2]) + '日'
}

module.exports = {
  periodLabel,
  statusLabel,
  money,
  daysBetween,
  inferPeriod,
  isValidDate,
  humanDate
}
