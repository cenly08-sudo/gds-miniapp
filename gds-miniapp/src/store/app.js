import { defineStore } from 'pinia'

/**
 * 全局运行时状态：状态栏高度、导航栏高度、安全区等
 * 首页 / 我的空间用了自定义导航栏（navigationStyle: custom），需要这些数值。
 */
export const useAppStore = defineStore('app', {
  state: () => ({
    statusBarHeight: 20,
    navBarHeight: 44,
    safeAreaBottom: 0,
    windowWidth: 375,
    windowHeight: 667,
    /** 全局搜索关键词（首页搜索框 → 广场） */
    plazaKeyword: '',
  }),

  getters: {
    /** 自定义导航栏总高度 = 状态栏 + 导航条 */
    navTotalHeight: (s) => s.statusBarHeight + s.navBarHeight,
  },

  actions: {
    initSystemInfo() {
      try {
        const info = uni.getSystemInfoSync()
        this.statusBarHeight = info.statusBarHeight || 20
        this.windowWidth = info.windowWidth || 375
        this.windowHeight = info.windowHeight || 667
        // 胶囊按钮高度决定导航条高度（微信端）
        // #ifdef MP-WEIXIN
        const menu = uni.getMenuButtonBoundingClientRect && uni.getMenuButtonBoundingClientRect()
        if (menu && menu.height) {
          this.navBarHeight = (menu.top - this.statusBarHeight) * 2 + menu.height
        }
        // #endif
        this.safeAreaBottom = info.safeAreaInsets ? info.safeAreaInsets.bottom || 0 : 0
      } catch (e) {
        console.warn('[gds] getSystemInfo 失败', e)
      }
    },

    setPlazaKeyword(kw) {
      this.plazaKeyword = kw
    },
  },
})
