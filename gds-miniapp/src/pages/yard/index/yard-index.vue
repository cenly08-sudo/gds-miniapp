<template>
  <view class="gds-page yard-index">
    <gds-navbar fixed :solid="navSolid" title="耕读小院">
      <view class="search" @tap="onSearch">
        <text class="ico">🔍</text>
        <text class="ph">搜院子 / 书院 / 城市</text>
      </view>
    </gds-navbar>

    <view class="filter" :style="{ top: appStore.navTotalHeight + 'px' }">
      <scroll-view scroll-x class="types" :show-scrollbar="false">
        <view
          v-for="t in YARD_TYPES"
          :key="t.key"
          class="type"
          :class="{ active: type === t.key }"
          @tap="onType(t.key)"
        >
          {{ t.name }}
        </view>
      </scroll-view>
      <view class="sort" @tap="onToggleSort">
        <text>{{ currentSort.name }}</text>
        <text class="arr">▾</text>
      </view>
    </view>

    <view class="list" :style="{ marginTop: filterH + 'px' }">
      <view v-if="list.length" class="waterfall">
        <view class="col">
          <gds-yard-card
            v-for="(y, i) in leftList"
            :key="y.id"
            :yard="y"
            :img-h="heights[i % heights.length]"
            class="wf-item"
            @tap="goImmersive"
            @like="onLike"
          />
        </view>
        <view class="col">
          <gds-yard-card
            v-for="(y, i) in rightList"
            :key="y.id"
            :yard="y"
            :img-h="heights[(i + 1) % heights.length]"
            class="wf-item"
            @tap="goImmersive"
            @like="onLike"
          />
        </view>
      </view>
      <gds-empty
        v-else-if="!loading"
        icon="🏡"
        text="没有符合条件的院子"
        btn-text="查看全部"
        @action="reset"
      />
      <view v-if="loading" class="loading">加载中…</view>
      <view v-else-if="!hasMore && list.length" class="nomore">— 没有更多了 —</view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad, onShow, onPageScroll, onPullDownRefresh, onReachBottom, onShareAppMessage } from '@dcloudio/uni-app'
import { useAppStore } from '@/store/app'
import { getYards, toggleLike } from '@/api/yard'
import { YARD_TYPES } from '@/constants'

const appStore = useAppStore()

const navSolid = ref(false)
const type = ref('all')
const sort = ref('default')
const currentSort = computed(() => SORTS.find((s) => s.key === sort.value) || SORTS[0])
const SORTS = [
  { key: 'default', name: '综合' },
  { key: 'rating', name: '好评优先' },
  { key: 'booked', name: '热门优先' },
]

const list = ref([])
const page = ref(1)
const pageSize = 12
const hasMore = ref(true)
const loading = ref(false)
const filterH = ref(96)

// 瀑布流双列高度扰动，制造错落感
const heights = [300, 360, 280, 340, 320]

const leftList = computed(() => list.value.filter((_, i) => i % 2 === 0))
const rightList = computed(() => list.value.filter((_, i) => i % 2 === 1))

async function load(reset = false) {
  if (loading.value) return
  loading.value = true
  if (reset) {
    page.value = 1
    hasMore.value = true
  }
  try {
    const res = await getYards({ type: type.value, sort: sort.value, page: page.value, pageSize })
    const rows = (res && res.list) || []
    if (reset) list.value = rows
    else list.value = list.value.concat(rows)
    hasMore.value = !!res.hasMore
    if (res.hasMore) page.value += 1
  } catch (e) {
    uni.showToast({ title: '加载失败', icon: 'none' })
  } finally {
    loading.value = false
    uni.stopPullDownRefresh()
  }
}

function onType(key) {
  if (type.value === key) return
  type.value = key
  load(true)
}

function onToggleSort() {
  const idx = SORTS.findIndex((s) => s.key === sort.value)
  sort.value = SORTS[(idx + 1) % SORTS.length].key
  load(true)
}

function reset() {
  type.value = 'all'
  sort.value = 'default'
  load(true)
}

function goImmersive(y) {
  uni.navigateTo({ url: `/pages/yard/immersive/yard-immersive?id=${y.id}` })
}

async function onLike(y) {
  try {
    const res = await toggleLike(y.id)
    const target = list.value.find((x) => x.id === y.id)
    if (target) {
      target.liked = res.liked
      target.likeCount = res.likes
    }
  } catch (e) {
    uni.showToast({ title: '操作失败', icon: 'none' })
  }
}

function onSearch() {
  uni.showToast({ title: '搜索即将上线', icon: 'none' })
}

onLoad(() => {
  appStore.initSystemInfo()
  load(true)
})

onShow(() => {})

onPageScroll((e) => {
  navSolid.value = e.scrollTop > 40
})

onPullDownRefresh(() => load(true))

onReachBottom(() => {
  if (hasMore.value && !loading.value) load(false)
})

onShareAppMessage(() => ({
  title: '耕读小院 · 乡村院子 / 书院 / 城市别墅，周月年预定',
  path: '/pages/yard/index/yard-index',
}))

onShareTimeline(() => ({
  title: '耕读小院 · 周月年预定',
}))
</script>

<style lang="scss" scoped>
.yard-index {
  min-height: 100vh;
  background-color: $gds-bg;
}

.search {
  display: flex;
  align-items: center;
  height: 64rpx;
  margin: 0 28rpx;
  padding: 0 24rpx;
  border-radius: 999rpx;
  background-color: rgba(255, 255, 255, 0.9);

  .ico {
    font-size: 26rpx;
    margin-right: 12rpx;
  }

  .ph {
    font-size: 25rpx;
    color: $gds-text-light;
  }
}

.filter {
  position: sticky;
  z-index: 20;
  display: flex;
  align-items: center;
  height: 96rpx;
  padding: 0 28rpx;
  background-color: $gds-bg;

  .types {
    flex: 1;
    white-space: nowrap;

    .type {
      display: inline-block;
      padding: 12rpx 26rpx;
      margin-right: 14rpx;
      border-radius: 999rpx;
      background-color: $gds-card;
      color: $gds-text-sub;
      font-size: 25rpx;

      &.active {
        background-color: $gds-primary;
        color: #fff;
        font-weight: 600;
      }
    }
  }

  .sort {
    display: flex;
    align-items: center;
    margin-left: 12rpx;
    font-size: 25rpx;
    color: $gds-text-sub;

    .arr {
      margin-left: 6rpx;
      font-size: 20rpx;
    }
  }
}

.list {
  padding: 0 28rpx 40rpx;

  .waterfall {
    display: flex;
    justify-content: space-between;

    .col {
      width: 48.5%;
    }

    .wf-item {
      margin-bottom: 22rpx;
    }
  }

  .loading,
  .nomore {
    text-align: center;
    font-size: 22rpx;
    color: $gds-text-light;
    padding: 30rpx 0;
  }
}
</style>
