<template>
  <view class="gds-page gm">
    <view class="hero">
      <view class="h-stats">
        <view class="hs">
          <text class="hs-num">{{ orders.length }}</text>
          <text class="hs-lab">跟单数</text>
        </view>
        <view class="hs">
          <text class="hs-num">¥{{ $fmt.formatPrice(paidAmount) }}</text>
          <text class="hs-lab">已付金额</text>
        </view>
        <view class="hs">
          <text class="hs-num">{{ myGroupCount }}</text>
          <text class="hs-lab">参团数</text>
        </view>
      </view>
    </view>

    <view class="tabs">
      <view v-for="t in tabs" :key="t.key" class="tab" :class="{ on: activeTab === t.key }" @tap="activeTab = t.key">
        {{ t.name }}
      </view>
    </view>

    <!-- 我的跟单 -->
    <view v-if="activeTab === 'orders'" class="list">
      <view v-for="o in orders" :key="o.id" class="o-card" @tap="goDetail(o)">
        <view class="oc-top">
          <text class="oc-status" :class="o.status">{{ orderStatusText(o) }}</text>
          <text class="oc-title">{{ o.groupTitle || '团购' }}</text>
          <text class="oc-arr">›</text>
        </view>
        <view class="oc-items">
          <text v-for="(it, i) in (o.items || []).slice(0, 2)" :key="i" class="oci">
            {{ it.name }} ×{{ it.qty }}
          </text>
          <text v-if="(o.items || []).length > 2" class="oci more">等 {{ o.items.length }} 件</text>
        </view>
        <view class="oc-foot">
          <text class="oc-time">{{ $fmt.fromNow(o.createdAt) }}</text>
          <text class="oc-amt">共 {{ o.qty }} 件 · ¥{{ $fmt.formatPrice(o.amount) }}</text>
        </view>
        <view v-if="o.status === 'unpaid'" class="oc-acts">
          <text class="oca tip">付款后才会计入成团进度</text>
          <text class="oca primary" @tap.stop="devPay(o)">演示：模拟付款</text>
        </view>
        <view v-else-if="o.status === 'paid'" class="oc-acts">
          <text class="oca tip">已付款，等待团长确认提货</text>
        </view>
      </view>

      <gds-empty
        v-if="!orders.length && !loading"
        icon="🧺"
        text="还没有跟过团"
        btn-text="去团购广场逛逛"
        @action="goPlaza"
      />
    </view>

    <!-- 我发起的 -->
    <view v-else class="list">
      <view v-for="g in led" :key="g.id" class="g-card" @tap="goDetail({ groupId: g.id })">
        <view class="gc-top">
          <text class="gc-status" :style="{ backgroundColor: statusColor(g) }">{{ statusText(g) }}</text>
          <text class="gc-title">{{ g.title }}</text>
          <text class="gc-arr">›</text>
        </view>
        <view class="gc-stats">
          <text class="gs">{{ g.stats && g.stats.members || 0 }} 人</text>
          <text class="gs">{{ g.stats && g.stats.qty || 0 }} 件</text>
          <text class="gs">¥{{ $fmt.formatPrice(g.stats && g.stats.amount || 0) }}</text>
          <text class="gs time">截单 {{ shortDate(g.endAt) }}</text>
        </view>
      </view>

      <gds-empty
        v-if="!led.length && !loading"
        icon="🧑‍🌾"
        text="还没有发起过团"
        btn-text="去团长中心"
        @action="goLeader"
      />
    </view>

    <view class="bottom-gap" />
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad, onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import { myGroups as apiMyGroups, devPayGroupOrder } from '@/api/group'
import { GROUP_ORDER_STATUS, GROUP_STATUS, GROUP_STATUS_COLOR } from '@/constants/group'
import { unwrap } from '@/utils/api-result'

const tabs = [
  { key: 'orders', name: '我参与的' },
  { key: 'led', name: '我发起的' },
]

const orders = ref([])
const led = ref([])
const joined = ref([])
const loading = ref(false)
const activeTab = ref('orders')

const paidAmount = computed(() =>
  orders.value.filter((o) => o.status === 'paid' || o.status === 'picked').reduce((n, o) => n + Number(o.amount || 0), 0)
)
const myGroupCount = computed(() => joined.value.length)

