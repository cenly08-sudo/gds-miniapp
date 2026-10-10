<template>
  <view class="gds-page">
    <view class="head">
      <text class="h-title">操作日志</text>
      <text class="h-sub">全平台管理操作记录（admin 独享）</text>
    </view>

    <view class="filter">
      <view class="tab" :class="{ on: range === 'all' }" @tap="range = 'all'">全部</view>
      <view class="tab" :class="{ on: range === 'day' }" @tap="range = 'day'">近 24h</view>
      <view class="tab" :class="{ on: range === 'week' }" @tap="range = 'week'">近 7 天</view>
    </view>

    <view v-if="loading" class="loading">加载中…</view>
    <view v-else-if="!filteredList.length" class="empty">
      <text class="e-ico">📜</text>
      <text class="e-txt">暂无相关日志</text>
    </view>
    <view v-else class="list">
      <view v-for="l in filteredList" :key="l.id" class="row">
        <view class="l-dot" />
        <view class="l-body">
          <view class="l-line">
            <text class="l-actor">{{ l.actorName }}</text>
            <text class="l-action">{{ l.action }}</text>
            <text v-if="l.target" class="l-target">{{ l.target }}</text>
          </view>
          <text class="l-time">{{ $fmt.formatDateTime(l.createdAt) }}</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import request from '@/utils/request'

const list = ref([])
const loading = ref(true)
const range = ref('all')

const filteredList = computed(() => {
  if (range.value === 'all') return list.value
  const now = Date.now()
  const ms = range.value === 'day' ? 24 * 3600000 : 7 * 24 * 3600000
  return list.value.filter((l) => now - l.createdAt <= ms)
})

onShow(() => load())
onMounted(load)

async function load() {
  loading.value = true
  try {
    list.value = (await request({ url: '/admin/logs' })) || []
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
  padding: 30rpx 28rpx 20rpx;
  .h-title { font-size: 36rpx; font-weight: 700; color: $gds-text; display: block; }
  .h-sub { font-size: 22rpx; color: $gds-text-light; margin-top: 6rpx; display: block; }
}
.filter {
  display: flex;
  background: #fff;
  padding: 18rpx 28rpx;
  border-bottom: 1rpx solid $gds-border;
  .tab {
    flex: 1; text-align: center; font-size: 26rpx; color: $gds-text-light;
    padding: 10rpx 0; border-radius: 999rpx;
    &.on { background: $gds-primary; color: #fff; font-weight: 600; }
  }
}
.list { padding: 24rpx 28rpx 0; }
.row {
  display: flex;
  background: #fff;
  border-radius: 16rpx;
  padding: 24rpx;
  margin-bottom: 16rpx;
  gap: 20rpx;
  position: relative;
  .l-dot {
    width: 16rpx; height: 16rpx; border-radius: 50%;
    background: $gds-primary;
    margin-top: 8rpx;
    flex-shrink: 0;
  }
  .l-body { flex: 1; }
  .l-line {
    display: flex; flex-wrap: wrap; align-items: center;
    gap: 10rpx;
    font-size: 26rpx; color: $gds-text;
    .l-actor { font-weight: 600; }
    .l-action { color: $gds-text-light; }
    .l-target { font-size: 22rpx; color: $gds-text-light; background: $gds-bg; padding: 2rpx 12rpx; border-radius: 8rpx; }
  }
  .l-time { display: block; font-size: 20rpx; color: $gds-text-light; margin-top: 8rpx; }
}
.loading, .empty { text-align: center; padding: 80rpx 0; font-size: 24rpx; color: $gds-text-light; }
.e-ico { display: block; font-size: 80rpx; margin-bottom: 20rpx; }
.e-txt { display: block; }
</style>
