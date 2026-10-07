<template>
  <view class="gds-section-title" :class="{ 'is-inset': inset }">
    <view class="left">
      <view class="bar" />
      <text class="title">{{ title }}</text>
      <text v-if="sub" class="sub">{{ sub }}</text>
    </view>
    <view v-if="more" class="more" @tap="$emit('more')">
      <text>{{ moreText }}</text>
      <text class="arrow">›</text>
    </view>
  </view>
</template>

<script setup>
defineProps({
  title: { type: String, default: '' },
  sub: { type: String, default: '' },
  more: { type: Boolean, default: false },
  moreText: { type: String, default: '更多' },
  inset: { type: Boolean, default: true },
})
defineEmits(['more'])
</script>

<style lang="scss" scoped>
.gds-section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 32rpx 0 20rpx;

  &.is-inset {
    padding: 0 4rpx;
  }

  .left {
    display: flex;
    align-items: center;
  }

  .bar {
    width: 8rpx;
    height: 32rpx;
    border-radius: 4rpx;
    background-color: $gds-primary;
    margin-right: 16rpx;
  }

  .title {
    font-size: 34rpx;
    font-weight: 600;
    color: $gds-text;
  }

  .sub {
    font-size: 22rpx;
    color: $gds-text-light;
    margin-left: 16rpx;
  }

  .more {
    display: flex;
    align-items: center;
    font-size: 24rpx;
    color: $gds-text-sub;

    .arrow {
      margin-left: 4rpx;
    }
  }
}
</style>
