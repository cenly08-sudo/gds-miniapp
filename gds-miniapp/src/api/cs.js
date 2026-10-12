// AI 客服咨询记录：本地缓存 + 云端留存（按账号跨设备）
// 策略：本地立即落一份（离线可用、读取秒开），USE_MOCK=false 时同步到云函数 csSync
import { USE_MOCK } from '@/env'
import { getStorage, setStorage } from '@/utils/storage'

export const CS_HISTORY_KEY = 'gds_cs_chat_history'

const hasCloud = () => typeof wx !== 'undefined' && !!wx.cloud

/** 只保留 role/content，剔除流式占位（typing）等字段 */
export function sanitizeMessages(messages) {
  if (!Array.isArray(messages)) return []
  return messages
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map((m) => ({ role: m.role, content: m.content }))
}

/* ---------- 本地缓存 ---------- */
export function loadCsLocal() {
  const s = getStorage(CS_HISTORY_KEY)
  return Array.isArray(s) ? sanitizeMessages(s) : []
}

export function saveCsLocal(messages) {
  setStorage(CS_HISTORY_KEY, sanitizeMessages(messages))
}

/* ---------- 云端 ---------- */

/** 读取咨询记录：云端优先，失败/未接云回退本地 */
export async function loadCsHistory() {
  if (USE_MOCK || !hasCloud()) return loadCsLocal()
  return new Promise((resolve) => {
    wx.cloud.callFunction({
      name: 'csSync',
      data: { action: 'load' },
      success: (res) => {
        const r = res.result || {}
        if (r.ok && Array.isArray(r.messages)) {
          const list = sanitizeMessages(r.messages)
          saveCsLocal(list)
          resolve(list)
        } else {
          resolve(loadCsLocal())
        }
      },
      fail: () => resolve(loadCsLocal()),
    })
  })
}

/** 保存咨询记录：本地立即落一份 + 云端异步同步 */
export async function saveCsHistory(messages) {
  saveCsLocal(messages)
  if (USE_MOCK || !hasCloud()) return { synced: false }
  return new Promise((resolve) => {
    wx.cloud.callFunction({
      name: 'csSync',
      data: { action: 'save', messages: sanitizeMessages(messages) },
      success: (res) => resolve({ synced: !!(res.result && res.result.ok) }),
      fail: () => resolve({ synced: false }),
    })
  })
}

/** 清空当前对话（云端会先把当前会话归档，再清空，不留空档） */
export async function clearCsHistory() {
  setStorage(CS_HISTORY_KEY, [])
  if (USE_MOCK || !hasCloud()) return { synced: false, archived: 0 }
  return new Promise((resolve) => {
    wx.cloud.callFunction({
      name: 'csSync',
      data: { action: 'clear' },
      success: (res) => {
        const r = res.result || {}
        resolve({ synced: !!r.ok, archived: r.archived || 0 })
      },
      fail: () => resolve({ synced: false, archived: 0 }),
    })
  })
}

/** 历史会话存档摘要列表（供「咨询记录」入口展示） */
export async function loadCsArchives() {
  if (USE_MOCK || !hasCloud()) return { synced: false, list: [] }
  return new Promise((resolve) => {
    wx.cloud.callFunction({
      name: 'csSync',
      data: { action: 'archives' },
      success: (res) => {
        const r = res.result || {}
        resolve({ synced: !!r.ok, list: r.list || [] })
      },
      fail: () => resolve({ synced: false, list: [] }),
    })
  })
}

/** 某条历史存档全文（只读回看） */
export async function loadCsArchive(id) {
  if (USE_MOCK || !hasCloud()) return { synced: false, messages: [] }
  return new Promise((resolve) => {
    wx.cloud.callFunction({
      name: 'csSync',
      data: { action: 'archive', archiveId: id },
      success: (res) => {
        const r = res.result || {}
        resolve({ synced: !!r.ok, messages: sanitizeMessages(r.messages || []) })
      },
      fail: () => resolve({ synced: false, messages: [] }),
    })
  })
}
