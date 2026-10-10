<template>
  <view class="gds-page">
    <view class="head">
      <view class="h-row">
        <text class="h-lbl">可提现余额</text>
        <text class="h-val">¥{{ $fmt.formatPrice(wallet.pending) }}</text>
      </view>
      <view class="h-row sub">
        <text class="h-lbl">累计收入</text>
        <text class="h-v2">¥{{ $fmt.formatPrice(wallet.total) }}</text>
      </view>
      <view class="h-row sub">
        <text class="h-lbl">累计提现</text>
        <text class="h-v2">¥{{ $fmt.formatPrice(wallet.withdrawn) }}</text>
      </view>
      <view class="h-tip" v-if="wallet.pending < 5000">满 ¥50 可申请提现 · 当前差 ¥{{ $fmt.formatPrice(5000 - wallet.pending) }}</view>
    </view>

    <view class="filter">
      <view class="tab" :class="{ on: filterType === 'all' }" @tap="filterType = 'all'">全部</view>
      <view class="tab" :class="{ on: filterType === 'reward' }" @tap="filterType = 'reward'">奖励</view>
      <view class="tab" :class="{ on: filterType === 'withdraw' }" @tap="filterType = 'withdraw'">提现</view>
      <view class="tab" :class="{ on: filterType === 'refund' }" @tap="filterType = 'refund'">退款</view>
    </view>

    <view v-if="loading" class="loading">加载中…</view>
    <view v-else-if="!filteredList.length" class="empty">
      <text class="e-ico">📭</text>
      <text class="e-txt">暂无相关流水</text>
    </view>
    <view v-else class="list">
      <view v-for="it in filteredList" :key="it.id" class="row">
        <view class="l">
          <text class="l-type" :class="'t-' + it.type">{{ typeLabel(it.type) }}</text>
          <text class="l-memo">{{ it.memo }}</text>
          <text class="l-time">{{ $fmt.formatDateTime(it.createdAt) }}</text>
        </view>
        <view class="r">
          <text class="r-amt" :class="it.amount >= 0 ? 'plus' : 'minus'">
            {{ it.amount >= 0 ? '+' : '' }}¥{{ $fmt.formatPrice(Math.abs(it.amount)) }}
          </text>
          <text class="r-bal">余额 ¥{{ $fmt.formatPrice(it.after) }}</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import request from '@/utils/request'
import { useUserStore } from '@/store/user'

const userStore = useUserStore()
const wallet = ref({ pending: 0, total: 0, withdrawn: 0 })
const list = ref([])
const loading = ref(true)
const filterType = ref('all')

const filteredList = computed(() => {
  if (filterType.value === 'all') return list.value
  return list.value.filter((it) => it.type === filterType.value)
})

const TYPE_LABELS = { reward: '分享奖励', withdraw: '提现', refund: '退款' }
function typeLabel(t) { return TYPE_LABELS[t] || t }

onShow(() => {
  if (!userStore.userInfo) userStore.silentLogin()
  load()
})
onMounted(load)

async function load() {
  loading.value = true
  try {
    const w = userStore.userInfo && userStore.userInfo.wallet
    wallet.value = w || { pending: 0, total: 0, withdrawn: 0 }
    const items = await request({ url: '/wallet/ledger' })
    list.value = items || []
  } catch (e) {
    list.value = []
  } finally {
    loading.value = false
  }
}
</script>

<style lang="scss" scoped>
.gds-page { min-height: 100vh; background: $gds-bg; padding-bottom: 40rpx; }
.head {
  background: linear-gradient(135deg, #c8a15a, #8a6a30);
  color: #fff;
  padding: 40rpx 32rpx 50rpx;
  .h-row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    padding: 6rpx 0;
    .h-lbl { font-size: 24rpx; opacity: 0.85; }
    .h-val { font-size: 56rpx; font-weight: 700; }
    .h-v2 { font-size: 28rpx; opacity: 0.85; }
    &.sub { margin-top: 6rpx; }
  }
  .h-tip { display: block; font-size: 22rpx; opacity: 0.75; margin-top: 16rpx; }
}
.filter {
  display: flex;
  background: #fff;
  padding: 18rpx 28rpx;
  border-bottom: 1rpx solid $gds-border;
  .tab {
    flex: 1;
    text-align: center;
    font-size: 26rpx;
    color: $gds-text-light;
    padding: 10rpx 0;
    border-radius: 999rpx;
    &.on { background: $gds-primary; color: #fff; font-weight: 600; }
  }
}
.list {
  background: #fff;
  margin-top: 20rpx;
  padding: 0 28rpx;
}
.row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 26rpx 0;
  border-bottom: 1rpx solid $gds-border;
  &:last-child { border-bottom: none; }
  .l {
    display: flex;
    flex-direction: column;
    gap: 6rpx;
    flex: 1;
  }
  .l-type {
    font-size: 22rpx;
    padding: 4rpx 14rpx;
    border-radius: 999rpx;
    align-self: flex-start;
    &.t-reward { background: rgba(46,107,79,0.12); color: $gds-primary; }
    &.t-withdraw { background: rgba(200,161,90,0.15); color: #8a6a30; }
    &.t-refund { background: rgba(192,57,43,0.12); color: #c0392b; }
  }
  .l-memo { font-size: 26rpx; color: $gds-text; }
  .l-time { font-size: 20rpx; color: $gds-text-light; }
  .r {
    text-align: right;
    display: flex;
    flex-direction: column;
    gap: 6rpx;
  }
  .r-amt {
    font-size: 30rpx;
    font-weight: 600;
    &.plus { color: $gds-primary; }
    &.minus { color: #c0392b; }
  }
  .r-bal { font-size: 20rpx; color: $gds-text-light; }
}
.loading, .empty { text-align: center; padding: 60rpx 0; font-size: 24rpx; color: $gds-text-light; }
.e-ico { display: block; font-size: 80rpx; margin-bottom: 20rpx; }
.e-txt { display: block; }
</style>
