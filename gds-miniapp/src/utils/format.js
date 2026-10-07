/**
 * 格式化工具
 */

/** 相对时间：刚刚 / x分钟前 / x小时前 / x天前 / YYYY-MM-DD */
export function fromNow(ts) {
  if (!ts) return ''
  const now = Date.now()
  const diff = Math.max(0, now - Number(ts))
  const min = 60 * 1000
  const hour = 60 * min
  const day = 24 * hour
  if (diff < min) return '刚刚'
  if (diff < hour) return Math.floor(diff / min) + '分钟前'
  if (diff < day) return Math.floor(diff / hour) + '小时前'
  if (diff < 7 * day) return Math.floor(diff / day) + '天前'
  return formatDate(ts)
}

/** YYYY-MM-DD */
export function formatDate(ts, sep = '-') {
  const d = new Date(Number(ts))
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${sep}${p(d.getMonth() + 1)}${sep}${p(d.getDate())}`
}

/** YYYY-MM-DD HH:mm */
export function formatDateTime(ts) {
  const d = new Date(Number(ts))
  const p = (n) => String(n).padStart(2, '0')
  return `${formatDate(ts)} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** 数字缩写：1234 → 1234；12345 → 1.2w */
export function formatCount(n) {
  const num = Number(n) || 0
  if (num < 10000) return String(num)
  return (num / 10000).toFixed(1).replace(/\.0$/, '') + 'w'
}

/** 价格：分 → 元（保留 2 位，去掉多余的 .00） */
export function formatPrice(fen) {
  const yuan = (Number(fen) || 0) / 100
  return yuan % 1 === 0 ? String(yuan) : yuan.toFixed(2)
}

/** 元 → 分 */
export const yuanToFen = (yuan) => Math.round((Number(yuan) || 0) * 100)

/** 距离：米 → 友好文案 */
export function formatDistance(m) {
  const n = Number(m) || 0
  return n < 1000 ? `${n}m` : `${(n / 1000).toFixed(1)}km`
}

/** 手机号脱敏 */
export function maskPhone(phone) {
  const s = String(phone || '')
  return s.length === 11 ? s.replace(/(\d{3})\d{4}(\d{4})/, '$1****$2') : s
}
