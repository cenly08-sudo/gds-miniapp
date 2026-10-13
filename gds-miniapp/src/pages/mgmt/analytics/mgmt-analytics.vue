<template>
  <view class="gds-page an">
    <view class="stats">
      <view class="s">
        <text class="num">{{ store.total }}</text>
        <text class="lab">累计事件</text>
      </view>
      <view class="s">
        <text class="num">{{ store.sortedCounts.length }}</text>
        <text class="lab">事件类型</text>
      </view>
    </view>

    <view class="card">
      <text class="ct">事件分布</text>
      <view v-if="store.sortedCounts.length" class="bars">
        <view v-for="it in store.sortedCounts" :key="it.event" class="bar">
          <text class="bn">{{ it.event }}</text>
          <view class="btrack">
            <view class="bfill" :style="{ width: pct(it.count) + '%' }" />
          </view>
          <text class="bc">{{ it.count }}</text>
        </view>
      </view>
      <text v-else class="empty">暂无埋点数据，去首页逛逛、点赞或搜索即可产生</text>
    </view>

    <view class="card">
      <text class="ct">最近事件</text>
      <view v-for="e in store.recent" :key="e.ts + e.event" class="ev">
        <text class="e-name">{{ e.event }}</text>
        <text class="e-payload">{{ payloadText(e.payload) }}</text>
        <text class="e-time">{{ $fmt.fromNow(e.ts) }}</text>
      </view>
      <text v-if="!store.recent.length" class="empty">暂无记录</text>
    </view>

    <view class="clear-btn" @tap="onClear">清空本地埋点数据</view>
    <view class="foot-note">演示方案：埋点存于本地 localStorage，真实环境可对接云函数 /track 做服务端聚合</view>
  </view>
</template>

<script setup>
import { computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useTrackStore } from '@/store/track'

const store = useTrackStore()

const maxCount = computed(() => {
  const c = store.sortedCounts
  return c.length ? c[0].count : 1
})
function pct(n) {
  return Math.max(6, Math.round((n / maxCount.value) * 100))
}
function payloadText(p) {
  if (!p || !Object.keys(p).length) return ''
  try {
    return JSON.stringify(p)
  } catch (e) {
    return ''
  }
}
function onClear() {
  uni.showModal({
    title: '确认清空',
    content: '将删除本机全部埋点记录，不可恢复',
    success: (r) => {
      if (r.confirm) {
        store.clear()
        uni.showToast({ title: '已清空', icon: 'none' })
      }
    },
  })
}

onShow(() => {
  store.hydrate()
})
</script>

<style lang="scss" scoped>
.an {
  min-height: 100vh;
  background-color: $gds-bg;
  padding: 28rpx;
}

.stats {
  display: flex;
  gap: 18rpx;
  margin-bottom: 24rpx;

  .s {
    flex: 1;
    background: $gds-card;
    border-radius: $gds-radius;
    padding: 28rpx 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    box-shadow: $gds-shadow;

    .num { font-size: 44rpx; font-weight: 700; color: $gds-primary; }
    .lab { font-size: 22rpx; color: $gds-text-light; margin-top: 6rpx; }
  }
}

.card {
  background: $gds-card;
  border-radius: $gds-radius;
  padding: 28rpx;
  margin-bottom: 24rpx;
  box-shadow: $gds-shadow;

  .ct {
    display: block;
    font-size: 28rpx;
    font-weight: 600;
    color: $gds-text;
    margin-bottom: 18rpx;
  }

  .empty {
    display: block;
    font-size: 22rpx;
    color: $gds-text-light;
    padding: 10rpx 0;
  }
}

.bars {
  .bar {
    display: flex;
    align-items: center;
    margin-bottom: 16rpx;

    .bn {
      width: 200rpx;
      font-size: 22rpx;
      color: $gds-text-sub;
      flex-shrink: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .btrack {
      flex: 1;
      height: 20rpx;
      background: #f0ede6;
      border-radius: 10rpx;
      overflow: hidden;
      margin: 0 16rpx;

      .bfill {
        height: 100%;
        background: linear-gradient(90deg, $gds-primary, #4d9a73);
        border-radius: 10rpx;
      }
    }
    .bc {
      font-size: 22rpx;
      color: $gds-text;
      width: 60rpx;
      text-align: right;
      flex-shrink: 0;
    }
  }
}

.ev {
  display: flex;
  align-items: center;
  padding: 16rpx 0;
  border-bottom: 1rpx solid $gds-border;

  &:last-child { border-bottom: none; }

  .e-name {
    width: 200rpx;
    font-size: 24rpx;
    color: $gds-primary;
    font-weight: 600;
    flex-shrink: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .e-payload {
    flex: 1;
    font-size: 20rpx;
    color: $gds-text-light;
    margin: 0 12rpx;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .e-time {
    font-size: 20rpx;
    color: $gds-text-light;
    flex-shrink: 0;
    width: 110rpx;
    text-align: right;
  }
}

.clear-btn {
  height: 84rpx;
  line-height: 84rpx;
  text-align: center;
  border-radius: 999rpx;
  background: #fff;
  color: $gds-danger;
  border: 2rpx solid $gds-danger;
  font-size: 28rpx;
  font-weight: 600;
  margin-top: 8rpx;
}

.foot-note {
  text-align: center;
  font-size: 20rpx;
  color: $gds-text-light;
  margin-top: 20rpx;
  line-height: 1.6;
}
</style>
