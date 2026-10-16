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

    <!-- 上架院子（管理员 / 社长专属） -->
    <view v-if="userStore.can('manageYard')" class="mgmt-bar" @tap="goMgmt">
      <text class="m-ico">＋</text>
      <text class="m-txt">上架院子（管理员 / 社长）</text>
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
            @open="goImmersive"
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
            @open="goImmersive"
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

    <!-- 回首页 -->
    <view class="home-fab" @tap="goHome">🏠</view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad, onShow, onPageScroll, onPullDownRefresh, onReachBottom, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app'
import { useAppStore } from '@/store/app'
import { useUserStore } from '@/store/user'
import { getYards, toggleLike } from '@/api/yard'
import { YARD_TYPES } from '@/constants'
import { requireRole } from '@/utils/auth'

const appStore = useAppStore()
const userStore = useUserStore()

const navSolid = ref(false)
const type = ref('all')
const sort = ref('default')
const SORTS = [
  { key: 'default', name: '综合' },
  { key: 'rating', name: '好评优先' },
  { key: 'booked', name: '热门优先' },
]
const currentSort = computed(() => SORTS.find((s) => s.key === sort.value) || SORTS[0])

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

function goMgmt() {
  uni.navigateTo({
    url: `/pages/module-placeholder/module-placeholder?module=mgmt&name=${encodeURIComponent('上架院子')}`,
  })
}

async function onLike(y) {
  if (!requireRole('interact')) return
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
  uni.navigateTo({ url: '/pages/search/search?tab=yard' })
}

function goHome() {
  uni.switchTab({ url: '/pages/index/index' })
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
      color: $gds-text-light;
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
    color: $gds-text-light;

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

.home-fab {
  position: fixed;
  right: 30rpx;
  bottom: 140rpx;
  z-index: 60;
  width: 84rpx;
  height: 84rpx;
  border-radius: 50%;
  background-color: rgba(255, 255, 255, 0.92);
  box-shadow: 0 6rpx 20rpx rgba(0, 0, 0, 0.16);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 40rpx;
  border: 1rpx solid #f0eee8;

  &:active {
    transform: scale(0.94);
  }
}

.mgmt-bar {
  display: flex;
  align-items: center;
  margin: 16rpx 28rpx 0;
  padding: 20rpx 24rpx;
  border-radius: 16rpx;
  background: linear-gradient(90deg, rgba(46, 107, 79, 0.12), rgba(200, 161, 90, 0.12));

  .m-ico {
    width: 44rpx;
    height: 44rpx;
    line-height: 44rpx;
    text-align: center;
    border-radius: 50%;
    background-color: $gds-primary;
    color: #fff;
    font-size: 32rpx;
    margin-right: 16rpx;
  }

  .m-txt {
    font-size: 25rpx;
    color: $gds-primary;
    font-weight: 600;
  }
}
</style>
