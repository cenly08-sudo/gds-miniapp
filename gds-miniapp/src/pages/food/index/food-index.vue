<template>
  <view class="gds-page food-index">
    <!-- 搜索栏 -->
    <view class="search-bar">
      <view class="search-box">
        <text class="ico">🔍</text>
        <input
          class="s-input"
          v-model="keyword"
          placeholder="搜初级农产品 / 供港食材"
          confirm-type="search"
          @confirm="onSearch"
        />
      </view>
      <view class="cart-entry" @tap="goCart">
        <text class="ico">🛒</text>
        <text v-if="cartStore.totalCount" class="badge">{{ cartStore.totalCount > 99 ? '99+' : cartStore.totalCount }}</text>
      </view>
    </view>

    <!-- 分类 -->
    <scroll-view scroll-x class="cat-bar" :show-scrollbar="false">
      <view
        v-for="c in categories"
        :key="c.key"
        class="cat"
        :class="{ active: activeCat === c.key }"
        @tap="switchCat(c.key)"
      >{{ c.name }}</view>
    </scroll-view>

    <!-- 供港标准专区入口（仅供港分类显示） -->
    <view v-if="activeCat === 'gonggang' || activeCat === 'all'" class="gg-banner" @tap="goGonggang">
      <view class="gb-left">
        <text class="gb-badge">供港标准</text>
        <text class="gb-title">同线同标同质 · 六小时冷链直达</text>
        <text class="gb-sub">68 项农残检测 · 批批留样可追溯</text>
      </view>
      <view class="gb-right">
        <text class="gb-btn">了解标准 ›</text>
      </view>
    </view>

    <!-- 排序 -->
    <view class="sort-bar">
      <view class="sort" :class="{ active: sort === 'default' }" @tap="switchSort('default')">综合</view>
      <view class="sort" :class="{ active: sort === 'sales' }" @tap="switchSort('sales')">销量</view>
      <view class="sort" :class="{ active: sort === 'priceAsc' || sort === 'priceDesc' }" @tap="togglePrice">
        价格
        <text class="arrow">{{ sort === 'priceAsc' ? '↑' : sort === 'priceDesc' ? '↓' : '' }}</text>
      </view>
      <!-- 数据源标识（联调期显示：云端=真云库 / 本地演示=云端失败已降级） -->
      <text v-if="USE_CLOUD_SHOP" class="ds-tag" :class="{ local: dsSource === 'local' }">
        {{ dsSource === 'cloud' ? '☁️ 云端' : '📦 本地演示' }} {{ list.length }} 件
      </text>
    </view>

    <!-- 云端失败提示（不白屏，直接告知原因） -->
    <view v-if="dsErr" class="ds-warn">⚠️ 云端读取失败，已用本地演示数据：{{ dsErr }}</view>

    <!-- 列表 -->
    <view v-if="list.length" class="grid">
      <view class="col">
        <gds-food-card
          v-for="f in list.filter((_, i) => i % 2 === 0)"
          :key="f.id"
          :food="f"
          class="cell"
          @open="goDetail(f)"
        />
      </view>
      <view class="col">
        <gds-food-card
          v-for="f in list.filter((_, i) => i % 2 === 1)"
          :key="f.id"
          :food="f"
          class="cell"
          @open="goDetail(f)"
        />
      </view>
    </view>

    <gds-empty v-else-if="!loading" icon="🌾" text="该分类暂无商品" />

    <view v-if="loading" class="loading">加载中…</view>
    <view v-else-if="!hasMore && list.length" class="nomore">— 没有更多了 —</view>

    <!-- 回首页 -->
    <view class="home-fab" @tap="goHome">🏠</view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onLoad, onShow, onPullDownRefresh, onReachBottom, onShareAppMessage } from '@dcloudio/uni-app'
import { FOOD_CATEGORIES } from '@/constants'
import { USE_CLOUD_SHOP } from '@/env'
import { getFoods, getFoodQueryDiag } from '@/api/food'
import { useCartStore } from '@/store/cart'
import { track } from '@/utils/track'

const categories = FOOD_CATEGORIES
const cartStore = useCartStore()
const activeCat = ref('all')
const keyword = ref('')
const sort = ref('default')
const list = ref([])
const page = ref(1)
const hasMore = ref(true)
const loading = ref(false)
/** 数据源与云端错误（联调期可见，便于真机自证） */
const dsSource = ref('cloud')
const dsErr = ref('')

async function load(reset) {
  if (reset) {
    page.value = 1
    list.value = []
    hasMore.value = true
  }
  if (!hasMore.value && !reset) return
  loading.value = true
  try {
    const res = await getFoods({
      category: activeCat.value,
      keyword: keyword.value,
      sort: sort.value,
      page: page.value,
      pageSize: 20,
    })
    const arr = res.list || []
    list.value = reset ? arr : list.value.concat(arr)
    hasMore.value = !!res.hasMore
    page.value += 1
  } catch (e) {
    uni.showToast({ title: '加载失败', icon: 'none' })
  } finally {
    // 同步数据源状态（云端 / 已降级本地），供顶部标识与告警展示
    const diag = getFoodQueryDiag()
    dsSource.value = diag.source
    dsErr.value = diag.error
    loading.value = false
    uni.stopPullDownRefresh()
  }
}

function switchCat(key) {
  if (activeCat.value === key) return
  activeCat.value = key
  load(true)
}

function switchSort(key) {
  sort.value = key
  load(true)
}

function togglePrice() {
  sort.value = sort.value === 'priceAsc' ? 'priceDesc' : 'priceAsc'
  load(true)
}

