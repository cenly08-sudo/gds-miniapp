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
    // 这里不依赖 Pinia getter 的第二参数：微信开发者工具真机/模拟器冷启动时，
    // getter 可能先于 getters 代理对象注入，直接读 g.role 会触发白屏。
    roleLabel: (s) => {
      const real = (s.userInfo && s.userInfo.role) || 'guest'
      const role = effectiveRole(real, s.viewAsRole)
      return ROLE_LABELS[role] || '游客'
    },
    realRoleLabel: (s) => {
      const role = (s.userInfo && s.userInfo.role) || 'guest'
      return ROLE_LABELS[role] || '游客'
    },
    roleBadge: (s) => {
      const real = (s.userInfo && s.userInfo.role) || 'guest'
      const role = effectiveRole(real, s.viewAsRole)
      return ROLE_BADGE[role] || ROLE_BADGE.guest
    },
    isAdmin: (s) => {
      const real = (s.userInfo && s.userInfo.role) || 'guest'
      return effectiveRole(real, s.viewAsRole) === 'admin'
    },
    isOwner: (s) => {
      const real = (s.userInfo && s.userInfo.role) || 'guest'
      return effectiveRole(real, s.viewAsRole) === 'owner'
    },
    isMemberRole: (s) => {
      const real = (s.userInfo && s.userInfo.role) || 'guest'
      return effectiveRole(real, s.viewAsRole) === 'member'
    },
    isGuest: (s) => {
      const real = (s.userInfo && s.userInfo.role) || 'guest'
      return effectiveRole(real, s.viewAsRole) === 'guest'
    },
    /** 权限判定：can('post' | 'review' | 'manageYard' | 'manageMember' | 'dashboard' | 'order' | 'book' | 'interact') */
    can: (s) => (perm) => {
      const real = (s.userInfo && s.userInfo.role) || 'guest'
      const role = effectiveRole(real, s.viewAsRole)
      return (ROLE_PERMISSIONS[role] || []).includes(perm)
    },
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
      // 非游客本地态直接复用；游客态需要重新走 mock/真实登录，避免真机退出演示后永久看不到后台入口
      if (this.userInfo && this.userInfo.role && this.userInfo.role !== 'guest') return this.userInfo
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
