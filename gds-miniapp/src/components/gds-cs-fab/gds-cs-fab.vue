<template>
  <view class="cs-fab" v-if="!onChatPage">
    <!-- 展开时的透明遮罩：点空白处收起面板 -->
    <view v-if="panelOpen" class="fab-mask" @tap="panelOpen = false" />

    <!-- 快捷面板（收起态即「侧边栏胶囊」） -->
    <view v-if="panelOpen" class="fab-panel">
      <view class="fab-act" @tap="goChat">
        <text class="fa-ico">💬</text>
        <text class="fa-txt">AI 客服{{ historyCount ? ' · ' + historyCount + '条' : '' }}</text>
      </view>
      <view class="fab-act human" @tap="goHuman">
        <text class="fa-ico">🙋</text>
        <text class="fa-txt">转人工客服</text>
      </view>
    </view>

    <!-- 悬浮主按钮：点开/收起面板；在客服页内会自动隐藏 -->
    <view class="fab-main" :class="{ open: panelOpen }" @tap="toggle">
      <text class="fm-ico">{{ panelOpen ? '✕' : '💬' }}</text>
      <text v-if="!panelOpen" class="fm-tip">客服</text>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { currentRoute } from '@/store/nav'
import { transferToHuman, getCsHistoryCount } from '@/utils/customer-service'

const panelOpen = ref(false)
const historyCount = ref(0)

// 在客服会话页内，悬浮入口自动隐藏，避免遮挡输入区
const onChatPage = computed(() => currentRoute.value === 'pages/cs/chat/cs-chat')

function toggle() {
  panelOpen.value = !panelOpen.value
  if (panelOpen.value) historyCount.value = getCsHistoryCount()
}

function goChat() {
  panelOpen.value = false
  uni.navigateTo({ url: '/pages/cs/chat/cs-chat' })
}

function goHuman() {
  panelOpen.value = false
  transferToHuman()
}
</script>

<style lang="scss" scoped>
.cs-fab {
  position: fixed;
  right: 24rpx;
  bottom: calc(140rpx + env(safe-area-inset-bottom));
  z-index: 90;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}

.fab-mask {
  position: fixed;
  inset: 0;
  z-index: 1;
}

.fab-panel {
  position: relative;
  z-index: 2;
  margin-bottom: 18rpx;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
  align-items: flex-end;
}

.fab-act {
  display: flex;
  align-items: center;
  background: #ffffff;
  border-radius: 999rpx;
  padding: 16rpx 26rpx;
  box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.14);
  font-size: 26rpx;
  color: $gds-text;

  .fa-ico {
    font-size: 30rpx;
    margin-right: 12rpx;
  }

  &.human {
    color: $gds-primary;
    font-weight: 600;
  }

  &:active {
    opacity: 0.85;
  }
}

.fab-main {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 104rpx;
  height: 104rpx;
  border-radius: 50%;
  background: linear-gradient(160deg, #2e6b4f, #3f7d5d);
  box-shadow: 0 10rpx 28rpx rgba(46, 107, 79, 0.35);
  color: #fff;

  .fm-ico {
    font-size: 44rpx;
    line-height: 1;
  }

  .fm-tip {
    position: absolute;
    bottom: -34rpx;
    font-size: 20rpx;
    color: $gds-primary;
    background: rgba(255, 255, 255, 0.9);
    padding: 2rpx 10rpx;
    border-radius: 999rpx;
    box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.12);
  }

  &.open {
    background: #c97a3a;
    box-shadow: 0 10rpx 28rpx rgba(201, 122, 58, 0.35);

    .fm-tip {
      display: none;
    }
  }

  &:active {
    opacity: 0.9;
  }
}
</style>
