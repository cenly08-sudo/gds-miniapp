<template>
  <view class="gds-page search">
    <view class="topbar">
      <view class="search-box">
        <text class="ico">🔍</text>
        <input
          v-model="keyword"
          class="input"
          type="text"
          placeholder="搜食材 / 院子 / 帖子"
          placeholder-class="ph"
          confirm-type="search"
          @confirm="doSearch"
        />
        <text v-if="keyword" class="clear" @tap="clearKeyword">✕</text>
      </view>
      <text class="go" @tap="doSearch">搜索</text>
    </view>

    <view class="tabs">
      <view
        v-for="t in TABS"
        :key="t.key"
        class="tab"
        :class="{ active: tab === t.key }"
        @tap="tab = t.key"
      >{{ t.name }}</view>
    </view>

    <view v-if="searched" class="result">
      <!-- 综合 -->
      <block v-if="tab === 'all'">
        <view v-if="r.posts.length" class="sec">
          <text class="sec-t">帖子（{{ r.posts.length }}）</text>
          <gds-post-card
            v-for="p in r.posts.slice(0, 3)"
            :key="p.id"
            :post="p"
            mode="list"
            @open="goPost"
          />
          <text v-if="r.posts.length > 3" class="more" @tap="tab = 'post'">查看全部帖子 ›</text>
        </view>
        <view v-if="r.yards.length" class="sec">
          <text class="sec-t">院子（{{ r.yards.length }}）</text>
          <view v-for="y in r.yards.slice(0, 3)" :key="y.id" class="yrow" @tap="goYard(y)">
            <image class="yc" :src="y.images && y.images[0]" mode="aspectFill" />
            <view class="yi">
              <text class="yn gds-ellipsis">{{ y.name }}</text>
              <text class="ymeta">{{ y.city }} · ⭐ {{ y.rating }}</text>
            </view>
          </view>
          <text v-if="r.yards.length > 3" class="more" @tap="tab = 'yard'">查看全部院子 ›</text>
        </view>
        <view v-if="r.foods.length" class="sec">
          <text class="sec-t">商品（{{ r.foods.length }}）</text>
          <view v-for="f in r.foods.slice(0, 3)" :key="f.id" class="frow" @tap="goFood(f)">
            <image class="fc" :src="f.images && f.images[0]" mode="aspectFill" />
            <view class="fi">
              <text class="fn gds-ellipsis">{{ f.name }}</text>
              <text class="fprice">¥{{ $fmt.formatPrice(f.price) }}</text>
            </view>
          </view>
          <text v-if="r.foods.length > 3" class="more" @tap="tab = 'food'">查看全部商品 ›</text>
        </view>
      </block>

      <!-- 帖子 -->
      <block v-else-if="tab === 'post'">
        <gds-post-card
          v-for="p in r.posts"
          :key="p.id"
          :post="p"
          mode="list"
          @open="goPost"
        />
      </block>

      <!-- 院子 -->
      <block v-else-if="tab === 'yard'">
        <view v-for="y in r.yards" :key="y.id" class="yrow" @tap="goYard(y)">
          <image class="yc" :src="y.images && y.images[0]" mode="aspectFill" />
          <view class="yi">
            <text class="yn gds-ellipsis">{{ y.name }}</text>
            <text class="ymeta">{{ y.city }} · ⭐ {{ y.rating }}</text>
          </view>
        </view>
      </block>

      <!-- 商品 -->
      <block v-else>
        <view v-for="f in r.foods" :key="f.id" class="frow" @tap="goFood(f)">
          <image class="fc" :src="f.images && f.images[0]" mode="aspectFill" />
          <view class="fi">
            <text class="fn gds-ellipsis">{{ f.name }}</text>
            <text class="fprice">¥{{ $fmt.formatPrice(f.price) }}</text>
          </view>
        </view>
      </block>

      <gds-empty
        v-if="!loading && !total"
        icon="🔍"
        text="没有找到相关内容，换个词试试"
      />
    </view>

    <view v-else class="hint">
      <text class="h-ico">🌾</text>
      <text class="h-txt">输入关键词，跨「帖子 / 院子 / 商品」一键搜索</text>
    </view>
  </view>
</template>