function onSearch() {
  load(true)
}

function goDetail(f) {
  uni.navigateTo({ url: `/pages/food/detail/food-detail?id=${f.id}` })
}

function goCart() {
  uni.navigateTo({ url: '/pages/food/cart/food-cart' })
}

function goHome() {
  uni.switchTab({ url: '/pages/index/index' })
}

function goGonggang() {
  track('gg_banner_click', {})
  uni.navigateTo({ url: '/pages/food/gonggang/gonggang-zone' })
}

onLoad(() => load(true))

// tabBar 页面：其它页面通过 storage 中转带分类参数跳转（switchTab 不能带参）
onShow(() => {
  const pending = uni.getStorageSync('pending_food_category')
  if (pending) {
    uni.removeStorageSync('pending_food_category')
    if (pending !== activeCat.value && categories.some((c) => c.key === pending)) {
      activeCat.value = pending
      load(true)
    }
  }
})

onPullDownRefresh(() => load(true))

onReachBottom(() => {
  if (hasMore.value && !loading.value) load(false)
})

onShareAppMessage(() => ({
  title: '耕读社 · 健康食材 · 供港标准 · 初级农产品',
  path: '/pages/food/index/food-index',
}))
</script>

<style lang="scss" scoped>
.food-index {
  padding-bottom: 40rpx;
}

.search-bar {
  position: sticky;
  top: 0;
  z-index: 20;
  background-color: #fff;
  padding: 18rpx 28rpx;
  display: flex;
  align-items: center;

  .search-box {
    flex: 1;
    display: flex;
    align-items: center;
    height: 72rpx;
    border-radius: 999rpx;
    background-color: #f3f1ea;
    padding: 0 24rpx;

    .ico {
      font-size: 26rpx;
      margin-right: 10rpx;
    }

    .s-input {
      flex: 1;
      font-size: 26rpx;
      color: $gds-text;
    }
  }

  .cart-entry {
    position: relative;
    margin-left: 18rpx;
    width: 72rpx;
    height: 72rpx;
    flex-shrink: 0;
    border-radius: 999rpx;
    background-color: #f3f1ea;
    display: flex;
    align-items: center;
    justify-content: center;

    .ico {
      font-size: 36rpx;
    }

    .badge {
      position: absolute;
      top: -4rpx;
      right: -4rpx;
      min-width: 30rpx;
      height: 30rpx;
      line-height: 30rpx;
      padding: 0 6rpx;
      border-radius: 999rpx;
      background-color: #d9534f;
      color: #fff;
      font-size: 20rpx;
      text-align: center;
    }
  }
}

/* 供港标准横幅 */
.gg-banner {
  display: flex;
  align-items: center;
  margin: 16rpx 24rpx 0;
  padding: 26rpx 24rpx;
  background: linear-gradient(135deg, #1f4a36 0%, #2e6b4f 65%, #3d7d5c 100%);
  border-radius: $gds-radius;
  overflow: hidden;

  .gb-left {
    flex: 1;
    display: flex;
    flex-direction: column;
  }

  .gb-badge {
    align-self: flex-start;
    padding: 3rpx 14rpx;
    font-size: 19rpx;
    color: #2e6b4f;
    background-color: $gds-accent-light;
    border-radius: 100rpx;
    letter-spacing: 1rpx;
  }

  .gb-title {
    margin-top: 12rpx;
    font-size: 27rpx;
    font-weight: 600;
    color: #fff;
  }

  .gb-sub {
    margin-top: 8rpx;
    font-size: 21rpx;
    color: rgba(255, 255, 255, 0.78);
  }

  .gb-right {
    flex-shrink: 0;
    margin-left: 16rpx;
  }

  .gb-btn {
    padding: 12rpx 22rpx;
    font-size: 22rpx;
    color: $gds-primary-deep;
    background-color: $gds-accent-light;
    border-radius: 100rpx;
  }
}

.cat-bar {
  white-space: nowrap;
  padding: 8rpx 0 4rpx;
  background-color: #fff;

  .cat {
    display: inline-block;
    margin: 0 8rpx;
    padding: 12rpx 30rpx;
    border-radius: 999rpx;
    font-size: 26rpx;
    color: $gds-text-light;
    background-color: #f3f1ea;

    &.active {
      color: #fff;
      background-color: $gds-primary;
      font-weight: 600;
    }
  }
}

.sort-bar {
  display: flex;
  padding: 18rpx 28rpx;
  background-color: #fff;
  border-bottom: 1rpx solid #f0eee8;

  .sort {
    margin-right: 44rpx;
    font-size: 26rpx;
    color: $gds-text-light;

    &.active {
      color: $gds-primary;
      font-weight: 600;
    }

    .arrow {
      font-size: 22rpx;
    }
  }

  .ds-tag {
    margin-left: auto;
    padding: 2rpx 12rpx;
    border-radius: 999rpx;
    background-color: #eef6ef;
    color: #2f7a45;
    font-size: 20rpx;

    &.local {
      background-color: #fdf1e7;
      color: #b26a1f;
    }
  }
}

.ds-warn {
  padding: 12rpx 28rpx;
  background-color: #fdecec;
  color: #b23b3b;
  font-size: 22rpx;
  line-height: 1.5;
}

.grid {
  display: flex;
  justify-content: space-between;
  padding: 20rpx 28rpx 0;

  .col {
    width: 48.5%;
  }

  .cell {
    margin-bottom: 20rpx;
  }
}

.loading,
.nomore {
  text-align: center;
  font-size: 22rpx;
  color: $gds-text-light;
  padding: 30rpx 0;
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
</style>
