<template>
  <view class="gds-page book-list">
    <gds-navbar fixed :solid="true" title="我的预定" />

    <view class="content" :style="{ marginTop: appStore.navTotalHeight + 'px' }">
      <!-- 状态筛选 -->
      <scroll-view class="tabs" scroll-x :show-scrollbar="false">
        <view
          v-for="t in tabs"
          :key="t.key"
          class="tab"
          :class="{ active: tab === t.key }"
          @tap="tab = t.key"
        >{{ t.name }}</view>
      </scroll-view>

      <!-- 列表 -->
      <view v-if="!loading && list.length" class="list">
        <view
          v-for="b in list"
          :key="b.id"
          class="card"
          @tap="goYard(b)"
        >
          <image class="cover" :src="b.cover" mode="aspectFill" />
          <view class="info">
            <view class="row1">
              <text class="name">{{ b.yardName }}</text>
              <text class="badge" :style="{ backgroundColor: statusMap[b.status].color }">
                {{ statusMap[b.status].name }}
              </text>
            </view>
            <text class="sub">{{ periodName(b.period) }} · {{ durationText(b) }} · {{ b.startDate || '日期待定' }}</text>
            <text class="guest">{{ b.guestName || '—' }} · {{ b.guestPhone || '—' }}</text>
            <view class="row2">
              <text class="amount">¥{{ $fmt.formatPrice(totalAmount(b)) }}</text>
              <text class="date">{{ $fmt.formatDate(b.createdAt) }}</text>
            </view>
          </view>
        </view>
      </view>

      <!-- 加载态 -->
      <view v-else-if="loading" class="state">
        <text class="s-txt">加载中…</text>
      </view>

      <!-- 空态 -->
      <view v-else class="state">
        <text class="s-ico">🏡</text>
        <text class="s-txt">还没有预定记录</text>
        <view class="s-btn" @tap="goYards">去逛逛小院</view>
      </view>

      <!-- 回首页 -->
      <view class="home-fab" @tap="goHome">🏠</view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useAppStore } from '@/store/app'
import { getMyBookings } from '@/api/yard'
import { BOOKING_STATUS, YARD_PERIODS } from '@/constants'

const appStore = useAppStore()

const bookings = ref([])
const loading = ref(true)
const tab = ref('all')

const statusMap = BOOKING_STATUS
const tabs = [
  { key: 'all', name: '全部' },
  ...Object.keys(BOOKING_STATUS).map((k) => ({ key: k, name: BOOKING_STATUS[k].name })),
]

const periodMap = YARD_PERIODS.reduce((m, p) => ((m[p.key] = p), m), {})

const list = computed(() =>
  tab.value === 'all'
    ? bookings.value
    : bookings.value.filter((b) => b.status === tab.value)
)

function periodName(key) {
  return (periodMap[key] || {}).name || ''
}

function durationText(b) {
  if (b.period === 'week') return '1周'
  return `${b.months || 1}${b.period === 'year' ? '年' : '个月'}`
}

function totalAmount(b) {
  if (b.period === 'week') return b.amount || 0
  return (b.amount || 0) * (b.months || 1)
}

async function load() {
  loading.value = true
  try {
    const res = await getMyBookings()
    bookings.value = Array.isArray(res) ? res : res.list || []
  } catch (e) {
    uni.showToast({ title: '加载失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

function goYard(b) {
  uni.navigateTo({ url: `/pages/yard/immersive/yard-immersive?id=${b.yardId}` })
}

function goYards() {
  uni.navigateTo({ url: '/pages/yard/index/yard-index' })
}

const goHome = () => uni.switchTab({ url: '/pages/index/index' })

onShow(() => {
  appStore.initSystemInfo && appStore.initSystemInfo()
  load()
})
</script>

<style lang="scss" scoped>
.book-list {
  min-height: 100vh;
  background-color: $gds-bg;
}

.content {
  padding: 0 28rpx 40rpx;
}

.tabs {
  white-space: nowrap;
  padding: 20rpx 0 8rpx;

  .tab {
    display: inline-block;
    padding: 12rpx 30rpx;
    margin-right: 16rpx;
    font-size: 26rpx;
    color: $gds-text-light;
    background-color: $gds-card;
    border-radius: 999rpx;

    &.active {
      color: #fff;
      background: linear-gradient(90deg, $gds-primary, $gds-primary-deep);
      font-weight: 600;
    }
  }
}

.list {
  margin-top: 12rpx;
}

.card {
  display: flex;
  background-color: $gds-card;
  border-radius: $gds-radius;
  padding: 20rpx;
  margin-bottom: 20rpx;
  box-shadow: $gds-shadow;

  .cover {
    width: 180rpx;
    height: 180rpx;
    border-radius: 16rpx;
    background-color: #efece5;
    flex-shrink: 0;
  }

  .info {
    flex: 1;
    margin-left: 20rpx;
    overflow: hidden;
    display: flex;
    flex-direction: column;

    .row1 {
      display: flex;
      align-items: center;
      justify-content: space-between;

      .name {
        font-size: 30rpx;
        font-weight: 600;
        color: $gds-text;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .badge {
        flex-shrink: 0;
        margin-left: 12rpx;
        color: #fff;
        font-size: 20rpx;
        padding: 4rpx 14rpx;
        border-radius: 999rpx;
      }
    }

    .sub {
      display: block;
      font-size: 22rpx;
      color: $gds-text-light;
      margin-top: 12rpx;
    }

    .guest {
      display: block;
      font-size: 22rpx;
      color: $gds-text-light;
      margin-top: 6rpx;
    }

    .row2 {
      margin-top: auto;
      display: flex;
      align-items: baseline;
      justify-content: space-between;

      .amount {
        font-size: 32rpx;
        font-weight: 700;
        color: $gds-danger;
      }

      .date {
        font-size: 20rpx;
        color: $gds-text-light;
      }
    }
  }
}

.state {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 140rpx 0;

  .s-ico {
    font-size: 80rpx;
  }

  .s-txt {
    font-size: 28rpx;
    color: $gds-text-light;
    margin-top: 24rpx;
  }

  .s-btn {
    margin-top: 40rpx;
    padding: 18rpx 60rpx;
    border-radius: 999rpx;
    background: linear-gradient(90deg, $gds-primary, $gds-primary-deep);
    color: #fff;
    font-size: 28rpx;
  }
}

.home-fab {
  position: fixed;
  right: 30rpx;
  bottom: 140rpx;
  z-index: 60;
  width: 84rpx;
  height: 84rpx;
  border-radius: 50%;
  background-color: rgba(255, 255, 255, 0.92);
  box-shadow: 0 6rpx 20rpx rgba(0, 0, 0, 0.16);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 40rpx;
  border: 1rpx solid #f0eee8;

  &:active {
    transform: scale(0.94);
  }
}
</style>