<script setup>
import { ref, reactive, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { globalSearch } from '@/api/search'
import { track } from '@/utils/track'

const TABS = [
  { key: 'all', name: '综合' },
  { key: 'post', name: '帖子' },
  { key: 'yard', name: '院子' },
  { key: 'food', name: '商品' },
]

const keyword = ref('')
const tab = ref('all')
const loading = ref(false)
const searched = ref(false)
const r = reactive({ posts: [], yards: [], foods: [] })

const total = computed(() => r.posts.length + r.yards.length + r.foods.length)

async function doSearch() {
  const kw = keyword.value.trim()
  if (!kw) {
    uni.showToast({ title: '请输入关键词', icon: 'none' })
    return
  }
  loading.value = true
  searched.value = true
  try {
    const res = await globalSearch({ keyword: kw })
    r.posts = res.posts || []
    r.yards = res.yards || []
    r.foods = res.foods || []
    track('search', { keyword: kw, hits: total.value })
  } catch (e) {
    uni.showToast({ title: '搜索失败，请重试', icon: 'none' })
  } finally {
    loading.value = false
  }
}

function clearKeyword() {
  keyword.value = ''
  searched.value = false
  r.posts = []
  r.yards = []
  r.foods = []
}

const goPost = (p) => uni.navigateTo({ url: `/pages/post-detail/post-detail?id=${p.id}` })
const goYard = (y) => uni.navigateTo({ url: `/pages/yard/immersive/yard-immersive?id=${y.id}` })
const goFood = (f) => uni.navigateTo({ url: `/pages/food/detail/food-detail?id=${f.id}` })

// 支持外部入口带参：?tab=yard&kw=书院（如小院页搜索栏跳转）
onLoad((opt) => {
  if (opt && opt.tab && TABS.some((t) => t.key === opt.tab)) tab.value = opt.tab
  if (opt && opt.kw) {
    keyword.value = decodeURIComponent(opt.kw)
    doSearch()
  }
})
</script>

<style lang="scss" scoped>
.search {
  min-height: 100vh;
  background-color: $gds-bg;
  padding-bottom: 40rpx;
}

.topbar {
  display: flex;
  align-items: center;
  padding: 16rpx 28rpx;
  background-color: $gds-card;

  .search-box {
    flex: 1;
    height: 72rpx;
    border-radius: 999rpx;
    background-color: #f4f2ed;
    display: flex;
    align-items: center;
    padding: 0 24rpx;

    .ico { font-size: 26rpx; margin-right: 12rpx; }
    .input { flex: 1; font-size: 26rpx; color: $gds-text; }
    .ph { color: $gds-text-light; }
    .clear { font-size: 24rpx; color: $gds-text-light; padding: 0 8rpx; }
  }

  .go {
    font-size: 28rpx;
    color: $gds-primary;
    font-weight: 600;
    margin-left: 18rpx;
  }
}

.tabs {
  display: flex;
  padding: 16rpx 28rpx;
  background-color: $gds-card;
  border-bottom: 1rpx solid $gds-border;

  .tab {
    font-size: 28rpx;
    color: $gds-text-light;
    margin-right: 40rpx;
    padding-bottom: 8rpx;

    &.active {
      color: $gds-primary;
      font-weight: 600;
      border-bottom: 4rpx solid $gds-primary;
    }
  }
}

.result {
  padding: 20rpx 28rpx 0;
}

.sec {
  margin-bottom: 28rpx;

  .sec-t {
    display: block;
    font-size: 26rpx;
    font-weight: 600;
    color: $gds-text;
    margin-bottom: 12rpx;
  }
  .more {
    display: block;
    text-align: right;
    font-size: 22rpx;
    color: $gds-primary;
    padding: 14rpx 0;
  }
}

.yrow, .frow {
  display: flex;
  align-items: center;
  background-color: $gds-card;
  border-radius: $gds-radius;
  padding: 18rpx;
  margin-bottom: 16rpx;
  box-shadow: $gds-shadow;

  .yc, .fc {
    width: 120rpx;
    height: 120rpx;
    border-radius: $gds-radius-sm;
    background-color: #efece5;
    flex-shrink: 0;
    margin-right: 20rpx;
  }

  .yi, .fi {
    flex: 1;
    min-width: 0;

    .yn, .fn {
      display: block;
      font-size: 28rpx;
      font-weight: 600;
      color: $gds-text;
    }
    .ymeta { font-size: 22rpx; color: $gds-text-light; margin-top: 10rpx; }
    .fprice { font-size: 28rpx; color: $gds-danger; font-weight: 700; margin-top: 10rpx; }
  }
}

.hint {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 140rpx 60rpx;

  .h-ico { font-size: 90rpx; margin-bottom: 24rpx; }
  .h-txt { font-size: 26rpx; color: $gds-text-light; text-align: center; }
}
</style>
