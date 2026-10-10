<template>
  <view class="gds-page order-list">
    <!-- 状态 tab -->
    <view class="tabs">
      <view
        v-for="t in tabs"
        :key="t.key"
        class="tab"
        :class="{ active: active === t.key }"
        @tap="switchTab(t.key)"
      >{{ t.name }}</view>
    </view>

    <!-- 列表 -->
    <view v-if="list.length" class="list">
      <view
        v-for="o in list"
        :key="o.id"
        class="o-item"
        @tap="goDetail(o)"
      >
        <view class="o-top">
          <text class="o-no">订单 {{ o.orderNo }}</text>
          <text class="o-status" :style="{ color: statusMap[o.status].color }">{{ statusMap[o.status].name }}</text>
        </view>

        <view class="o-goods">
          <image class="o-img" :src="o.items[0].image" mode="aspectFill" />
          <view class="o-body">
            <text class="o-name">{{ o.items[0].name }}</text>
            <text v-if="o.items.length > 1" class="o-more">等 {{ totalQty(o) }} 件</text>
            <text v-else class="o-more">×{{ o.items[0].qty }}</text>
          </view>
          <view class="o-amount">
            <text class="o-num">¥{{ $fmt.formatPrice(o.totalAmount) }}</text>
          </view>
        </view>

        <view class="o-actions" @tap.stop>
          <template v-if="o.status === 'unpaid'">
            <view class="act is-plain" @tap="cancel(o)">取消</view>
            <view class="act" @tap="goPay(o)">去支付</view>
          </template>
          <template v-else-if="o.status === 'paid'">
            <view v-if="USE_MOCK" class="act is-plain" @tap="mockShip(o)">模拟发货</view>
          </template>
          <template v-else-if="o.status === 'shipped'">
            <view class="act" @tap="confirmReceive(o)">确认收货</view>
          </template>
        </view>
      </view>
    </view>

    <gds-empty v-else-if="!loading" icon="📦" text="该分类暂无订单" />
    <view v-if="loading" class="loading">加载中…</view>

    <!-- 回首页 -->
    <view class="home-fab" @tap="goHome">🏠</view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onLoad, onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import { ORDER_STATUS } from '@/constants'
import { getOrders, cancelOrder, confirmReceive as apiConfirmReceive, shipOrder } from '@/api/order'
import { requestPayment } from '@/utils/pay'
import { USE_MOCK } from '@/env'

const statusMap = ORDER_STATUS
const tabs = [
  { key: '', name: '全部' },
  { key: 'unpaid', name: '待支付' },
  { key: 'paid', name: '待发货' },
  { key: 'shipped', name: '已发货' },
  { key: 'done', name: '已完成' },
]
const active = ref('')
const list = ref([])
const loading = ref(false)

async function load() {
  loading.value = true
  try {
    list.value = await getOrders({ status: active.value })
  } catch (e) {
    uni.showToast({ title: '加载失败', icon: 'none' })
  } finally {
    loading.value = false
    uni.stopPullDownRefresh()
  }
}

function switchTab(key) {
  if (active.value === key) return
  active.value = key
  load()
}

function totalQty(o) {
  return o.items.reduce((n, it) => n + it.qty, 0)
}

function goDetail(o) {
  uni.navigateTo({ url: `/pages/order/detail/order-detail?id=${o.id}` })
}

async function goPay(o) {
  const res = await requestPayment(o)
  if (res.success) load()
  else if (res.reason !== 'cancelled') uni.showToast({ title: '支付失败', icon: 'none' })
}

function cancel(o) {
  uni.showModal({
    title: '取消订单',
    content: '确定取消该订单？',
    success: async (r) => {
      if (r.confirm) {
        await cancelOrder(o.id)
        uni.showToast({ title: '已取消', icon: 'none' })
        load()
      }
    },
  })
}

async function confirmReceive(o) {
  await apiConfirmReceive(o.id)
  uni.showToast({ title: '已确认收货', icon: 'success' })
  load()
}

async function mockShip(o) {
  await shipOrder(o.id)
  uni.showToast({ title: '已模拟发货', icon: 'success' })
  load()
}

onLoad(() => load())
onShow(() => load())
onPullDownRefresh(() => load())

const goHome = () => uni.switchTab({ url: '/pages/index/index' })
</script>

<style lang="scss" scoped>
.order-list {
  min-height: 100vh;
  background-color: $gds-bg;
  padding-bottom: 30rpx;
}

.tabs {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  background-color: #fff;
  border-bottom: 1rpx solid #f0eee8;

  .tab {
    flex: 1;
    text-align: center;
    padding: 26rpx 0;
    font-size: 27rpx;
    color: $gds-text-light;
    position: relative;

    &.active {
      color: $gds-primary;
      font-weight: 700;

      &::after {
        content: '';
        position: absolute;
        left: 50%;
        bottom: 8rpx;
        transform: translateX(-50%);
        width: 44rpx;
        height: 6rpx;
        border-radius: 999rpx;
        background-color: $gds-primary;
      }
    }
  }
}

.list {
  padding: 20rpx 28rpx;
}

.o-item {
  background-color: $gds-card;
  border-radius: $gds-radius;
  padding: 22rpx 24rpx;
  margin-bottom: 18rpx;
  box-shadow: $gds-shadow;

  .o-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-bottom: 16rpx;
    border-bottom: 1rpx solid #f4f2ec;

    .o-no {
      font-size: 23rpx;
      color: $gds-text-light;
    }

    .o-status {
      font-size: 26rpx;
      font-weight: 600;
    }
  }

  .o-goods {
    display: flex;
    align-items: center;
    padding: 18rpx 0;

    .o-img {
      width: 110rpx;
      height: 110rpx;
      border-radius: 12rpx;
      background-color: #efece5;
      flex-shrink: 0;
    }

    .o-body {
      flex: 1;
      margin-left: 18rpx;
      min-width: 0;

      .o-name {
        display: block;
        font-size: 27rpx;
        font-weight: 600;
        color: $gds-text;
      }

      .o-more {
        display: block;
        margin-top: 8rpx;
        font-size: 23rpx;
        color: $gds-text-light;
      }
    }

    .o-amount {
      text-align: right;

      .o-num {
        font-size: 30rpx;
        font-weight: 700;
        color: $gds-danger;
      }
    }
  }

  .o-actions {
    display: flex;
    justify-content: flex-end;
    padding-top: 14rpx;
    border-top: 1rpx solid #f4f2ec;

    .act {
      margin-left: 18rpx;
      padding: 12rpx 34rpx;
      border-radius: 999rpx;
      font-size: 26rpx;
      font-weight: 600;
      color: #fff;
      background-color: $gds-primary;

      &.is-plain {
        background-color: #fff;
        color: $gds-text-light;
        border: 2rpx solid #d8d4c8;
      }
    }
  }
}

.loading {
  text-align: center;
  font-size: 22rpx;
  color: $gds-text-light;
  padding: 30rpx 0;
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
