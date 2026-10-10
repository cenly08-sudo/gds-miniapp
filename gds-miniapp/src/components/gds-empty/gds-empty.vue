<template>
  <view class="gds-empty">
    <text class="icon">{{ icon }}</text>
    <text class="text">{{ text }}</text>
    <text v-if="subText" class="sub">{{ subText }}</text>
    <view v-if="btnText" class="btn" @tap="$emit('action')">{{ btnText }}</view>
  </view>
</template>

<script setup>
defineProps({
  icon: { type: String, default: '🌾' },
  text: { type: String, default: '暂无内容' },
  subText: { type: String, default: '' },
  btnText: { type: String, default: '' },
})
defineEmits(['action'])
</script>

<style lang="scss" scoped>
.gds-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 120rpx 40rpx;

  .icon {
    font-size: 88rpx;
    margin-bottom: 24rpx;
    opacity: 0.5;
  }

  .text {
    font-size: 26rpx;
    color: $gds-text-light;
    margin-bottom: 12rpx;
  }

  .sub {
    font-size: 22rpx;
    color: #c0392b;
    background: rgba(192, 57, 43, 0.06);
    padding: 8rpx 18rpx;
    border-radius: 8rpx;
    margin-bottom: 24rpx;
    text-align: center;
    line-height: 1.5;
    max-width: 600rpx;
  }

  .btn {
    padding: 16rpx 48rpx;
    border-radius: 999rpx;
    font-size: 26rpx;
    color: $gds-primary;
    border: 2rpx solid $gds-primary;
  }
}
</style>
