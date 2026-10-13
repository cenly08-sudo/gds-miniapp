import { defineStore } from 'pinia'

const KEY = 'gds_track_events'
const MAX = 500

/**
 * 埋点统计：本地持久化 + 聚合
 * 真实环境可把 record 同步到云函数 /track；此处以本地 localStorage 为可信源，便于演示与离线统计。
 */
export const useTrackStore = defineStore('track', {
  state: () => ({
    events: [],
    counts: {},
  }),

  getters: {
    total: (s) => s.events.length,
    recent: (s) => s.events.slice(0, 50),
    sortedCounts: (s) =>
      Object.entries(s.counts)
        .map(([event, count]) => ({ event, count }))
        .sort((a, b) => b.count - a.count),
  },

  actions: {
    hydrate() {
      try {
        this.events = uni.getStorageSync(KEY) || []
      } catch (e) {
        this.events = []
      }
      this.reindex()
    },

    reindex() {
      const c = {}
      this.events.forEach((e) => {
        c[e.event] = (c[e.event] || 0) + 1
      })
      this.counts = c
    },

    record(event, payload = {}) {
      this.events.unshift({ event, payload, ts: Date.now() })
      if (this.events.length > MAX) this.events.length = MAX
      this.counts[event] = (this.counts[event] || 0) + 1
      try {
        uni.setStorageSync(KEY, this.events)
      } catch (e) {
        /* ignore */
      }
    },

    clear() {
      this.events = []
      this.counts = {}
      try {
        uni.removeStorageSync(KEY)
      } catch (e) {
        /* ignore */
      }
    },
  },
})
