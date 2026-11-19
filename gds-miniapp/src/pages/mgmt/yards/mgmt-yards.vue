<template>
  <view class="gds-page">
    <view class="head">
      <text class="h-title">{{ isAdmin ? '院子管理' : '我的院子' }}</text>
      <text class="h-sub">{{ isAdmin ? '全平台院子上下架与编辑' : '院子属于个人资源（无需店铺资质）' }}</text>
    </view>

    <view class="add-bar">
      <view class="add-btn" @tap="goNew">+ 上架新院子</view>
    </view>

    <view v-if="loading" class="loading">加载中…</view>
    <view v-for="y in list" :key="y.id" class="row">
      <image class="cover" :src="y.cover" mode="aspectFill" />
      <view class="info">
        <text class="title">{{ y.name }}</text>
        <text class="meta">{{ y.city }} · {{ y.type }}</text>
        <text class="meta">月租 ¥{{ $fmt.formatPrice(y.priceMonth) }} · {{ y.onShelf !== false ? '已上架' : '已下架' }}</text>
      </view>
      <view class="ops">
        <text class="op" @tap="toggle(y)">{{ y.onShelf !== false ? '下架' : '上架' }}</text>
        <text class="op" @tap="edit(y)">编辑</text>
      </view>
    </view>
    <gds-empty v-if="!loading && !list.length" icon="🏡" text="暂无院子" />
    <view class="home-fab" @tap="goHome">🏠</view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/user'

const userStore = useUserStore()
const isAdmin = computed(() => userStore.isAdmin)
const list = ref([])
const loading = ref(false)

async function load() {
  loading.value = true
  try {
    list.value = await (await import('@/pages/mgmt/api')).getMgmtYards({ scope: isAdmin.value ? 'all' : 'self' })
  } catch (e) {
    uni.showToast({ title: '加载失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

async function toggle(y) {
  try {
    const { toggleShelfYard } = await import('@/pages/mgmt/api')
    await toggleShelfYard(y.id, y.onShelf === false)
    uni.showToast({ title: y.onShelf !== false ? '已下架' : '已上架', icon: 'none' })
    load()
  } catch (e) {
    uni.showToast({ title: '操作失败', icon: 'none' })
  }
}

function edit(y) {
  uni.navigateTo({ url: `/pages/mgmt/yard-edit/mgmt-yard-edit?id=${y.id}` })
}

function goNew() {
  uni.navigateTo({ url: '/pages/mgmt/yard-edit/mgmt-yard-edit' })
}

function goHome() {
  uni.switchTab({ url: '/pages/index/index' })
}

onShow(() => load())
</script>

<style lang="scss" scoped>
.gds-page { min-height: 100vh; background: $gds-bg; padding-bottom: 40rpx; }
.head { padding: 30rpx 28rpx 16rpx;
  .h-title { font-size: 36rpx; font-weight: 700; color: $gds-text; display: block; }
  .h-sub { font-size: 22rpx; color: $gds-text-light; margin-top: 6rpx; display: block; }
}
.add-bar { padding: 0 28rpx 20rpx; }
.add-btn {
  background: #fff;
  border: 2rpx dashed $gds-primary;
  color: $gds-primary;
  text-align: center;
  font-size: 28rpx;
  font-weight: 600;
  padding: 24rpx;
  border-radius: 16rpx;
  &:active { background: $gds-bg; }
}
.loading { text-align: center; padding: 40rpx 0; font-size: 24rpx; color: $gds-text-light; }
.row {
  display: flex; align-items: center;
  padding: 24rpx 28rpx;
  background: $gds-card;
  border-bottom: 1rpx solid $gds-border;
  .cover { width: 110rpx; height: 110rpx; border-radius: 14rpx; flex-shrink: 0; background: #eee; }
  .info { flex: 1; margin-left: 20rpx; overflow: hidden; }
  .title { font-size: 28rpx; font-weight: 600; color: $gds-text; display: block; }
  .meta { display: block; font-size: 22rpx; color: $gds-text-light; margin-top: 6rpx; }
  .ops { display: flex; flex-direction: column; gap: 12rpx; }
  .op { font-size: 22rpx; color: $gds-primary; padding: 4rpx 12rpx; }
}
.home-fab {
  position: fixed; right: 30rpx; bottom: 140rpx; z-index: 60;
  width: 84rpx; height: 84rpx; border-radius: 50%;
  background: rgba(255,255,255,0.92);
  box-shadow: 0 6rpx 20rpx rgba(0,0,0,0.16);
  display: flex; align-items: center; justify-content: center;
  font-size: 40rpx; border: 1rpx solid #f0eee8;
  &:active { transform: scale(0.94); }
}
</style>