function orderStatusText(o) {
  return GROUP_ORDER_STATUS[o.status] || o.status || '待付款'
}
function statusText(g) {
  return GROUP_STATUS[g.status] || g.status
}
function statusColor(g) {
  return GROUP_STATUS_COLOR[g.status] || GROUP_STATUS_COLOR.recruiting
}
function shortDate(ts) {
  if (!ts) return '待定'
  const d = new Date(Number(ts))
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

async function load() {
  loading.value = true
  try {
    const r = unwrap(await apiMyGroups(), '加载失败')
    orders.value = r.myOrders || []
    led.value = r.led || []
    joined.value = r.joined || []
  } catch (e) {
    orders.value = []
    led.value = []
  } finally {
    loading.value = false
  }
}

function goDetail(o) {
  uni.navigateTo({ url: `/pages/group/group-detail?id=${o.groupId}` })
}

async function devPay(o) {
  try {
    unwrap(await devPayGroupOrder(o.id), '演示付款失败')
    uni.showToast({ title: '已模拟付款', icon: 'success' })
    await load()
  } catch (e) {
    uni.showToast({ title: (e && e.message) || '演示付款失败', icon: 'none' })
  }
}

function goPlaza() {
  uni.navigateTo({ url: '/pages/group/group-plaza' })
}

function goLeader() {
  uni.navigateTo({ url: '/pages/group/group-leader' })
}

onLoad(load)
onShow(load)
onPullDownRefresh(async () => {
  await load()
  uni.stopPullDownRefresh()
})
</script>

<style lang="scss" scoped>
.gm {
  background-color: $gds-bg;
  min-height: 100vh;
}

.hero {
  padding: 32rpx 24rpx 28rpx;
  background: linear-gradient(135deg, #1f4a36 0%, #2e6b4f 55%, #3d7d5c 100%);
}
.h-stats {
  display: flex;
}
.hs {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.hs-num {
  font-size: 36rpx;
  font-weight: 700;
  color: #fff;
}
.hs-lab {
  margin-top: 6rpx;
  font-size: 21rpx;
  color: rgba(255, 255, 255, 0.72);
}

.tabs {
  display: flex;
  padding: 20rpx 24rpx 0;
}
.tab {
  flex: 1;
  padding: 16rpx 0;
  text-align: center;
  font-size: 26rpx;
  color: $gds-text-sub;
  background-color: #fff;
  border-radius: 14rpx;

  & + .tab {
    margin-left: 16rpx;
  }

  &.on {
    color: #fff;
    background-color: $gds-primary;
  }
}

.list {
  padding: 20rpx 24rpx 0;
}
.o-card,
.g-card {
  padding: 24rpx 24rpx;
  margin-bottom: 20rpx;
  background-color: #fff;
  border-radius: $gds-radius;
  box-shadow: $gds-shadow;
}
.oc-top,
.gc-top {
  display: flex;
  align-items: center;
}
.oc-status,
.gc-status {
  flex-shrink: 0;
  padding: 4rpx 14rpx;
  font-size: 21rpx;
  color: $gds-earth;
  background-color: $gds-accent-light;
  border-radius: 6rpx;
  margin-right: 14rpx;

  &.paid {
    color: $gds-primary;
    background-color: $gds-primary-light;
  }
  &.picked {
    color: $gds-text-sub;
    background-color: #f0f0f0;
  }
  &.refunded {
    color: $gds-danger;
    background-color: #fdecec;
  }
}
.gc-status {
  color: #fff;
  background-color: $gds-primary;
}
.oc-title,
.gc-title {
  flex: 1;
  font-size: 27rpx;
  color: $gds-text;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.oc-arr,
.gc-arr {
  margin-left: 10rpx;
  font-size: 30rpx;
  color: $gds-text-light;
}
.oc-items {
  margin-top: 16rpx;
}
.oci {
  display: block;
  font-size: 23rpx;
  color: $gds-text-sub;
  line-height: 1.7;

  &.more {
    color: $gds-text-light;
  }
}
.oc-foot,
.gc-stats {
  display: flex;
  align-items: center;
  margin-top: 18rpx;
  padding-top: 16rpx;
  border-top: 2rpx solid $gds-border;
}
.oc-foot {
  justify-content: space-between;
}
.oc-time {
  font-size: 21rpx;
  color: $gds-text-light;
}
.oc-amt {
  font-size: 25rpx;
  font-weight: 600;
  color: $gds-danger;
}
.gs {
  margin-right: 20rpx;
  font-size: 22rpx;
  color: $gds-text-sub;

  &.time {
    margin-left: auto;
    margin-right: 0;
    color: $gds-danger;
  }
}
.oc-acts {
  display: flex;
  align-items: center;
  margin-top: 18rpx;
}
.oca {
  padding: 10rpx 24rpx;
  font-size: 23rpx;
  border-radius: 100rpx;

  &.tip {
    flex: 1;
    padding-left: 0;
    color: $gds-text-light;
  }
  &.primary {
    color: $gds-earth;
    background-color: $gds-accent-light;
  }
}

.bottom-gap {
  height: 40rpx;
}
</style>
