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
          <view v-if="backVisible" class="back" @tap="goBack">
            <!-- 页面栈 > 1 显示返回；从分享/扫码直接进来时显示「回首页」 -->
            <text class="ico" :class="{ 'ico-home': !canGoBack }">{{ canGoBack ? '‹' : '⌂' }}</text>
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
import { computed, ref, onMounted } from 'vue'
import { useAppStore } from '@/store/app'
import { isTabPage } from '@/utils/tab'

const props = defineProps({
  title: { type: String, default: '' },
  /**
   * 是否显示左侧「返回 / 回首页」按钮。
   * 不传＝自动：当前页不是 tabBar 页就显示（navigationStyle: custom 的页面
   * 会隐藏微信原生返回箭头，必须靠这个按钮才能退出，否则用户会卡死在页面里）。
   * 显式传 true / false 可覆盖自动判断。
   * ⚠️ 故意不写 type: Boolean —— Vue 会把缺省的 Boolean prop 兜成 false，
   *    这样就分不清「没传」和「显式关掉」了。
   */
  showBack: { default: undefined },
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

/** 自动模式下：当前页是否非 tabBar 页 */
const autoBack = ref(false)
/** 页面栈是否可退（决定显示「‹ 返回」还是「⌂ 回首页」） */
const canGoBack = ref(false)

onMounted(() => {
  const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : []
  canGoBack.value = pages.length > 1
  const raw = pages.length ? pages[pages.length - 1].route || '' : ''
  const route = raw.startsWith('/') ? raw : '/' + raw
  autoBack.value = !!raw && !isTabPage(route)
})

const backVisible = computed(() =>
  props.showBack === undefined ? autoBack.value : props.showBack,
)

function goBack() {
  const home = () => uni.switchTab({ url: '/pages/index/index' })
  if (canGoBack.value) uni.navigateBack({ delta: 1, fail: home })
  else home()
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

      /* ⌂ 字形比 ‹ 小一圈，单独调大并给个可点区域 */
      &.ico-home {
        font-size: 40rpx;
        margin-top: 0;
      }
    }
  }
}
</style>
