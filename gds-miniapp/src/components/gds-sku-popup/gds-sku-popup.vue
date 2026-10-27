<template>
  <view v-if="show" class="sku-mask" @tap="$emit('close')">
    <view class="sku-sheet" @tap.stop>
      <!-- 头部 -->
      <view class="head">
        <image class="h-img" :src="(food.images && food.images[0]) || ''" mode="aspectFill" />
        <view class="h-info">
          <view class="h-price">
            <text class="cur">¥{{ $fmt.formatPrice(currentSku.price) }}</text>
            <text v-if="food.originPrice && food.originPrice > currentSku.price" class="origin">
              ¥{{ $fmt.formatPrice(food.originPrice) }}
            </text>
          </view>
          <text class="h-sel">已选：{{ currentSku.name }} · {{ qty }}件</text>
          <text class="h-stock">库存 {{ currentSku.stock }}</text>
        </view>
        <view class="h-close" @tap="$emit('close')">✕</view>
      </view>

      <!-- 规格 -->
      <view class="sec">
        <text class="sec-title">规格</text>
        <view class="sku-list">
          <view
            v-for="s in food.skus"
            :key="s.id"
            class="sku-item"
            :class="{ active: s.id === currentSku.id }"
            @tap="selectSku(s)"
          >
            {{ s.name }}
          </view>
        </view>
      </view>

      <!-- 数量 -->
      <view class="sec row">
        <text class="sec-title">数量</text>
        <gds-stepper v-model="qty" :min="1" :max="currentSku.stock || 99" />
      </view>

      <!-- 底部按钮 -->
      <view class="actions">
        <template v-if="mode === 'both'">
          <view class="btn is-plain" @tap="onAdd">加入购物车</view>
          <view class="btn" @tap="onBuy">立即购买</view>
        </template>
        <template v-else>
          <view class="btn" @tap="onBuy">确定</view>
        </template>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, watch } from 'vue'

const props = defineProps({
  show: { type: Boolean, default: false },
  food: { type: Object, required: true },
  mode: { type: String, default: 'both' }, // both | buy
  initSkuId: { type: String, default: '' },
  initQty: { type: Number, default: 1 },
})

const emit = defineEmits(['close', 'add-cart', 'buy'])

const qty = ref(props.initQty || 1)
const currentSkuId = ref(props.initSkuId || (props.food.skus && props.food.skus[0] ? props.food.skus[0].id : ''))

const currentSku = computed(() => {
  const list = props.food.skus || []
  return list.find((s) => s.id === currentSkuId.value) || list[0] || { id: '', name: '', price: props.food.price, stock: 0 }
})

function selectSku(s) {
  currentSkuId.value = s.id
  if (qty.value > (s.stock || 99)) qty.value = s.stock || 1
}

// 弹层打开时同步初始值
watch(
  () => props.show,
  (v) => {
    if (v) {
      qty.value = props.initQty || 1
      currentSkuId.value = props.initSkuId || (props.food.skus && props.food.skus[0] ? props.food.skus[0].id : '')
    }
  }
)

function payload() {
  return {
    skuId: currentSku.value.id,
    skuName: currentSku.value.name,
    price: currentSku.value.price,
    qty: qty.value,
  }
}

function onAdd() {
  emit('add-cart', payload())
}
function onBuy() {
  emit('buy', payload())
}
</script>

<style lang="scss" scoped>
.sku-mask {
  position: fixed;
  inset: 0;
  background-color: rgba(0, 0, 0, 0.45);
  z-index: 999;
  display: flex;
  align-items: flex-end;
}

.sku-sheet {
  width: 100%;
  background-color: #fff;
  border-radius: 28rpx 28rpx 0 0;
  padding: 28rpx 28rpx calc(28rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
}

.head {
  display: flex;
  position: relative;
  padding-bottom: 24rpx;
  border-bottom: 1rpx solid #f0eee8;

  .h-img {
    width: 160rpx;
    height: 160rpx;
    border-radius: 16rpx;
    background-color: #efece5;
    flex-shrink: 0;
  }

  .h-info {
    flex: 1;
    margin-left: 22rpx;
    display: flex;
    flex-direction: column;
    justify-content: center;

    .h-price {
      display: flex;
      align-items: baseline;

      .cur {
        font-size: 40rpx;
        font-weight: 700;
        color: $gds-danger;
      }

      .origin {
        margin-left: 12rpx;
        font-size: 24rpx;
        color: $gds-text-light;
        text-decoration: line-through;
      }
    }

    .h-sel {
      margin-top: 12rpx;
      font-size: 24rpx;
      color: $gds-text;
    }

    .h-stock {
      margin-top: 6rpx;
      font-size: 22rpx;
      color: $gds-text-light;
    }
  }

  .h-close {
    position: absolute;
    right: 0;
    top: 0;
    width: 48rpx;
    height: 48rpx;
    text-align: center;
    line-height: 48rpx;
    color: $gds-text-light;
    font-size: 30rpx;
  }
}

.sec {
  padding: 26rpx 0;
  border-bottom: 1rpx solid #f5f3ee;

  &.row {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .sec-title {
    display: block;
    font-size: 26rpx;
    color: $gds-text-light;
    margin-bottom: 18rpx;
  }

  .sku-list {
    display: flex;
    flex-wrap: wrap;

    .sku-item {
      margin: 0 18rpx 16rpx 0;
      padding: 14rpx 26rpx;
      border-radius: 12rpx;
      background-color: #f3f1ea;
      color: $gds-text;
      font-size: 25rpx;
      border: 2rpx solid transparent;

      &.active {
        border-color: $gds-primary;
        background-color: rgba(46, 107, 79, 0.08);
        color: $gds-primary;
        font-weight: 600;
      }
    }
  }
}

.actions {
  display: flex;
  margin-top: 28rpx;

  .btn {
    flex: 1;
    height: 88rpx;
    line-height: 88rpx;
    text-align: center;
    border-radius: 999rpx;
    font-size: 30rpx;
    font-weight: 600;
    color: #fff;
    background-color: $gds-primary;

    &.is-plain {
      background-color: #fff;
      color: $gds-primary;
      border: 2rpx solid $gds-primary;
      margin-right: 20rpx;
    }
  }
}
</style>
