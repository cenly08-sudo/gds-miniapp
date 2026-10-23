<template>
  <view class="gds-page order-detail" v-if="order">
    <!-- 状态条 -->
    <view class="status-bar">
      <view class="s-name" :style="{ color: statusMeta.color }">{{ statusMeta.name }}</view>
      <view class="s-tip">{{ statusTip }}</view>
    </view>

    <!-- 地址 -->
    <view class="block" v-if="order.address && order.address.detail">
      <text class="a-name">{{ order.address.name }} {{ order.address.phone }}</text>
      <text class="a-detail">{{ order.address.detail }}</text>
    </view>

    <!-- 商品 -->
    <view class="block goods">
      <view v-for="(it, i) in order.items" :key="i" class="g-item">
        <image class="g-img" :src="it.image" mode="aspectFill" />
        <view class="g-body">
          <text class="g-name">{{ it.name }}</text>
          <text v-if="it.skuName" class="g-sku">{{ it.skuName }}</text>
          <view class="g-bottom">
            <text class="g-price">¥{{ $fmt.formatPrice(it.price) }}</text>
            <text class="g-qty">×{{ it.qty }}</text>
          </view>
        </view>
      </view>
    </view>

    <!-- 金额 -->
    <view class="block amount">
      <view class="row"><text>商品合计</text><text>¥{{ $fmt.formatPrice(order.totalAmount) }}</text></view>
      <view class="row"><text>运费</text><text>¥0</text></view>
      <view class="row total"><text>实付</text><text class="num">¥{{ $fmt.formatPrice(order.totalAmount) }}</text></view>
    </view>

    <!-- 订单信息 -->
    <view class="block info">
      <view class="row"><text class="k">订单编号</text><text class="v">{{ order.orderNo }}</text></view>
      <view class="row"><text class="k">下单时间</text><text class="v">{{ $fmt.formatDateTime(order.createdAt) }}</text></view>
    </view>

    <!-- 物流信息（已发货后展示） -->
    <view v-if="order.status === 'shipped' && (order.expressCompany || order.expressNo)" class="block express">
      <view class="row">
        <text class="k">物流公司</text>
        <text class="v">{{ order.expressCompany || '—' }}</text>
      </view>
      <view class="row">
        <text class="k">运单号</text>
        <text class="v mono">{{ order.expressNo || '—' }}</text>
        <text class="copy" @tap="copyExpressNo">复制</text>
      </view>
      <view class="row">
        <text class="k">物流状态</text>
        <text class="v tip">商品已发出 · 暂未对接物流查询，请凭运单号到 {{ order.expressCompany || '快递公司' }} 官网或小程序查询</text>
      </view>
    </view>

    <!-- 进度时间线 -->
    <view class="block timeline" v-if="timeline.length">
      <view v-for="(t, i) in timeline" :key="i" class="tl-item">
        <view class="dot" :class="{ on: t.time }" />
        <view class="tl-body">
          <text class="tl-label">{{ t.label }}</text>
          <text v-if="t.time" class="tl-time">{{ $fmt.formatDateTime(t.time) }}</text>
        </view>
      </view>
    </view>

    <view class="gap" />

    <!-- 底部操作 -->
    <view class="footbar">
      <template v-if="order.status === 'unpaid'">
        <view class="btn is-plain" @tap="cancel">取消订单</view>
        <view class="btn" @tap="goPay">去支付</view>
      </template>
      <template v-else-if="order.status === 'paid'">
        <view v-if="USE_MOCK" class="btn is-plain" @tap="mockShip">模拟后台发货</view>
        <view class="btn is-plain" @tap="cancel">取消订单</view>
      </template>
      <template v-else-if="order.status === 'shipped'">
        <view class="btn" @tap="confirmReceive">确认收货</view>
      </template>
    </view>

    <!-- 回首页 -->
    <view class="home-fab" @tap="goHome">🏠</view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad, onPullDownRefresh } from '@dcloudio/uni-app'
import { ORDER_STATUS } from '@/constants'
import { getOrderDetail, payOrder, cancelOrder, confirmReceive as apiConfirmReceive, shipOrder } from '@/api/order'
import { requestPayment } from '@/utils/pay'
import { USE_MOCK } from '@/env'

const id = ref('')
const order = ref(null)

const statusMeta = computed(() => ORDER_STATUS[order.value?.status] || { name: '未知', color: '#999' })

const statusTip = computed(() => {
  const map = {
    unpaid: '待支付，请尽快完成支付',
    paid: '已付款，仓库准备发货中',
    shipped: '商品已发出，请注意查收',
    done: '交易已完成，感谢支持',
    closed: '订单已关闭',
  }
  return map[order.value?.status] || ''
})

const timeline = computed(() => {
  const o = order.value
  if (!o) return []
  return [
    { label: '下单', time: o.createdAt },
    { label: '支付', time: o.paidAt },
    { label: '发货', time: o.shippedAt },
    { label: '完成', time: o.doneAt },
  ]
})

async function reload() {
  order.value = await getOrderDetail(id.value)
  uni.stopPullDownRefresh()
}

onLoad((opt) => {
  id.value = opt.id
  reload()
})

onPullDownRefresh(() => reload())

const goHome = () => uni.switchTab({ url: '/pages/index/index' })

async function goPay() {
  try {
    const res = await requestPayment(order.value)
    if (res.success) {
      uni.showToast({ title: '支付成功', icon: 'success' })
      reload()
    } else if (res.reason === 'cancelled') {
      uni.showToast({ title: '已取消支付', icon: 'none' })
    } else if (res.reason === 'gate') {
      uni.showToast({ title: res.message || '支付暂未开放', icon: 'none', duration: 2500 })
    } else {
      uni.showToast({ title: '支付失败，请重试', icon: 'none' })
    }
  } catch (e) {
    uni.showToast({ title: '支付失败', icon: 'none' })
  }
}

