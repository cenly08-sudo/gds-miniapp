<template>
  <view class="gds-page history">
    <gds-navbar fixed :solid="true" title="浏览记录" />

    <view class="content" :style="{ marginTop: appStore.navTotalHeight + 'px' }">
      <!-- 类型筛选 -->
      <scroll-view class="tabs" scroll-x :show-scrollbar="false">
        <view
          v-for="t in HISTORY_TYPES"
          :key="t.key"
          class="tab"
          :class="{ active: tab === t.key }"
          @tap="tab = t.key"
        >
          {{ t.name }}<text v-if="countOf(t.key)" class="cnt">{{ countOf(t.key) }}</text>
        </view>
      </scroll-view>

      <!-- 空态 -->
      <gds-empty
        v-if="!loading && !groups.length"
        icon="🕘"
        :text="tab === 'all' ? '还没有浏览记录' : `还没有浏览过${tabName}`"
        sub-text="看过的帖子、食材和小院会出现在这里"
        btn-text="去逛逛"
        @action="goExplore"
      />

      <!-- 按天归档 -->
      <view v-for="g in groups" :key="g.key" class="day">
        <view class="day-hd">
          <text class="day-label">{{ g.label }}</text>
          <text class="day-cnt">{{ g.list.length }} 条</text>
        </view>

        <view v-for="it in g.list" :key="it.type + it.id" class="row" @tap="open(it)">
          <image class="thumb" :src="it.cover" mode="aspectFill" />
          <view class="info">
            <text class="title gds-ellipsis">{{ it.title || '未命名' }}</text>
            <text class="sub gds-ellipsis">{{ it.sub || typeName(it.type) }}</text>
            <text class="time">{{ fmt.formatDateTime(it.viewedAt) }}</text>
          </view>
          <text class="badge" :class="'b-' + it.type">{{ typeName(it.type) }}</text>
          <text class="del" @tap.stop="onRemove(it)">✕</text>
        </view>
      </view>

      <!-- 底部操作 -->
      <view v-if="total" class="foot">
        <text class="tip">记录仅保存在本机，最多保留 100 条</text>
        <text class="clear" @tap="onClear">清空记录</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import gdsNavbar from '@/components/gds-navbar/gds-navbar.vue'
import gdsEmpty from '@/components/gds-empty/gds-empty.vue'
import { useAppStore } from '@/store/app'
import * as fmt from '@/utils/format'
import {
  HISTORY_TYPES,
  getHistory,
  groupHistoryByDate,
  removeHistory,
  clearHistory,
} from '@/utils/history'

const appStore = useAppStore()
const loading = ref(true)
const tab = ref('all')
const list = ref([])

const filtered = computed(() =>
  tab.value === 'all' ? list.value : list.value.filter((x) => x.type === tab.value),
)
const groups = computed(() => groupHistoryByDate(filtered.value))
const total = computed(() => list.value.length)
const tabName = computed(() => (HISTORY_TYPES.find((t) => t.key === tab.value) || {}).name || '')

/** 计数用全量数据算，避免跟着筛选变化导致数字跳动 */
const countOf = (key) =>
  key === 'all' ? list.value.length : list.value.filter((x) => x.type === key).length

const typeName = (t) => (HISTORY_TYPES.find((x) => x.key === t) || {}).name || '内容'

function load() {
  loading.value = true
  try {
    list.value = getHistory()
  } catch (e) {
    console.warn('[gds] 浏览记录读取失败', e)
    list.value = []
  }
  loading.value = false
}

function open(it) {
  if (!it.url) return
  uni.navigateTo({ url: it.url })
}

function onRemove(it) {
  list.value = removeHistory(it.type, it.id)
  uni.showToast({ title: '已移除', icon: 'none' })
}

function onClear() {
  uni.showModal({
    title: '清空浏览记录',
    content: '将删除本机全部浏览记录，且无法恢复。',
    confirmColor: '#d9534f',
    success: ({ confirm }) => {
      if (!confirm) return
      list.value = clearHistory()
      uni.showToast({ title: '已清空', icon: 'none' })
    },
  })
}

const goExplore = () => uni.switchTab({ url: '/pages/plaza/plaza' })

onShow(load)
onPullDownRefresh(() => {
  load()
  uni.stopPullDownRefresh()
})
</script>

<style lang="scss" scoped>
.history {
  min-height: 100vh;
  background: $gds-bg;
}

.content {
  padding-bottom: 60rpx;
}

.tabs {
  white-space: nowrap;
  background: #fff;
  padding: 20rpx 24rpx;
  border-bottom: 2rpx solid $gds-border;

  .tab {
    display: inline-block;
    padding: 12rpx 28rpx;
    margin-right: 16rpx;
    font-size: 26rpx;
    color: $gds-text-sub;
    background: #f6f4ef;
    border-radius: 100rpx;

    &.active {
      color: #fff;
      background: $gds-primary;
    }
  }

  .cnt {
    margin-left: 8rpx;
    font-size: 22rpx;
    opacity: 0.75;
  }
}

.day {
  padding: 24rpx 24rpx 0;

  .day-hd {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: 12rpx;
  }

  .day-label {
    font-size: 26rpx;
    font-weight: 600;
    color: $gds-text;
  }

  .day-cnt {
    font-size: 22rpx;
    color: $gds-text-light;
  }
}

.row {
  position: relative;
  display: flex;
  align-items: center;
  padding: 20rpx;
  margin-bottom: 16rpx;
  background: #fff;
  border-radius: $gds-radius;
  box-shadow: $gds-shadow;

  .thumb {
    width: 116rpx;
    height: 116rpx;
    flex-shrink: 0;
    border-radius: $gds-radius-sm;
    background: #f0eee8;
  }

  .info {
    flex: 1;
    min-width: 0;
    margin-left: 20rpx;
    display: flex;
    flex-direction: column;
    gap: 4rpx;
  }

  .title {
    font-size: 28rpx;
    color: $gds-text;
    line-height: 1.4;
  }

  .sub {
    font-size: 23rpx;
    color: $gds-text-sub;
  }

  .time {
    font-size: 21rpx;
    color: $gds-text-light;
  }

  .badge {
    flex-shrink: 0;
    margin-left: 12rpx;
    padding: 4rpx 14rpx;
    font-size: 20rpx;
    border-radius: 100rpx;

    &.b-post {
      color: $gds-primary;
      background: $gds-primary-light;
    }
    &.b-food {
      color: $gds-earth;
      background: $gds-earth-light;
    }
    &.b-yard {
      color: #8a6d4b;
      background: $gds-accent-light;
    }
  }

  .del {
    position: absolute;
    top: 12rpx;
    right: 16rpx;
    width: 40rpx;
    height: 40rpx;
    line-height: 40rpx;
    text-align: center;
    font-size: 24rpx;
    color: $gds-text-light;
  }
}

.foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 32rpx 40rpx;

  .tip {
    font-size: 22rpx;
    color: $gds-text-light;
  }

  .clear {
    font-size: 24rpx;
    color: $gds-danger;
  }
}
</style>
