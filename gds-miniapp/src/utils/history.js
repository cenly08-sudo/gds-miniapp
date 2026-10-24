/**
 * 浏览历史（本地）
 *
 * 纯本地存储，不落云、不上传 —— 浏览记录属于用户隐私，且量小价值低，
 * 没必要为了它引入服务端依赖。上限 100 条，超出淘汰最旧的。
 *
 * 结构：[{ id, type: 'post'|'food'|'yard', title, cover, sub, url, viewedAt }]
 */

import { getStorage, setStorage } from './storage'

const HISTORY_KEY = 'viewHistory'
const HISTORY_MAX = 100

export const HISTORY_TYPES = [
  { key: 'all', name: '全部', icon: '🕘' },
  { key: 'post', name: '帖子', icon: '📖' },
  { key: 'food', name: '食材', icon: '🌾' },
  { key: 'yard', name: '小院', icon: '🏡' },
]

export const HISTORY_TYPE_NAME = HISTORY_TYPES.reduce((m, t) => {
  m[t.key] = t.name
  return m
}, {})

/** 详情页对应的跳转路径（由 type + id 拼，避免存整串 URL 后类型改动失效） */
export function historyUrl(type, id) {
  if (type === 'post') return `/pages/post-detail/post-detail?id=${id}`
  if (type === 'food') return `/pages/food/detail/food-detail?id=${id}`
  if (type === 'yard') return `/pages/yard/immersive/yard-immersive?id=${id}`
  return ''
}

export function getHistory() {
  const list = getStorage(HISTORY_KEY, [])
  return Array.isArray(list) ? list : []
}

/**
 * 记录一次浏览
 * @param {{ id: string, type: string, title?: string, cover?: string, sub?: string }} item
 * @returns {Array} 更新后的列表
 */
export function pushHistory(item) {
  if (!item || !item.id || !item.type) return getHistory()
  try {
    // 同一条目重复浏览 → 原记录剔除，新记录插到队首（保持「最近浏览」语义）
    const rest = getHistory().filter((x) => !(x.id === item.id && x.type === item.type))
    const next = [
      {
        id: item.id,
        type: item.type,
        title: item.title || '',
        cover: item.cover || '',
        sub: item.sub || '',
        url: historyUrl(item.type, item.id),
        viewedAt: Date.now(),
      },
      ...rest,
    ].slice(0, HISTORY_MAX)
    setStorage(HISTORY_KEY, next)
    return next
  } catch (e) {
    console.warn('[gds] pushHistory 失败', e)
    return getHistory()
  }
}

/** 删除单条 */
export function removeHistory(type, id) {
  const next = getHistory().filter((x) => !(x.id === id && x.type === type))
  setStorage(HISTORY_KEY, next)
  return next
}

/** 清空全部 */
export function clearHistory() {
  setStorage(HISTORY_KEY, [])
  return []
}

/** 按天归档：[{ dateLabel, list: [] }] */
export function groupHistoryByDate(list = getHistory()) {
  const today = new Date()
  const todayStr = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`
  const y = new Date(Date.now() - 24 * 60 * 60 * 1000)
  const yStr = `${y.getFullYear()}-${y.getMonth() + 1}-${y.getDate()}`

  const buckets = []
  list.forEach((it) => {
    const d = new Date(it.viewedAt)
    const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
    let label = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`
    if (key === todayStr) label = '今天'
    else if (key === yStr) label = '昨天'

    let b = buckets.find((x) => x.key === key)
    if (!b) {
      b = { key, label, list: [] }
      buckets.push(b)
    }
    b.list.push(it)
  })
  return buckets
}
