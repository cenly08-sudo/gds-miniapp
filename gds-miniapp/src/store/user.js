import { defineStore } from 'pinia'
import { silentLogin as loginFlow, logout as logoutFlow, isLogin as checkLogin } from '@/utils/auth'
import { getUserInfo, setUserInfo } from '@/utils/storage'
import { ROLE_LABELS, ROLE_PERMISSIONS, ROLE_BADGE } from '@/constants'

export const useUserStore = defineStore('user', {
  state: () => ({
    userInfo: getUserInfo(),
    loading: false,
  }),

  getters: {
    isLogin: (s) => !!(s.userInfo && s.userInfo.role && s.userInfo.role !== 'guest'),
    // 角色
    role: (s) => (s.userInfo && s.userInfo.role) || 'guest',
    roleLabel: (s) => ROLE_LABELS[(s.userInfo && s.userInfo.role) || 'guest'] || '游客',
    roleBadge: (s) => ROLE_BADGE[(s.userInfo && s.userInfo.role) || 'guest'] || ROLE_BADGE.guest,
    isAdmin: (s) => (s.userInfo && s.userInfo.role) === 'admin',
    isOwner: (s) => (s.userInfo && s.userInfo.role) === 'owner',
    isMemberRole: (s) => (s.userInfo && s.userInfo.role) === 'member',
    isGuest: (s) => (s.userInfo && s.userInfo.role) === 'guest',
    /** 权限判定：can('post' | 'review' | 'manageYard' | 'manageMember' | 'dashboard' | 'order' | 'book' | 'interact') */
    can: (s) => (perm) => (ROLE_PERMISSIONS[(s.userInfo && s.userInfo.role) || 'guest'] || []).includes(perm),
    // 资料
    nickname: (s) => (s.userInfo && s.userInfo.nickname) || '游客',
    avatar: (s) => (s.userInfo && s.userInfo.avatar) || '',
    bio: (s) => (s.userInfo && s.userInfo.bio) || '',
    level: (s) => (s.userInfo && s.userInfo.level) || '普通用户',
    isMember: (s) => !!(s.userInfo && s.userInfo.level === '会员'),
    stats: (s) => (s.userInfo && s.userInfo.stats) || { posts: 0, likes: 0, favorites: 0, bookings: 0 },
  },

  actions: {
    /** 进入 App 静默登录 */
    async silentLogin() {
      // 已有本地态（含「游客」演示态）则不覆盖，避免退出演示后被自动登录
      if (this.userInfo) return this.userInfo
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
