<template>
  <view class="gds-page">
    <view v-if="loading" class="loading">加载中…</view>
    <view v-else class="wrap">
      <view class="stats">
        <view class="s" v-for="s in statCards" :key="s.key">
          <text class="num">{{ s.val }}</text>
          <text class="lab">{{ s.name }}</text>
        </view>
      </view>

      <view class="card">
        <text class="ct">待处理</text>
        <view class="line pending" @tap="goShip">
          <text>待发货订单</text>
          <view class="pending-right">
            <text v-if="d.pendingOrders" class="badge">{{ d.pendingOrders }}</text>
            <text class="hot">{{ d.pendingOrders }}</text>
            <text class="go">去发货 ›</text>
          </view>
        </view>
        <view class="line">
          <text>待审核帖子</text>
          <text class="hot">{{ d.pendingPosts }}</text>
        </view>
        <view class="line">
          <text>待确认预定</text>
          <text class="hot">{{ d.pendingBookings }}</text>
        </view>
      </view>

      <view class="card">
        <text class="ct">经营概览</text>
        <view class="line">
          <text>累计 GMV（未关闭订单）</text>
          <text class="num2">¥{{ d.gmv }}</text>
        </view>
        <view class="line">
          <text>在架院子 / 商品</text>
          <text>{{ d.yards }} / {{ d.goods }}</text>
        </view>
        <view class="line">
          <text>订单 / 预定总数</text>
          <text>{{ d.orders }} / {{ d.bookings }}</text>
        </view>
      </view>

      <view class="card">
        <text class="ct">数据洞察</text>
        <view class="line" @tap="goAnalytics">
          <text>用户行为分析</text>
          <text class="go">事件 / 漏斗 ›</text>
        </view>
      </view>

      <view v-if="isAdmin" class="card">
        <text class="ct">平台运营（admin 独享）</text>
        <view class="line" @tap="goShops">
          <text>店铺申请待审</text>
          <view class="pending-right">
            <text v-if="d.pendingShopApps" class="badge">{{ d.pendingShopApps }}</text>
            <text class="hot">{{ d.pendingShopApps }}</text>
            <text class="go">去审核 ›</text>
          </view>
        </view>
        <view class="line" @tap="goExport">
          <text>订单数据导出</text>
          <text class="go">生成 xlsx ›</text>
        </view>
        <view class="line" @tap="goLogs">
          <text>查看操作日志</text>
          <text class="go">全部记录 ›</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import request from '@/utils/request'
import { useUserStore } from '@/store/user'
import { exportOrders } from '@/pages/mgmt/api'

const userStore = useUserStore()
const isAdmin = computed(() => userStore.isAdmin)
const loading = ref(false)
const d = ref({
  posts: 0,
  yards: 0,
  goods: 0,
  orders: 0,
  bookings: 0,
  gmv: 0,
  pendingBookings: 0,
  pendingPosts: 0,
  pendingOrders: 0,
  pendingShopApps: 0,
})

const statCards = computed(() => [
  { key: 'posts', name: '帖子', val: d.value.posts },
  { key: 'yards', name: '院子', val: d.value.yards },
  { key: 'goods', name: '商品', val: d.value.goods },
  { key: 'orders', name: '订单', val: d.value.orders },
  { key: 'bookings', name: '预定', val: d.value.bookings },
])

async function load() {
  loading.value = true
  try {
    d.value = await request({ url: '/mgmt/dashboard' })
  } catch (e) {
    uni.showToast({ title: '加载失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

onShow(() => load())

function goShip() {
  uni.navigateTo({ url: '/pages/mgmt/orders/mgmt-orders' })
}
function goShops() {
  uni.navigateTo({ url: '/pages/mgmt/shops/mgmt-shops' })
}
function goLogs() {
  uni.navigateTo({ url: '/pages/mgmt/logs/mgmt-logs' })
}
function goAnalytics() {
  uni.navigateTo({ url: '/pages/mgmt/analytics/mgmt-analytics' })
}
async function goExport() {
  try {
    const r = await exportOrders({ range: 'all' })
    uni.showModal({
      title: '已生成导出任务',
      content: `文件名：${r.filename}\n共 ${r.count} 条订单\n\n${r.note || '后端就绪后将提供真实下载链接'}`,
      showCancel: false,
    })
  } catch (e) {
    uni.showToast({ title: '导出失败', icon: 'none' })
  }
}
</script>

<style lang="scss" scoped>
.loading {
  text-align: center;
  padding: 60rpx 0;
  font-size: 24rpx;
  color: $gds-text-light;
}
.wrap {
  padding: 28rpx;
}
.stats {
  display: flex;
  flex-wrap: wrap;
  gap: 18rpx;
  margin-bottom: 24rpx;

  .s {
    width: calc((100% - 36rpx) / 3);
    background: $gds-card;
    border-radius: $gds-radius;
    padding: 28rpx 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    box-shadow: $gds-shadow;

    .num {
      font-size: 40rpx;
      font-weight: 700;
      color: $gds-primary;
    }
    .lab {
      font-size: 22rpx;
      color: $gds-text-light;
      margin-top: 6rpx;
    }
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
  .line {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 16rpx 0;
    border-bottom: 1rpx solid $gds-border;
    font-size: 26rpx;
    color: $gds-text-light;

    &:last-child {
      border-bottom: none;
    }

    &.pending {
      cursor: pointer;
    }

    .pending-right {
      display: flex;
      align-items: center;
      gap: 12rpx;
    }

    .badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 32rpx;
      height: 32rpx;
      padding: 0 8rpx;
      border-radius: 16rpx;
      background-color: #d9534f;
      color: #fff;
      font-size: 20rpx;
      font-weight: 700;
    }

    .go {
      color: $gds-primary;
      font-size: 24rpx;
      margin-left: 4rpx;
    }

    .hot {
      color: #e6a23c;
      font-weight: 600;
    }
    .num2 {
      color: $gds-primary;
      font-weight: 600;
    }
  }
}
</style>
