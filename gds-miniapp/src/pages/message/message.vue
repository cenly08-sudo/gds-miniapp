<template>
  <view class="gds-page msg">
    <view class="bar">
      <text class="title">消息中心</text>
      <text v-if="store.unread" class="mark-all" @tap="onMarkAll">全部已读</text>
    </view>

    <view class="tabs">
      <view
        v-for="t in CATS"
        :key="t.key"
        class="tab"
        :class="{ active: cat === t.key }"
        @tap="cat = t.key"
      >
        {{ t.name }}
        <text v-if="t.key !== 'all' && catCount(t.key)" class="t-badge">{{ catCount(t.key) }}</text>
      </view>
    </view>

    <view class="list">
      <view
        v-for="n in currentList"
        :key="n.id"
        class="row"
        :class="{ unread: !n.isRead }"
        @tap="onTap(n)"
      >
        <view class="ico" :class="'ico-' + n.type">{{ ICONS[n.type] || '🔔' }}</view>
        <view class="info">
          <view class="line1">
            <text class="t">{{ n.title }}</text>
            <text v-if="!n.isRead" class="dot" />
            <text class="time">{{ $fmt.fromNow(n.createdAt) }}</text>
          </view>
          <text class="c gds-ellipsis">{{ n.content }}</text>
        </view>
      </view>
    </view>

    <gds-empty
      v-if="!store.loading && !currentList.length"
      icon="🔔"
      text="暂时没有消息"
    />

    <view v-if="currentList.length" class="foot-note">演示数据 · 真实环境由服务端按用户推送</view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import { useMessageStore } from '@/store/message'

const store = useMessageStore()

const CATS = [
  { key: 'all', name: '全部' },
  { key: 'interact', name: '互动' },
  { key: 'order', name: '订单' },
  { key: 'system', name: '系统' },
]
const ICONS = {
  like: '♥',
  comment: '💬',
  follow: '👤',
  order: '📦',
  rebate: '💰',
  system: '📢',
}
const cat = ref('all')

const currentList = computed(() => store.filtered(cat.value))

function catCount(key) {
  if (key === 'interact') return store.list.filter((n) => !n.isRead && ['like', 'comment', 'follow', 'rebate'].includes(n.type)).length
  return store.list.filter((n) => !n.isRead && n.type === key).length
}

function onTap(n) {
  store.markRead(n.id)
  if (n.relatedType === 'post') {
    uni.navigateTo({ url: `/pages/post-detail/post-detail?id=${n.relatedId}` })
  } else if (n.relatedType === 'order') {
    uni.navigateTo({ url: '/pages/order/list/order-list' })
  } else if (n.relatedType === 'yard') {
    uni.navigateTo({ url: '/pages/yard/index/yard-index' })
  }
}

function onMarkAll() {
  store.markAll()
  uni.showToast({ title: '已全部标记为已读', icon: 'none' })
}

onShow(() => {
  store.load(true)
})

onPullDownRefresh(async () => {
  await store.load(true)
  uni.stopPullDownRefresh()
})
</script>

<style lang="scss" scoped>
.msg {
  min-height: 100vh;
  background-color: $gds-bg;
  padding: 0 0 40rpx;
}

.bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 24rpx 28rpx 12rpx;

  .title {
    font-size: 38rpx;
    font-weight: 700;
    color: $gds-text;
  }
  .mark-all {
    font-size: 24rpx;
    color: $gds-primary;
  }
}

.tabs {
  display: flex;
  padding: 8rpx 28rpx 16rpx;

  .tab {
    font-size: 26rpx;
    color: $gds-text-light;
    margin-right: 40rpx;
    padding-bottom: 8rpx;
    position: relative;

    &.active {
      color: $gds-primary;
      font-weight: 600;
    }

    .t-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 28rpx;
      height: 28rpx;
      padding: 0 6rpx;
      margin-left: 6rpx;
      border-radius: 14rpx;
      background-color: $gds-danger;
      color: #fff;
      font-size: 18rpx;
    }
  }
}

.list {
  padding: 0 28rpx;
}

.row {
  display: flex;
  align-items: flex-start;
  background-color: $gds-card;
  border-radius: $gds-radius;
  padding: 24rpx 22rpx;
  margin-bottom: 16rpx;
  box-shadow: $gds-shadow;

  &.unread {
    .ico {
      background: rgba(46, 107, 79, 0.14);
    }
  }

  .ico {
    width: 76rpx;
    height: 76rpx;
    border-radius: 50%;
    background: #f0ede6;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 36rpx;
    flex-shrink: 0;
  }

  .info {
    flex: 1;
    margin-left: 20rpx;
    min-width: 0;

    .line1 {
      display: flex;
      align-items: center;

      .t {
        font-size: 28rpx;
        font-weight: 600;
        color: $gds-text;
        flex: 1;
      }
      .dot {
        width: 14rpx;
        height: 14rpx;
        border-radius: 50%;
        background-color: $gds-danger;
        margin: 0 10rpx;
      }
      .time {
        font-size: 20rpx;
        color: $gds-text-light;
        flex-shrink: 0;
        margin-left: 8rpx;
      }
    }

    .c {
      display: block;
      font-size: 24rpx;
      color: $gds-text-sub;
      margin-top: 8rpx;
    }
  }
}

.foot-note {
  text-align: center;
  font-size: 20rpx;
  color: $gds-text-light;
  margin-top: 24rpx;
}
</style>
