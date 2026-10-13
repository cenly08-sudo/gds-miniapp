import { defineStore } from 'pinia'
import { getNotifications, markNotificationRead, markAllRead } from '@/api/message'

/**
 * 消息中心：未读角标 + 列表
 */
export const useMessageStore = defineStore('message', {
  state: () => ({
    list: [],
    unread: 0,
    loading: false,
    loaded: false,
  }),

  getters: {
    /** 按分类筛选：all / interact(like|comment|follow|rebate) / order / system */
    filtered: (s) => (cat) => {
      if (cat === 'all') return s.list
      if (cat === 'interact') return s.list.filter((n) => ['like', 'comment', 'follow', 'rebate'].includes(n.type))
      return s.list.filter((n) => n.type === cat)
    },
  },

  actions: {
    async load(force = false) {
      if (this.loading) return
      if (this.loaded && !force) return
      this.loading = true
      try {
        const res = await getNotifications({ page: 1, pageSize: 50 })
        this.list = res.list || []
        this.unread = this.list.filter((n) => !n.isRead).length
        this.loaded = true
      } catch (e) {
        /* ignore */
      } finally {
        this.loading = false
      }
    },

    async markRead(id) {
      const it = this.list.find((x) => x.id === id)
      if (it && !it.isRead) {
        it.isRead = true
        this.unread = Math.max(0, this.unread - 1)
        try {
          await markNotificationRead(id)
        } catch (e) {
          /* ignore */
        }
      }
    },

    async markAll() {
      if (!this.unread) return
      this.list.forEach((n) => (n.isRead = true))
      this.unread = 0
      try {
        await markAllRead()
      } catch (e) {
        /* ignore */
      }
    },
  },
})
