/**
 * 工分 store（一期·累积版）
 * 只在进入「我的」/工分页时拉取，不做全局常驻，避免每次启动多一次云调用。
 */
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getPoints, checkin as apiCheckin } from '@/api/points'

export const usePointsStore = defineStore('points', () => {
  const balance = ref(0)
  const totalEarned = ref(0)
  const list = ref([])
  const rules = ref({})
  const loaded = ref(false)

  async function refresh(limit = 30) {
    try {
      const r = await getPoints(limit)
      if (r && r.ok) {
        balance.value = (r.account && r.account.balance) || 0
        totalEarned.value = (r.account && r.account.totalEarned) || 0
        list.value = r.list || []
        rules.value = r.rules || {}
        loaded.value = true
      }
      return r
    } catch (e) {
      return { ok: false, message: (e && e.message) || '工分加载失败' }
    }
  }

  /** 签到，成功后刷新账户 */
  async function checkin() {
    const r = await apiCheckin()
    if (r && r.ok) await refresh()
    return r
  }

  return { balance, totalEarned, list, rules, loaded, refresh, checkin }
})
