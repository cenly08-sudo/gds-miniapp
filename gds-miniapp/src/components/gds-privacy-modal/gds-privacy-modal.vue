<template>
  <view v-if="show" class="gds-privacy-modal" @tap.self="onDisagree">
    <view class="modal-card" @tap.stop>
      <view class="modal-head">
        <text class="modal-title">{{ title }}</text>
      </view>
      <scroll-view scroll-y class="modal-body">
        <slot>
          <text class="modal-content">{{ content }}</text>
        </slot>
      </scroll-view>
      <view class="modal-foot">
        <view class="btn btn-disagree" @tap="onDisagree">{{ disagreeText }}</view>
        <view class="btn btn-agree" @tap="onAgree">{{ agreeText }}</view>
      </view>
    </view>
  </view>
</template>

<script setup>
defineProps({
  show: { type: Boolean, default: false },
  title: { type: String, default: '用户协议与隐私政策' },
  content: { type: String, default: '' },
  agreeText: { type: String, default: '同意并继续' },
  disagreeText: { type: String, default: '不同意' },
})
const emit = defineEmits(['agree', 'disagree'])

function onAgree() {
  emit('agree')
}
function onDisagree() {
  emit('disagree')
}
</script>

<style lang="scss" scoped>
.gds-privacy-modal {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.55);
  z-index: 200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 60rpx 40rpx;
}

.modal-card {
  width: 100%;
  max-height: 78vh;
  background: #fff;
  border-radius: 24rpx;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 10rpx 40rpx rgba(0, 0, 0, 0.2);

  .modal-head {
    padding: 32rpx 32rpx 16rpx;
    border-bottom: 1rpx solid #f0eee8;

    .modal-title {
      display: block;
      font-size: 32rpx;
      font-weight: 700;
      color: $gds-text;
      text-align: center;
    }
  }

  .modal-body {
    flex: 1;
    padding: 24rpx 32rpx;
    max-height: 56vh;
  }

  .modal-content {
    display: block;
    font-size: 26rpx;
    line-height: 1.7;
    color: $gds-text-sub;
    white-space: pre-wrap;
  }

  .modal-foot {
    display: flex;
    border-top: 1rpx solid #f0eee8;

    .btn {
      flex: 1;
      height: 100rpx;
      line-height: 100rpx;
      text-align: center;
      font-size: 30rpx;
      font-weight: 600;

      &.btn-disagree {
        color: $gds-text-sub;
        background: #f6f4ef;
        border-right: 1rpx solid #f0eee8;
      }

      &.btn-agree {
        color: #fff;
        background: $gds-primary;

        &:active {
          opacity: 0.85;
        }
      }
    }
  }
}
</style>
