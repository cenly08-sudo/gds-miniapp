<template>
  <view class="gds-yard-action-bar" :class="{ vertical }">
    <view class="act" @tap="$emit('like')">
      <text class="ico" :class="{ on: liked }">{{ liked ? '♥' : '♡' }}</text>
      <text class="txt">{{ $fmt.formatCount(likes) }}</text>
    </view>

    <view class="act" @tap="$emit('comment')">
      <text class="ico">💬</text>
      <text class="txt">{{ $fmt.formatCount(comments) }}</text>
    </view>

    <view class="act" @tap="$emit('favorite')">
      <text class="ico star" :class="{ on: favorited }">{{ favorited ? '★' : '☆' }}</text>
      <text class="txt">{{ favorited ? '已藏' : '收藏' }}</text>
    </view>

    <view class="act" @tap="$emit('share')">
      <text class="ico">↗</text>
      <text class="txt">{{ $fmt.formatCount(shares) }}</text>
    </view>

    <view class="book-btn" @tap="$emit('book')">预定</view>
  </view>
</template>

<script setup>
defineProps({
  liked: { type: Boolean, default: false },
  likes: { type: Number, default: 0 },
  shares: { type: Number, default: 0 },
  comments: { type: Number, default: 0 },
  favorited: { type: Boolean, default: false },
  bookable: { type: Boolean, default: true },
  vertical: { type: Boolean, default: false },
})

const emit = defineEmits(['like', 'share', 'comment', 'book', 'favorite'])
</script>

<style lang="scss" scoped>
.gds-yard-action-bar {
  display: flex;
  align-items: center;

  .act {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-width: 88rpx;
    padding: 8rpx 0;

    .ico {
      font-size: 40rpx;
      line-height: 1;
      color: #fff;

      &.on {
        color: $gds-danger;
      }

      &.star.on {
        color: #f5d76e;
      }
    }

    .txt {
      font-size: 20rpx;
      color: rgba(255, 255, 255, 0.92);
      margin-top: 8rpx;
    }
  }

  .book-btn {
    margin-left: 16rpx;
    flex: 1;
    height: 76rpx;
    line-height: 76rpx;
    text-align: center;
    border-radius: 999rpx;
    background: linear-gradient(90deg, $gds-primary, $gds-primary-deep);
    color: #fff;
    font-size: 28rpx;
    font-weight: 600;
    box-shadow: 0 6rpx 18rpx rgba(46, 107, 79, 0.35);
  }

  /* 竖向（贴图右侧，小红书风格） */
  &.vertical {
    flex-direction: column;
    background-color: transparent;

    .act {
      background-color: rgba(0, 0, 0, 0.25);
      border-radius: 999rpx;
      width: 84rpx;
      height: 84rpx;
      margin-bottom: 22rpx;
      padding: 0;
    }

    .book-btn {
      margin-left: 0;
      width: 84rpx;
      height: 84rpx;
      line-height: 84rpx;
      border-radius: 50%;
      font-size: 24rpx;
      margin-top: 8rpx;
    }
  }
}
</style>
