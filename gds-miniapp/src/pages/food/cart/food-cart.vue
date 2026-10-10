<template>
  <view class="gds-page cart">
    <view v-if="cartStore.items.length" class="cart-list">
      <view
        v-for="it in cartStore.items"
        :key="it.foodId + '-' + it.skuId"
        class="c-item"
      >
        <view class="check" :class="{ on: it.selected }" @tap="cartStore.toggle(it.foodId, it.skuId)" />
        <image class="c-img" :src="it.image" mode="aspectFill" />
        <view class="c-body">
          <text class="c-name">{{ it.name }}</text>
          <text v-if="it.skuName" class="c-sku">{{ it.skuName }}</text>
          <view class="c-bottom">
            <text class="c-price">¥{{ $fmt.formatPrice(it.price) }}</text>
            <gds-stepper
              :model-value="it.qty"
              :max="it.maxStock"
              @change="(q) => cartStore.setQty(it.foodId, it.skuId, q)"
            />
          </view>
        </view>
        <view class="c-del" @tap="cartStore.removeItem(it.foodId, it.skuId)">删除</view>
      </view>
    </view>

    <gds-empty v-else icon="🛒" text="购物车还是空的" btn-text="去逛逛" @action="goFoods" />

    <view v-if="cartStore.items.length" class="footbar">
      <view class="all" :class="{ on: cartStore.allSelected }" @tap="cartStore.toggleAll(!cartStore.allSelected)">
        <view class="ck" />
        <text>全选</text>
      </view>
      <view class="total">
        合计 <text class="num">¥{{ $fmt.formatPrice(cartStore.selectedAmount) }}</text>
      </view>
      <view class="pay-btn" @tap="toCheckout">结算({{ cartStore.selectedCount }})</view>
    </view>

    <!-- 回首页 -->
    <view class="home-fab" @tap="goHome">🏠</view>
  </view>
</template>

<script setup>
import { onShow } from '@dcloudio/uni-app'
import { useCartStore } from '@/store/cart'
import { requireRole } from '@/utils/auth'

const cartStore = useCartStore()

onShow(() => {
  // 每次进入同步持久化数据（其他端改动时保险）
})

function goFoods() {
  uni.navigateTo({ url: '/pages/food/index/food-index' })
}

const goHome = () => uni.switchTab({ url: '/pages/index/index' })

function toCheckout() {
  if (!requireRole('order')) return
  if (!cartStore.selectedItems.length) {
    uni.showToast({ title: '请选择商品', icon: 'none' })
    return
  }
  uni.navigateTo({ url: '/pages/order/confirm/order-confirm?fromCart=1' })
}
</script>

<style lang="scss" scoped>
.cart {
  padding-bottom: 160rpx;
  min-height: 100vh;
  background-color: $gds-bg;
}

.cart-list {
  padding: 20rpx 28rpx;
}

.c-item {
  display: flex;
  align-items: center;
  padding: 20rpx;
  margin-bottom: 18rpx;
  background-color: $gds-card;
  border-radius: $gds-radius;
  box-shadow: $gds-shadow;

  .check {
    width: 40rpx;
    height: 40rpx;
    border-radius: 50%;
    border: 2rpx solid #cfcabc;
    flex-shrink: 0;
    margin-right: 16rpx;

    &.on {
      border-color: $gds-primary;
      background-color: $gds-primary;
      position: relative;

      &::after {
        content: '';
        position: absolute;
        left: 13rpx;
        top: 8rpx;
        width: 10rpx;
        height: 18rpx;
        border-right: 4rpx solid #fff;
        border-bottom: 4rpx solid #fff;
        transform: rotate(45deg);
      }
    }
  }

  .c-img {
    width: 140rpx;
    height: 140rpx;
    border-radius: 14rpx;
    background-color: #efece5;
    flex-shrink: 0;
  }

  .c-body {
    flex: 1;
    margin-left: 18rpx;
    min-width: 0;

    .c-name {
      display: block;
      font-size: 27rpx;
      font-weight: 600;
      color: $gds-text;
      line-height: 1.35;
    }

    .c-sku {
      display: block;
      margin-top: 6rpx;
      font-size: 21rpx;
      color: $gds-text-light;
    }

    .c-bottom {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-top: 16rpx;

      .c-price {
        font-size: 30rpx;
        font-weight: 700;
        color: $gds-danger;
      }
    }
  }

  .c-del {
    margin-left: 14rpx;
    font-size: 24rpx;
    color: $gds-text-light;
    padding: 10rpx;
  }
}

.footbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  padding: 16rpx 28rpx calc(16rpx + env(safe-area-inset-bottom));
  background-color: #fff;
  box-shadow: 0 -4rpx 20rpx rgba(0, 0, 0, 0.05);

  .all {
    display: flex;
    align-items: center;
    font-size: 26rpx;
    color: $gds-text-light;

    .ck {
      width: 38rpx;
      height: 38rpx;
      border-radius: 50%;
      border: 2rpx solid #cfcabc;
      margin-right: 10rpx;

      .on & {
        border-color: $gds-primary;
        background-color: $gds-primary;
      }
    }
  }

  .total {
    flex: 1;
    text-align: right;
    margin-right: 20rpx;
    font-size: 26rpx;
    color: $gds-text;

    .num {
      font-size: 34rpx;
      font-weight: 700;
      color: $gds-danger;
    }
  }

  .pay-btn {
    height: 80rpx;
    line-height: 80rpx;
    padding: 0 48rpx;
    border-radius: 999rpx;
    background-color: $gds-primary;
    color: #fff;
    font-size: 30rpx;
    font-weight: 600;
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
