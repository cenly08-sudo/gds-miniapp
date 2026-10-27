<template>
  <view class="gds-page order-confirm">
    <template v-if="items.length">
      <!-- 收货地址 -->
      <view class="block addr">
        <view class="b-title">收货信息</view>
        <view class="form">
          <input class="f-in" v-model="address.name" placeholder="收货人姓名" />
          <input class="f-in" v-model="address.phone" placeholder="手机号" type="number" maxlength="11" />
          <input class="f-in" v-model="address.detail" placeholder="详细地址（省市区街道门牌）" />
        </view>
      </view>

      <!-- 商品清单 -->
      <view class="block goods">
        <view v-for="(it, i) in items" :key="i" class="g-item">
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

      <!-- 备注 -->
      <view class="block">
        <view class="b-title">订单备注</view>
        <input class="f-in" v-model="remark" placeholder="选填，如发货时间要求" />
      </view>

      <view class="gap" />
    </template>

    <gds-empty v-else icon="📦" text="没有可结算的商品" btn-text="去选购" @action="goFoods" />

    <!-- 底部提交 -->
    <view v-if="items.length" class="footbar">
      <view class="total">
        合计 <text class="num">¥{{ $fmt.formatPrice(totalAmount) }}</text>
      </view>
      <view class="submit-btn" :class="{ disabled: submitting }" @tap="submit">
        {{ submitting ? '提交中…' : '提交订单' }}
      </view>
    </view>

    <!-- 回首页 -->
    <view class="home-fab" @tap="goHome">🏠</view>
  </view>
</template>

<script setup>
import { ref, reactive, computed } from 'vue'
import { onLoad, onShareAppMessage } from '@dcloudio/uni-app'
import { getFoodDetail } from '@/api/food'
import { createOrder } from '@/api/order'
import { useCartStore } from '@/store/cart'
import { requestPayment } from '@/utils/pay'
import { getStorage, setStorage } from '@/utils/storage'
import { requireRole } from '@/utils/auth'
import { track } from '@/utils/track'

const cartStore = useCartStore()
const items = ref([])
const remark = ref('')
const submitting = ref(false)
const fromCart = ref(false)
const address = reactive({ name: '', phone: '', detail: '' })

// 默认地址
const last = getStorage('lastAddress', null)
if (last) Object.assign(address, last)

const totalAmount = computed(() =>
  items.value.reduce((s, it) => s + it.price * it.qty, 0)
)

onLoad(async (opt) => {
  if (opt.fromCart) {
    fromCart.value = true
    items.value = cartStore.selectedItems.map((it) => ({
      foodId: it.foodId,
      skuId: it.skuId,
      qty: it.qty,
      name: it.name,
      image: it.image,
      skuName: it.skuName,
      price: it.price,
    }))
    // ⚠️ 这里**不能**立刻清购物车：支付取消/失败时用户还得重新加购。
    //    改为订单创建成功后再清（见 submit）。
  } else if (opt.foodId) {
    try {
      const f = await getFoodDetail(opt.foodId)
      const sku = (f.skus || []).find((s) => s.id === opt.skuId) || (f.skus && f.skus[0]) || {}
      items.value = [
        {
          foodId: f.id,
          skuId: sku.id || '',
          qty: Number(opt.qty) || 1,
          name: f.name,
          image: (f.images && f.images[0]) || '',
          skuName: sku.name || '',
          price: sku.price || f.price,
        },
      ]
    } catch (e) {
      uni.showToast({ title: '商品加载失败', icon: 'none' })
    }
  }
})

