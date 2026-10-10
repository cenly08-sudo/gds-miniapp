<template>
  <view class="gds-page">
    <view class="head">
      <text class="h-title">店铺申请审核</text>
      <text class="h-sub">店主开店需先提交营业资质，admin 审核通过后才能上架商品</text>
    </view>

    <view class="filter">
      <view class="tab" :class="{ on: filter === 'pending' }" @tap="filter = 'pending'">待审 ({{ counts.pending }})</view>
      <view class="tab" :class="{ on: filter === 'approved' }" @tap="filter = 'approved'">已通过</view>
      <view class="tab" :class="{ on: filter === 'rejected' }" @tap="filter = 'rejected'">已拒绝</view>
    </view>

    <view v-if="loading" class="loading">加载中…</view>
    <view v-else-if="!filteredList.length" class="empty">
      <text class="e-ico">📭</text>
      <text class="e-txt">暂无相关申请</text>
    </view>
    <view v-else class="list">
      <view v-for="a in filteredList" :key="a.id" class="row">
        <view class="l">
          <view class="l-top">
            <text class="l-name">{{ a.name }}</text>
            <text class="l-cat">{{ a.category }}</text>
          </view>
          <text class="l-meta">申请人：{{ a.userId }} · {{ a.contact }}</text>
          <text class="l-intro">{{ a.intro || '—' }}</text>
          <text class="l-time">提交：{{ $fmt.formatDateTime(a.createdAt) }}</text>
          <text v-if="a.status === 'rejected' && a.rejectReason" class="l-rej">拒绝原因：{{ a.rejectReason }}</text>
        </view>
        <view class="r">
          <image v-if="a.licenseUrl" class="lic" :src="a.licenseUrl" mode="aspectFill" @tap="preview(a.licenseUrl)" />
          <view v-if="a.status === 'pending'" class="acts">
            <view class="btn ok" @tap="approve(a)">通过</view>
            <view class="btn no" @tap="reject(a)">拒绝</view>
          </view>
          <view v-else class="tag" :class="'t-' + a.status">
            {{ a.status === 'approved' ? '已通过' : '已拒绝' }}
          </view>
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
const filter = ref('pending')

const filteredList = computed(() => list.value.filter((a) => a.status === filter.value))
const counts = computed(() => {
  const c = { pending: 0, approved: 0, rejected: 0 }
  list.value.forEach((a) => { c[a.status] = (c[a.status] || 0) + 1 })
  return c
})

onShow(() => load())
onMounted(load)

async function load() {
  loading.value = true
  try {
    list.value = await request({ url: '/admin/shop-apps' }) || []
  } catch (e) {
    list.value = []
  } finally {
    loading.value = false
  }
}

function preview(url) {
  // #ifdef MP-WEIXIN
  uni.previewImage({ urls: [url] })
  // #endif
}

async function approve(a) {
  try {
    await request({ url: `/admin/shop-apps/${a.id}/approve`, method: 'POST' })
    uni.showToast({ title: '已通过', icon: 'success' })
    a.status = 'approved'
  } catch (e) {
    uni.showToast({ title: e.message || '失败', icon: 'none' })
  }
}

async function reject(a) {
  const { confirm } = await uni.showModal({
    title: '拒绝原因',
    editable: true,
    placeholderText: '请说明拒绝原因',
  })
  if (!confirm) return
  try {
    await request({ url: `/admin/shop-apps/${a.id}/reject`, method: 'POST', data: { reason: '资质不符' } })
    uni.showToast({ title: '已拒绝', icon: 'success' })
    a.status = 'rejected'
  } catch (e) {
    uni.showToast({ title: e.message || '失败', icon: 'none' })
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
    flex: 1;
    text-align: center;
    font-size: 26rpx;
    color: $gds-text-light;
    padding: 10rpx 0;
    border-radius: 999rpx;
    &.on { background: $gds-primary; color: #fff; font-weight: 600; }
  }
}
.list { padding: 0 28rpx; margin-top: 20rpx; }
.row {
  background: #fff;
  border-radius: 20rpx;
  padding: 24rpx;
  margin-bottom: 20rpx;
  display: flex;
  gap: 24rpx;
  .l { flex: 1; }
  .l-top { display: flex; align-items: center; gap: 16rpx; margin-bottom: 8rpx; }
  .l-name { font-size: 30rpx; font-weight: 600; color: $gds-text; }
  .l-cat {
    font-size: 20rpx;
    padding: 4rpx 12rpx;
    border-radius: 999rpx;
    background: rgba(200,161,90,0.15);
    color: #8a6a30;
  }
  .l-meta { display: block; font-size: 22rpx; color: $gds-text-light; margin-top: 4rpx; }
  .l-intro { display: block; font-size: 24rpx; color: $gds-text-light; margin-top: 8rpx; }
  .l-time { display: block; font-size: 20rpx; color: $gds-text-light; margin-top: 8rpx; }
  .l-rej { display: block; font-size: 22rpx; color: #c0392b; margin-top: 6rpx; }
  .r {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16rpx;
    .lic {
      width: 140rpx;
      height: 140rpx;
      border-radius: 12rpx;
      background: $gds-bg;
    }
    .acts { display: flex; flex-direction: column; gap: 10rpx; width: 140rpx; }
    .btn {
      text-align: center;
      font-size: 24rpx;
      padding: 10rpx 0;
      border-radius: 999rpx;
      &.ok { background: $gds-primary; color: #fff; }
      &.no { background: #fff; color: #c0392b; border: 2rpx solid #c0392b; }
    }
    .tag {
      font-size: 22rpx;
      padding: 6rpx 16rpx;
      border-radius: 999rpx;
      &.t-approved { background: rgba(46,107,79,0.12); color: $gds-primary; }
      &.t-rejected { background: rgba(192,57,43,0.12); color: #c0392b; }
    }
  }
}
.loading, .empty { text-align: center; padding: 80rpx 0; font-size: 24rpx; color: $gds-text-light; }
.e-ico { display: block; font-size: 80rpx; margin-bottom: 20rpx; }
.e-txt { display: block; }
</style>
