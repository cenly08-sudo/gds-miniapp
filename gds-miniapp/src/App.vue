<template>
  <!-- 全局浮动客服入口（右下角，可收缩到侧边栏；客服会话页内自动隐藏） -->
  <gds-cs-fab />
  <!-- 真人客服兜底弹层（按顺序：尹志辉首选 / 岑德东备选） -->
  <gds-cs-agents />
</template>

<script setup>
import { onLaunch, onShow, onHide, onError } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/user'
import { bindInviter } from '@/api/user'
import { CLOUD_ENV } from '@/env'
import { syncCurrentRoute } from '@/store/nav'
import { track } from '@/utils/track'

/** 微信端：在 app 启动时初始化云开发（真·混元走 wx.cloud.extend.AI，须先 init） */
function initCloud() {
  if (typeof wx !== 'undefined' && wx.cloud && !wx.cloud.inited) {
    try {
      wx.cloud.init({ env: CLOUD_ENV, traceUser: false })
    } catch (e) {
      // 初始化失败不能拖垮整个 App（否则各页白屏）；记录原因供页面展示
      try {
        uni.setStorageSync('gds_cloud_init_error', (e && (e.errMsg || e.message)) || String(e))
      } catch (e2) {
        /* ignore */
      }
    }
  }
}

/** 同一次 session 内只提示一次 */
let inviterPrompted = false

/** 读取启动/显示参数里的 inviter，邀请码 → 弹窗确认 → 绑定推荐人 */
async function handleInviter() {
  if (inviterPrompted) return
  let inviter = ''
  try {
    const launch = wx.getLaunchOptionsSync && wx.getLaunchOptionsSync()
    if (launch && launch.query) inviter = launch.query.inviter || ''
  } catch (e) {
    /* ignore */
  }
  if (!inviter) return
  inviterPrompted = true

  const userStore = useUserStore()
  // 已绑定过就不弹
  const inviterId = userStore.userInfo && userStore.userInfo.inviterId
  if (inviterId) return

  uni.showModal({
    title: '邀请确认',
    content: `你通过「${inviter}」的邀请进入，是否接受他的推荐关系？接受后，他能在你后续消费时获得分享奖励。`,
    confirmText: '接受',
    cancelText: '暂不接受',
    success: async (r) => {
      if (!r.confirm) return
      try {
        await bindInviter(inviter)
        uni.showToast({ title: '已接受邀请', icon: 'success' })
        // 刷新 user 信息（inviterId 落地）
        userStore.silentLogin()
      } catch (e) {
        uni.showToast({ title: e.message || '绑定失败', icon: 'none' })
      }
    },
  })
}

onLaunch(async () => {
  console.log('[gds] App Launch')
  // 微信端：初始化云开发（真·混元通道前置）
  initCloud()
  // 静默登录（mock 阶段直接给一个本地用户；真实阶段走 uni.login + 后端 code2session）
  const userStore = useUserStore()
  await userStore.silentLogin()
  // 页面内守卫触发登录成功后，同步 pinia store（避免各页停留游客态）
  uni.$on('gds:user-logged-in', (u) => {
    if (u) userStore.setUser(u)
  })
  handleInviter()

  // 全局路由同步（供悬浮客服入口判断是否在客服页内）
  syncCurrentRoute()
  ;['navigateTo', 'redirectTo', 'reLaunch', 'switchTab'].forEach((m) => {
    uni.addInterceptor(m, {
      success() {
        setTimeout(syncCurrentRoute, 60)
      },
    })
  })
})

onShow(() => {
  console.log('[gds] App Show')
  track('app_show', {})
  // 热启动时也检查 inviter（用户从分享链接再次进入）
  handleInviter()
})

onHide(() => {
  console.log('[gds] App Hide')
})

// 全局兜底：体验版/真机上偶发的脚本错误，默认会被静默吞掉，
// 这里统一落日志并轻提示，避免「点了没反应又说不清哪错」。
onError((err) => {
  const msg = (err && (err.message || err.errMsg)) || String(err)
  console.error('[gds] 全局未捕获错误:', err)
  // 只在非生产静默提示，避免打扰用户
  if (!msg.includes('ResizeObserver')) {
    uni.showToast({ title: '页面出错了，请重试', icon: 'none' })
  }
})
</script>

<style lang="scss">
/* ============ 全局基础样式 ============ */
page {
  background-color: $gds-bg;
  color: $gds-text;
  font-size: 28rpx;
  line-height: 1.6;
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', Helvetica, Arial,
    'Microsoft YaHei', sans-serif;
  -webkit-font-smoothing: antialiased;
}

view,
text,
scroll-view,
swiper,
swiper-item {
  box-sizing: border-box;
}

image {
  display: block;
}

/* 通用容器 */
.gds-page {
  min-height: 100vh;
  background-color: $gds-bg;
}

.gds-container {
  padding: 0 28rpx;
}

/* 卡片 */
.gds-card {
  background-color: $gds-card;
  border-radius: 20rpx;
  padding: 28rpx;
  margin-bottom: 24rpx;
  box-shadow: 0 4rpx 20rpx rgba(60, 50, 30, 0.05);
}

/* 文字工具类 */
.gds-title {
  font-size: 34rpx;
  font-weight: 600;
  color: $gds-text;
}

.gds-sub {
  font-size: 24rpx;
  color: $gds-text-sub;
}

.gds-muted {
  font-size: 22rpx;
  color: $gds-text-light;
}

.gds-ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gds-clamp-2 {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}

.gds-clamp-3 {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
}

/* 主按钮 */
.gds-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 88rpx;
  border-radius: 44rpx;
  font-size: 30rpx;
  font-weight: 500;
  color: #fff;
  background-color: $gds-primary;
  transition: opacity 0.2s;

  &:active {
    opacity: 0.85;
  }

  &.is-plain {
    color: $gds-primary;
    background-color: transparent;
    border: 2rpx solid $gds-primary;
  }

  &.is-gold {
    background-color: $gds-accent;
  }

  &.is-disabled {
    background-color: #cfcfcf;
    color: #fff;
  }
}

/* 安全区 */
.gds-safe-bottom {
  padding-bottom: constant(safe-area-inset-bottom);
  padding-bottom: env(safe-area-inset-bottom);
}

/* 分割线 */
.gds-divider {
  height: 1rpx;
  background-color: $gds-border;
}
</style>
