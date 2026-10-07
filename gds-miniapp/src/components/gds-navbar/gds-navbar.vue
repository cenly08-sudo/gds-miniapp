<template>
  <view>
    <!-- 占位（fixed 时用于撑开内容） -->
    <view v-if="fixed && spacer" :style="{ height: totalHeight + 'px' }" />

    <view
      class="gds-navbar"
      :class="{ 'is-fixed': fixed, 'is-solid': solid, 'is-transparent': !solid }"
      :style="fixed ? { paddingTop: statusBarHeight + 'px' } : { paddingTop: statusBarHeight + 'px' }"
    >
      <view class="bar" :style="{ height: navBarHeight + 'px' }">
        <view class="side left">
          <view v-if="showBack" class="back" @tap="goBack">
            <text class="ico">‹</text>
          </view>
        </view>
        <view class="center">
          <slot>
            <text class="title gds-ellipsis">{{ title }}</text>
          </slot>
        </view>
        <view class="side right">
          <slot name="right" />
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue'
import { useAppStore } from '@/store/app'

const props = defineProps({
  title: { type: String, default: '' },
  showBack: { type: Boolean, default: false },
  /** 实心白底 + 深色标题；false 为透明底 + 白色标题 */
  solid: { type: Boolean, default: true },
  fixed: { type: Boolean, default: false },
  /** fixed 时是否渲染占位块 */
  spacer: { type: Boolean, default: false },
})

const appStore = useAppStore()
const statusBarHeight = computed(() => appStore.statusBarHeight)
const navBarHeight = computed(() => appStore.navBarHeight)
const totalHeight = computed(() => appStore.navTotalHeight)

function goBack() {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.switchTab({ url: '/pages/index/index' })
}
</script>

<style lang="scss" scoped>
.gds-navbar {
  width: 100%;
  z-index: 90;

  &.is-fixed {
    position: fixed;
    left: 0;
    top: 0;
  }

  &.is-solid {
    background-color: #ffffff;
    box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.03);

    .title {
      color: $gds-text;
    }

    .back .ico {
      color: $gds-text;
    }
  }

  &.is-transparent {
    background-color: transparent;

    .title {
      color: #ffffff;
    }

    .back .ico {
      color: #ffffff;
    }
  }

  .bar {
    display: flex;
    align-items: center;
    padding: 0 24rpx;
  }

  .side {
    width: 120rpx;
    display: flex;
    align-items: center;

    &.right {
      justify-content: flex-end;
    }
  }

  .center {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }

  .title {
    font-size: 34rpx;
    font-weight: 600;
    max-width: 100%;
  }

  .back {
    width: 56rpx;
    height: 56rpx;
    display: flex;
    align-items: center;
    justify-content: center;

    .ico {
      font-size: 52rpx;
      line-height: 1;
      margin-top: -6rpx;
    }
  }
}
</style>
