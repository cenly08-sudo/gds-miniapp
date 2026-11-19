<template>
  <view class="gds-yard-card" @tap="$emit('open', yard)">
    <!-- 封面 -->
    <view class="cover" :style="{ height: imgH + 'rpx' }">
      <image class="cv-img" :src="cover" mode="aspectFill" lazy-load />
      <!-- 图集数量 -->
      <view class="cv-count">
        <text class="ico">▦</text>
        <text>{{ yard.images ? yard.images.length : 1 }}图</text>
      </view>
      <!-- 房主身份角标 -->
      <view class="cv-badge" :style="{ backgroundColor: ownerColor }">{{ yard.ownerType || '院主' }}</view>
      <!-- 不可订状态 -->
      <view v-if="yard.available === false" class="cv-sold">已订满</view>
    </view>

    <!-- 文案 -->
    <view class="body">
      <text class="name gds-ellipsis">{{ yard.name }}</text>
      <text class="sub gds-ellipsis">{{ yard.city }} · {{ yard.area }}㎡</text>

      <view v-if="tags.length" class="tags">
        <text v-for="t in tags" :key="t" class="tag">{{ t }}</text>
      </view>

      <view class="foot">
        <view class="price">
          <text class="num">¥{{ formatPrice(yard.priceWeek) }}</text>
          <text class="unit">/周起</text>
        </view>
        <view class="like" @tap.stop="onLike">
          <text :class="['heart', { on: yard.liked }]">{{ yard.liked ? '♥' : '♡' }}</text>
          <text class="lc">{{ formatCount(yard.likeCount || 0) }}</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue'
import { formatCount, formatPrice } from '@/utils/format'

const props = defineProps({
  yard: { type: Object, required: true },
  imgH: { type: Number, default: 320 },
})

const emit = defineEmits(['open', 'like'])

const cover = computed(() => props.yard.cover || (props.yard.images && props.yard.images[0]) || '')
const tags = computed(() => (props.yard.tags || []).slice(0, 2))

const OWNER_COLORS = {
  博主: '#c8a15a',
  房主: '#2e6b4f',
  园主: '#4caf7d',
  书院: '#8a6d4b',
  院主: '#2e6b4f',
}
const ownerColor = computed(() => OWNER_COLORS[props.yard.ownerType] || '#2e6b4f')

function onLike() {
  emit('like', props.yard)
}
</script>

<style lang="scss" scoped>
.gds-yard-card {
  background-color: $gds-card;
  border-radius: $gds-radius;
  overflow: hidden;
  box-shadow: $gds-shadow;

  .cover {
    position: relative;
    width: 100%;
    background-color: #efece5;

    .cv-img {
      width: 100%;
      height: 100%;
      display: block;
    }

    .cv-count {
      position: absolute;
      left: 12rpx;
      bottom: 12rpx;
      display: flex;
      align-items: center;
      padding: 4rpx 12rpx;
      border-radius: 999rpx;
      background-color: rgba(0, 0, 0, 0.4);
      color: #fff;
      font-size: 20rpx;

      .ico {
        margin-right: 6rpx;
        font-size: 18rpx;
      }
    }

    .cv-badge {
      position: absolute;
      left: 12rpx;
      top: 12rpx;
      padding: 4rpx 14rpx;
      border-radius: 999rpx;
      color: #fff;
      font-size: 20rpx;
      font-weight: 600;
    }

    .cv-sold {
      position: absolute;
      right: 12rpx;
      top: 12rpx;
      padding: 4rpx 14rpx;
      border-radius: 999rpx;
      background-color: rgba(0, 0, 0, 0.5);
      color: #fff;
      font-size: 20rpx;
    }
  }

  .body {
    padding: 16rpx 18rpx 18rpx;

    .name {
      display: block;
      font-size: 28rpx;
      font-weight: 600;
      color: $gds-text;
    }

    .sub {
      display: block;
      font-size: 20rpx;
      color: $gds-text-light;
      margin: 6rpx 0 12rpx;
    }

    .tags {
      display: flex;
      flex-wrap: wrap;
      margin-bottom: 12rpx;

      .tag {
        font-size: 18rpx;
        color: $gds-primary;
        background-color: $gds-primary-light;
        border-radius: 6rpx;
        padding: 3rpx 10rpx;
        margin: 0 10rpx 6rpx 0;
      }
    }

    .foot {
      display: flex;
      align-items: baseline;
      justify-content: space-between;

      .price {
        display: flex;
        align-items: baseline;

        .num {
          font-size: 30rpx;
          font-weight: 700;
          color: $gds-danger;
        }

        .unit {
          font-size: 18rpx;
          color: $gds-text-light;
          margin-left: 6rpx;
        }
      }

      .like {
        display: flex;
        align-items: center;

        .heart {
          font-size: 28rpx;
          color: $gds-text-light;

          &.on {
            color: $gds-danger;
          }
        }

        .lc {
          font-size: 20rpx;
          color: $gds-text-light;
          margin-left: 4rpx;
        }
      }
    }
  }
}
</style>
