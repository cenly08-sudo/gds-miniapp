import { defineStore } from 'pinia'
import { silentLogin as loginFlow, logout as logoutFlow, isLogin as checkLogin } from '@/utils/auth'
import { getUserInfo, setUserInfo } from '@/utils/storage'

export const useUserStore = defineStore('user', {
  state: () => ({
    userInfo: getUserInfo(),
    loading: false,
  }),

  getters: {
    isLogin: () => checkLogin(),
    nickname: (s) => (s.userInfo && s.userInfo.nickname) || '未登录',
    avatar: (s) => (s.userInfo && s.userInfo.avatar) || '',
    bio: (s) => (s.userInfo && s.userInfo.bio) || '',
    level: (s) => (s.userInfo && s.userInfo.level) || '普通用户',
    isMember: (s) => !!(s.userInfo && s.userInfo.level === '会员'),
    stats: (s) => (s.userInfo && s.userInfo.stats) || { posts: 0, likes: 0, favorites: 0, bookings: 0 },
  },

  actions: {
    /** 进入 App 静默登录 */
    async silentLogin() {
      if (this.userInfo && checkLogin()) return this.userInfo
      this.loading = true
      try {
        const u = await loginFlow()
        if (u) {
          this.userInfo = u
          setUserInfo(u)
        }
        return u
      } finally {
        this.loading = false
      }
    },

    setUser(u) {
      this.userInfo = u
      setUserInfo(u)
    },

    /** 局部更新资料 */
    patchUser(partial) {
      this.userInfo = Object.assign({}, this.userInfo, partial)
      setUserInfo(this.userInfo)
    },

    logout() {
      logoutFlow()
      this.userInfo = null
    },
  },
})