function cancel() {
  uni.showModal({
    title: '取消订单',
    content: '确定要取消该订单吗？',
    success: async (r) => {
      if (r.confirm) {
        await cancelOrder(id.value)
        uni.showToast({ title: '已取消', icon: 'none' })
        reload()
      }
    },
  })
}

async function confirmReceive() {
  await apiConfirmReceive(id.value)
  uni.showToast({ title: '已确认收货', icon: 'success' })
  reload()
}

async function mockShip() {
  await shipOrder(id.value)
  uni.showToast({ title: '已模拟发货', icon: 'success' })
  reload()
}

function copyExpressNo() {
  const no = order.value && order.value.expressNo
  if (!no) return
  uni.setClipboardData({
    data: no,
    success: () => uni.showToast({ title: '运单号已复制', icon: 'none' }),
  })
}
</script>

<style lang="scss" scoped>
.order-detail {
  min-height: 100vh;
  background-color: $gds-bg;
  padding-bottom: 160rpx;
}

.status-bar {
  padding: 40rpx 28rpx;
  background: linear-gradient(160deg, #2e6b4f, #3f7d5d);

  .s-name {
    font-size: 38rpx;
    font-weight: 700;
  }

  .s-tip {
    margin-top: 10rpx;
    font-size: 24rpx;
    color: rgba(255, 255, 255, 0.85);
  }
}

.block {
  background-color: $gds-card;
  padding: 24rpx 28rpx;
  margin: 20rpx 0;

  .a-name {
    display: block;
    font-size: 30rpx;
    font-weight: 600;
    color: $gds-text;
  }

  .a-detail {
    display: block;
    margin-top: 8rpx;
    font-size: 26rpx;
    color: $gds-text-light;
  }
}

.goods {
  .g-item {
    display: flex;
    align-items: center;
    padding: 16rpx 0;
    border-bottom: 1rpx solid #f4f2ec;

    &:last-child {
      border-bottom: none;
    }

    .g-img {
      width: 120rpx;
      height: 120rpx;
      border-radius: 12rpx;
      background-color: #efece5;
      flex-shrink: 0;
    }

    .g-body {
      flex: 1;
      margin-left: 18rpx;
      min-width: 0;

      .g-name {
        display: block;
        font-size: 27rpx;
        font-weight: 600;
        color: $gds-text;
      }

      .g-sku {
        display: block;
        margin-top: 6rpx;
        font-size: 21rpx;
        color: $gds-text-light;
      }

      .g-bottom {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        margin-top: 12rpx;

        .g-price {
          font-size: 30rpx;
          font-weight: 700;
          color: $gds-danger;
        }

        .g-qty {
          font-size: 24rpx;
          color: $gds-text-light;
        }
      }
    }
  }
}

.amount {
  .row {
    display: flex;
    justify-content: space-between;
    font-size: 26rpx;
    color: $gds-text-light;
    padding: 8rpx 0;

    &.total {
      margin-top: 10rpx;
      padding-top: 18rpx;
      border-top: 1rpx solid #f0eee8;
      font-size: 28rpx;
      color: $gds-text;

      .num {
        font-size: 36rpx;
        font-weight: 700;
        color: $gds-danger;
      }
    }
  }
}

.info {
  .row {
    display: flex;
    justify-content: space-between;
    font-size: 25rpx;
    padding: 8rpx 0;

    .k {
      color: $gds-text-light;
    }

    .v {
      color: $gds-text-light;
    }
  }
}

.express {
  background: linear-gradient(180deg, #f9f7f1 0%, $gds-card 100%);

  .row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 25rpx;
    padding: 8rpx 0;

    .k {
      width: 140rpx;
      color: $gds-text-light;
      flex-shrink: 0;
    }

    .v {
      flex: 1;
      color: $gds-text-light;

      &.mono {
        font-family: 'Courier New', monospace;
        letter-spacing: 1rpx;
      }

      &.tip {
        color: $gds-text-light;
        font-size: 22rpx;
        line-height: 1.5;
      }
    }

    .copy {
      margin-left: 12rpx;
      padding: 4rpx 16rpx;
      border-radius: 999rpx;
      background: $gds-primary-light;
      color: $gds-primary;
      font-size: 22rpx;
      font-weight: 600;
      flex-shrink: 0;
    }
  }
}

.timeline {
  .tl-item {
    display: flex;
    align-items: flex-start;
    padding: 10rpx 0;

    .dot {
      width: 18rpx;
      height: 18rpx;
      border-radius: 50%;
      background-color: #d8d4c8;
      margin: 10rpx 20rpx 0 6rpx;

      &.on {
        background-color: $gds-primary;
      }
    }

    .tl-body {
      flex: 1;
      display: flex;
      justify-content: space-between;

      .tl-label {
        font-size: 25rpx;
        color: $gds-text;
      }

      .tl-time {
        font-size: 23rpx;
        color: $gds-text-light;
      }
    }
  }
}

.gap {
  height: 20rpx;
}

.footbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 50;
  display: flex;
  justify-content: flex-end;
  padding: 16rpx 28rpx calc(16rpx + env(safe-area-inset-bottom));
  background-color: #fff;
  box-shadow: $gds-shadow-up;

  .btn {
    height: 80rpx;
    line-height: 80rpx;
    padding: 0 44rpx;
    border-radius: 999rpx;
    font-size: 28rpx;
    font-weight: 600;
    color: #fff;
    background-color: $gds-primary;
    margin-left: 18rpx;

    &.is-plain {
      background-color: #fff;
      color: $gds-text-light;
      border: 2rpx solid #d8d4c8;
    }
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
