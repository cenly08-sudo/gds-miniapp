import { defineStore } from 'pinia'
import { silentLogin as loginFlow, logout as logoutFlow, isLogin as checkLogin } from '@/utils/auth'
import { getUserInfo, setUserInfo, getStorage, setStorage } from '@/utils/storage'
import {
  ROLE_LABELS,
  ROLE_PERMISSIONS,
  ROLE_BADGE,
  VIEW_AS_OPTIONS,
  VIEW_AS_STORAGE_KEY,
  effectiveRole,
} from '@/constants'

export const useUserStore = defineStore('user', {
  state: () => ({
    userInfo: getUserInfo(),
    loading: false,
    /**
     * 后台「身份视角」。null = 使用真实身份。
     * 例：社长切到 member 后，看到的后台模块和权限与社员一致，
     * 但账号本身仍是社长，随时可切回。
     */
    viewAsRole: getStorage(VIEW_AS_STORAGE_KEY, null) || null,
  }),

  getters: {
    isLogin: (s) => !!(s.userInfo && s.userInfo.role && s.userInfo.role !== 'guest'),
    /** 账号真实角色（后端下发，不随视角切换而改变） */
    realRole: (s) => (s.userInfo && s.userInfo.role) || 'guest',
    /**
     * 当前生效角色 = 视角角色 || 真实角色
     * ⚠️ 全站权限判定都以它为准，所以切视角后各处视图自动跟随，无需逐页改代码
     */
    role: (s) => {
      const real = (s.userInfo && s.userInfo.role) || 'guest'
      return effectiveRole(real, s.viewAsRole)
    },
    /** 是否正处于「非真实身份」的视角预览 */
    isViewAs: (s) => {
      const real = (s.userInfo && s.userInfo.role) || 'guest'
      return !!(s.viewAsRole && s.viewAsRole !== real && (VIEW_AS_OPTIONS[real] || []).includes(s.viewAsRole))
    },
    viewAsOptions: (s) => VIEW_AS_OPTIONS[(s.userInfo && s.userInfo.role) || 'guest'] || [],
    roleLabel: (s, g) => ROLE_LABELS[g.role] || '游客',
    realRoleLabel: (s, g) => ROLE_LABELS[g.realRole] || '游客',
    roleBadge: (s, g) => ROLE_BADGE[g.role] || ROLE_BADGE.guest,
    isAdmin: (s, g) => g.role === 'admin',
    isOwner: (s, g) => g.role === 'owner',
    isMemberRole: (s, g) => g.role === 'member',
    isGuest: (s, g) => g.role === 'guest',
    /** 权限判定：can('post' | 'review' | 'manageYard' | 'manageMember' | 'dashboard' | 'order' | 'book' | 'interact') */
    can: (s, g) => (perm) => (ROLE_PERMISSIONS[g.role] || []).includes(perm),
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
      this.viewAsRole = null
      setStorage(VIEW_AS_STORAGE_KEY, null)
    },

    /**
     * 切换后台身份视角。传 null 或角色本身 → 恢复真实身份。
     * @param {string|null} role admin | owner | member
     */
    setViewAsRole(role) {
      const real = (this.userInfo && this.userInfo.role) || 'guest'
      const allow = VIEW_AS_OPTIONS[real] || []
      // 越权视角一律忽略：防止手改缓存拿到不属于自己的权限
      if (!role || !allow.includes(role) || role === real) {
        this.viewAsRole = null
        setStorage(VIEW_AS_STORAGE_KEY, null)
      } else {
        this.viewAsRole = role
        setStorage(VIEW_AS_STORAGE_KEY, role)
      }
      return this.viewAsRole
    },
  },
})
