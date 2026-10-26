<template>
  <view class="gds-food-card" @tap="$emit('open')">
    <view class="img-wrap">
      <image class="img" :src="cover" mode="aspectFill" @error="coverErr = true" />
      <view class="cert-badge">勤邦检测</view>
      <view v-if="food.isGroup" class="group-badge">团</view>
    </view>

    <view class="body">
      <text class="name">{{ food.name }}</text>

      <view class="tags">
        <text v-for="t in (food.tags || []).slice(0, 2)" :key="t" class="tag">{{ t }}</text>
      </view>

      <view class="meta">
        <view class="price">
          <text class="cur">¥{{ $fmt.formatPrice(showPrice) }}</text>
          <text v-if="food.originPrice && food.originPrice > showPrice" class="origin">
            ¥{{ $fmt.formatPrice(food.originPrice) }}
          </text>
        </view>
        <text class="sales">已售{{ $fmt.formatCount(food.sales) }}</text>
      </view>

      <view v-if="food.isGroup" class="group-tip">
        <text>团购 ¥{{ $fmt.formatPrice(food.groupPrice) }} · {{ food.groupMin }}人成团</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { pickFallback } from '@/utils/img'

const props = defineProps({
  food: { type: Object, required: true },
})

defineEmits(['open'])

// 图片加载失败兜底：CDN 图失效时回落到本地占位图，避免出现空白块
const coverErr = ref(false)
watch(() => props.food && props.food.id, () => { coverErr.value = false })

const cover = computed(() => {
  const f = props.food || {}
  if (!coverErr.value && f.images && f.images[0]) return f.images[0]
  return pickFallback(f.id || f.name || 'gds')
})

const showPrice = computed(() =>
  props.food.isGroup && props.food.groupPrice ? props.food.groupPrice : props.food.price
)
</script>

<style lang="scss" scoped>
.gds-food-card {
  width: 100%;
  background-color: $gds-card;
  border-radius: $gds-radius;
  overflow: hidden;
  box-shadow: $gds-shadow;

  .img-wrap {
    position: relative;
    width: 100%;
    height: 340rpx;
    background-color: #efece5;

    .img {
      width: 100%;
      height: 100%;
    }

    .cert-badge {
      position: absolute;
      left: 0;
      top: 16rpx;
      padding: 4rpx 14rpx;
      background-color: rgba(46, 107, 79, 0.92);
      border-radius: 0 999rpx 999rpx 0;
      color: #fff;
      font-size: 20rpx;
    }

    .group-badge {
      position: absolute;
      right: 16rpx;
      top: 16rpx;
      width: 40rpx;
      height: 40rpx;
      border-radius: 50%;
      background-color: $gds-danger;
      color: #fff;
      font-size: 24rpx;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
    }
  }

  .body {
    padding: 16rpx 18rpx 20rpx;

    .name {
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      font-size: 27rpx;
      font-weight: 600;
      color: $gds-text;
      line-height: 1.35;
      min-height: 74rpx;
    }

    .tags {
      display: flex;
      flex-wrap: wrap;
      margin-top: 12rpx;

      .tag {
        margin: 0 10rpx 6rpx 0;
        padding: 3rpx 12rpx;
        border-radius: 8rpx;
        background-color: #f3f1ea;
        color: $gds-earth;
        font-size: 19rpx;
      }
    }

    .meta {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      margin-top: 14rpx;

      .price {
        display: flex;
        align-items: baseline;

        .cur {
          font-size: 32rpx;
          font-weight: 700;
          color: $gds-danger;
        }

        .origin {
          margin-left: 10rpx;
          font-size: 21rpx;
          color: $gds-text-light;
          text-decoration: line-through;
        }
      }

      .sales {
        font-size: 20rpx;
        color: $gds-text-light;
      }
    }

    .group-tip {
      margin-top: 10rpx;
      font-size: 20rpx;
      color: $gds-danger;
    }
  }
}
</style>