async function submit() {
  if (submitting.value) return
  if (!requireRole('order')) return
  if (!address.name || !address.phone || !address.detail) {
    uni.showToast({ title: '请填写完整收货信息', icon: 'none' })
    return
  }
  if (!/^1\d{10}$/.test(address.phone)) {
    uni.showToast({ title: '手机号格式不正确', icon: 'none' })
    return
  }

  submitting.value = true
  try {
    const order = await createOrder({
      items: items.value.map((it) => ({ foodId: it.foodId, skuId: it.skuId, qty: it.qty })),
      address: { ...address },
      remark: remark.value,
      payMethod: 'wechat',
    })

    // 订单已落库 → 购物车对应条目可以清掉了（支付取消也不会丢单，
    // 用户可去「我的订单」继续付款；反之若在这里之前清，取消支付就白丢一次加购）
    if (fromCart.value) cartStore.clearChecked()

    const payRes = await requestPayment(order)
    if (payRes.success) {
      track('order_submit', { id: order.id, total: order.total || 0, items: items.value.length })
      setStorage('lastAddress', { ...address })
      uni.showToast({ title: '支付成功', icon: 'success' })
      // 直接跳订单详情，避免返回本页重复支付
      uni.redirectTo({ url: `/pages/order/detail/order-detail?id=${order.id}` })
    } else if (payRes.reason === 'cancelled') {
      uni.showToast({ title: '已取消支付', icon: 'none' })
    } else if (payRes.reason === 'gate') {
      // 支付总闸拦截（备案未完成 / 不在体验名单）：订单已建，但没有调用微信支付
      uni.showModal({
        title: '支付暂未开放',
        content:
          `${payRes.message || '支付功能升级中，暂不支持付款'}。` +
          `\n\n订单已保存，开放后可在「我的订单」继续付款。`,
        showCancel: false,
        confirmText: '知道了',
        success: () => {
          uni.redirectTo({ url: `/pages/order/detail/order-detail?id=${order.id}` })
        },
      })
    } else {
      // 订单已创建成功，支付未完成 → 引导去订单详情继续支付，同时暴露微信原生报错
      const detail = String(payRes.errMsg || '').replace('requestPayment:fail', '').trim()
      uni.showModal({
        title: '支付未完成',
        content:
          `订单已创建（${order.orderNo || ''}），可稍后在「我的订单」继续支付。` +
          (detail ? `\n\n微信返回：${detail}` : ''),
        showCancel: false,
        confirmText: '去订单',
        success: () => {
          uni.redirectTo({ url: `/pages/order/detail/order-detail?id=${order.id}` })
        },
      })
    }
  } catch (e) {
    uni.showToast({ title: (e && e.message) || '下单失败', icon: 'none' })
  } finally {
    submitting.value = false
  }
}

function goFoods() {
  uni.switchTab({ url: '/pages/food/index/food-index' })
}

const goHome = () => uni.switchTab({ url: '/pages/index/index' })

onShareAppMessage(() => ({
  title: '耕读社 · 确认订单',
  path: '/pages/food/index/food-index',
}))
</script>

<style lang="scss" scoped>
.order-confirm {
  min-height: 100vh;
  background-color: $gds-bg;
  padding-bottom: 160rpx;
}

.block {
  background-color: $gds-card;
  padding: 24rpx 28rpx;
  margin: 20rpx 0;

  .b-title {
    font-size: 28rpx;
    font-weight: 700;
    color: $gds-text;
    margin-bottom: 18rpx;
  }

  .form {
    .f-in {
      height: 84rpx;
      font-size: 27rpx;
      color: $gds-text;
      border-bottom: 1rpx solid #f0eee8;
    }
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
  align-items: center;
  padding: 16rpx 28rpx calc(16rpx + env(safe-area-inset-bottom));
  background-color: #fff;
  box-shadow: 0 -4rpx 20rpx rgba(0, 0, 0, 0.05);

  .total {
    flex: 1;
    font-size: 26rpx;
    color: $gds-text;

    .num {
      font-size: 36rpx;
      font-weight: 700;
      color: $gds-danger;
    }
  }

  .submit-btn {
    height: 84rpx;
    line-height: 84rpx;
    padding: 0 60rpx;
    border-radius: 999rpx;
    background-color: $gds-primary;
    color: #fff;
    font-size: 30rpx;
    font-weight: 600;

    &.disabled {
      opacity: 0.6;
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
