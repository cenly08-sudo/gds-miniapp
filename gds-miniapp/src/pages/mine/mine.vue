<template>
  <view class="gds-page mine">
    <!-- 顶部资料卡 -->
    <view class="top">
      <view class="top-bg" />
      <view class="card">
        <image class="avatar" :src="user.avatar" mode="aspectFill" />
        <view class="info">
          <view class="name-row">
            <text class="name">{{ user.nickname }}</text>
            <gds-tag :text="user.levelName || '普通用户'" color="#c8a15a" size="sm" />
          </view>
          <text class="sub">{{ user.city || '未设置地区' }} · 加入于 {{ $fmt.formatDate(user.createdAt) }}</text>
        </view>
      </view>
    </view>

    <view class="content">
      <!-- 交易与预定 -->
      <view class="card">
        <view class="card-head">
          <text class="card-title">我的交易</text>
        </view>
        <view class="grid">
          <view v-for="it in tradeItems" :key="it.key" class="grid-item" @tap="open(it)">
            <text class="g-ico">{{ it.icon }}</text>
            <text class="g-name">{{ it.name }}</text>
          </view>
        </view>
      </view>

      <!-- 我的内容 -->
      <view class="card">
        <view class="card-head">
          <text class="card-title">我的内容</text>
        </view>
        <view class="cell" @tap="goTab('/pages/space/space')">
          <text class="c-ico">🌱</text>
          <text class="c-name">我的空间</text>
          <text class="c-arrow">›</text>
        </view>
        <view class="cell" @tap="open({ name: '我的收藏' })">
          <text class="c-ico">⭐️</text>
          <text class="c-name">我的收藏</text>
          <text class="c-arrow">›</text>
        </view>
        <view class="cell" @tap="open({ name: '我的点赞' })">
          <text class="c-ico">♥</text>
          <text class="c-name">我的点赞</text>
          <text class="c-arrow">›</text>
        </view>
      </view>

      <!-- 设置 -->
      <view class="card">
        <view class="card-head">
          <text class="card-title">设置与帮助</text>
        </view>
        <view class="cell" @tap="open({ name: '收货地址' })">
          <text class="c-ico">📍</text>
          <text class="c-name">收货地址</text>
          <text class="c-arrow">›</text>
        </view>
        <view class="cell" @tap="open({ name: '隐私与协议' })">
          <text class="c-ico">🔒</text>
          <text class="c-name">隐私政策与用户协议</text>
          <text class="c-arrow">›</text>
        </view>
        <view class="cell" @tap="open({ name: '联系客服' })">
          <text class="c-ico">💬</text>
          <text class="c-name">联系客服</text>
          <text class="c-arrow">›</text>
        </view>
        <view class="cell" @tap="open({ name: '关于耕读社' })">
          <text class="c-ico">ℹ️</text>
          <text class="c-name">关于耕读社</text>
          <text class="c-arrow">›</text>
        </view>
      </view>

      <view class="version">耕读社 v0.1.0（骨架版）</view>
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/user'

const userStore = useUserStore()
const user = computed(() => userStore.userInfo || {})

const tradeItems = [
  { key: 'orders', name: '我的订单', icon: '📦', url: '/pages/order/list/order-list' },
  { key: 'bookings', name: '小院预定', icon: '🏡', url: '/pages/yard/book-list/yard-book-list' },
  { key: 'groupon', name: '我的团购', icon: '👥' },
  { key: 'reports', name: '检测报告', icon: '🧪' },
]

onShow(() => {
  if (!userStore.userInfo) userStore.silentLogin()
})

function open(it) {
  if (it.url) {
    uni.navigateTo({ url: it.url })
    return
  }
  uni.showToast({ title: `${it.name} · 开发中`, icon: 'none' })
}

const goTab = (url) => uni.switchTab({ url })
</script>

<style lang="scss" scoped>
.mine {
  padding-bottom: 60rpx;
}

.top {
  position: relative;
  padding: 0 28rpx;

  .top-bg {
    position: absolute;
    left: 0;
    top: 0;
    right: 0;
    height: 240rpx;
    background: linear-gradient(160deg, #2e6b4f, #3f7d5d);
  }

  .card {
    position: relative;
    z-index: 2;
    margin-top: 40rpx;
    display: flex;
    align-items: center;
    background-color: $gds-card;
    border-radius: $gds-radius;
    padding: 32rpx 28rpx;
    box-shadow: 0 8rpx 30rpx rgba(0, 0, 0, 0.08);

    .avatar {
      width: 120rpx;
      height: 120rpx;
      border-radius: 50%;
      flex-shrink: 0;
    }

    .info {
      flex: 1;
      margin-left: 24rpx;
      overflow: hidden;

      .name-row {
        display: flex;
        align-items: center;
        gap: 14rpx;
      }

      .name {
        font-size: 36rpx;
        font-weight: 700;
        color: $gds-text;
      }

      .sub {
        display: block;
        font-size: 22rpx;
        color: $gds-text-light;
        margin-top: 8rpx;
      }
    }
  }
}

.content {
  padding: 28rpx;
}

.card {
  background-color: $gds-card;
  border-radius: $gds-radius;
  padding: 28rpx;
  margin-bottom: 24rpx;
  box-shadow: $gds-shadow;

  .card-head {
    margin-bottom: 20rpx;

    .card-title {
      font-size: 30rpx;
      font-weight: 600;
      color: $gds-text;
    }
  }
}

.grid {
  display: flex;

  .grid-item {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;

    .g-ico {
      font-size: 44rpx;
      margin-bottom: 12rpx;
    }

    .g-name {
      font-size: 22rpx;
      color: $gds-text-sub;
    }
  }
}

.cell {
  display: flex;
  align-items: center;
  padding: 24rpx 0;
  border-bottom: 1rpx solid $gds-border;

  &:last-child {
    border-bottom: none;
    padding-bottom: 0;
  }

  .c-ico {
    font-size: 32rpx;
    margin-right: 20rpx;
  }

  .c-name {
    flex: 1;
    font-size: 28rpx;
    color: $gds-text;
  }

  .c-arrow {
    font-size: 34rpx;
    color: $gds-text-light;
  }
}

.version {
  text-align: center;
  font-size: 22rpx;
  color: $gds-text-light;
  padding: 20rpx 0 40rpx;
}
</style>
