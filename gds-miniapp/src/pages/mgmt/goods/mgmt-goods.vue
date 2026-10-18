<template>
  <view class="gds-page">
    <view class="head">
      <text class="title">商品管理</text>
      <view class="add-btn" @tap="goCreate">+ 新建商品</view>
    </view>

    <view v-if="loading" class="loading">加载中…</view>
    <view v-for="f in list" :key="f.id" class="row">
      <image class="cover" :src="(f.images && f.images[0]) || ''" mode="aspectFill" />
      <view class="info">
        <text class="title">{{ f.name }}</text>
        <text class="meta">{{ f.category }} · ¥{{ $fmt.formatPrice(f.price) }} · 销量 {{ f.sales || 0 }}</text>
        <text class="meta" :class="f.onShelf ? 'on' : 'off'">{{ f.onShelf ? '已上架' : '已下架' }}</text>
      </view>
      <view class="ops">
        <text class="op" @tap="toggle(f)">{{ f.onShelf ? '下架' : '上架' }}</text>
        <text class="op" @tap="edit(f)">编辑</text>
      </view>
    </view>
    <gds-empty v-if="!loading && !list.length" icon="🛒" text="暂无商品" />
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import request from '@/utils/request'

const list = ref([])
const loading = ref(false)

async function load() {
  loading.value = true
  try {
    list.value = await request({ url: '/mgmt/goods' })
  } catch (e) {
    uni.showToast({ title: '加载失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

async function toggle(f) {
  await request({ url: `/mgmt/goods/${f.id}/toggle-shelf`, method: 'POST' })
  uni.showToast({ title: f.onShelf ? '已下架' : '已上架', icon: 'none' })
  load()
}

function edit(f) {
  uni.navigateTo({ url: `/pages/mgmt/goods-edit/mgmt-goods-edit?id=${f.id}` })
}

function goCreate() {
  uni.navigateTo({ url: '/pages/mgmt/goods-edit/mgmt-goods-edit' })
}

onShow(() => load())
</script>

<style lang="scss" scoped>
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 24rpx 28rpx;
  background-color: $gds-card;
  border-bottom: 1rpx solid $gds-border;

  .title {
    font-size: 30rpx;
    font-weight: 700;
    color: $gds-text;
  }

  .add-btn {
    padding: 12rpx 28rpx;
    border-radius: 999rpx;
    background-color: $gds-primary;
    color: #fff;
    font-size: 24rpx;
    font-weight: 600;
  }
}
.loading {
  text-align: center;
  padding: 40rpx 0;
  font-size: 24rpx;
  color: $gds-text-light;
}
.row {
  display: flex;
  align-items: center;
  padding: 24rpx 28rpx;
  background: $gds-card;
  border-bottom: 1rpx solid $gds-border;

  .cover {
    width: 110rpx;
    height: 110rpx;
    border-radius: 14rpx;
    flex-shrink: 0;
    background: #eee;
  }

  .info {
    flex: 1;
    margin-left: 20rpx;
    overflow: hidden;
  }

  .title {
    display: block;
    font-size: 28rpx;
    color: $gds-text;
    font-weight: 600;
  }

  .meta {
    display: block;
    font-size: 22rpx;
    color: $gds-text-light;
    margin-top: 8rpx;

    &.on {
      color: #2e6b4f;
    }
    &.off {
      color: #d9534f;
    }
  }

  .ops {
    display: flex;
    flex-direction: column;
    gap: 10rpx;
    flex-shrink: 0;
  }

  .op {
    font-size: 22rpx;
    padding: 8rpx 18rpx;
    border-radius: 999rpx;
    background: $gds-primary-light;
    color: $gds-primary;
  }
}
</style>
