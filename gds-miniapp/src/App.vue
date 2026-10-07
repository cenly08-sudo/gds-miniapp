<script setup>
import { onLaunch, onShow, onHide } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/user'

onLaunch(() => {
  console.log('[gds] App Launch')
  // 静默登录（mock 阶段直接给一个本地用户；真实阶段走 uni.login + 后端 code2session）
  const userStore = useUserStore()
  userStore.silentLogin()
})

onShow(() => {
  console.log('[gds] App Show')
})

onHide(() => {
  console.log('[gds] App Hide')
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
