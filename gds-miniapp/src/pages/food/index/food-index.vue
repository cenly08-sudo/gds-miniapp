<template>
  <view class="gds-page food-index">
    <!-- 搜索栏 -->
    <view class="search-bar">
      <view class="search-box">
        <text class="ico">🔍</text>
        <input
          class="s-input"
          v-model="keyword"
          placeholder="搜药食同源 / 供港食材"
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

    <!-- 排序 -->
    <view class="sort-bar">
      <view class="sort" :class="{ active: sort === 'default' }" @tap="switchSort('default')">综合</view>
      <view class="sort" :class="{ active: sort === 'sales' }" @tap="switchSort('sales')">销量</view>
      <view class="sort" :class="{ active: sort === 'priceAsc' || sort === 'priceDesc' }" @tap="togglePrice">
        价格
        <text class="arrow">{{ sort === 'priceAsc' ? '↑' : sort === 'priceDesc' ? '↓' : '' }}</text>
      </view>
    </view>

    <!-- 列表 -->
    <view v-if="list.length" class="grid">
      <view class="col">
        <gds-food-card
          v-for="f in list.filter((_, i) => i % 2 === 0)"
          :key="f.id"
          :food="f"
          class="cell"
          @tap="goDetail(f)"
        />
      </view>
      <view class="col">
        <gds-food-card
          v-for="f in list.filter((_, i) => i % 2 === 1)"
          :key="f.id"
          :food="f"
          class="cell"
          @tap="goDetail(f)"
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
import { onLoad, onPullDownRefresh, onReachBottom, onShareAppMessage } from '@dcloudio/uni-app'
import { FOOD_CATEGORIES } from '@/constants'
import { getFoods } from '@/api/food'
import { useCartStore } from '@/store/cart'

const categories = FOOD_CATEGORIES
const cartStore = useCartStore()
const activeCat = ref('all')
const keyword = ref('')
const sort = ref('default')
const list = ref([])
const page = ref(1)
const hasMore = ref(true)
const loading = ref(false)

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

onLoad(() => load(true))

onPullDownRefresh(() => load(true))

onReachBottom(() => {
  if (hasMore.value && !loading.value) load(false)
})

onShareAppMessage(() => ({
  title: '耕读社 · 健康食材 · 供港标准 · 药食同源',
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
