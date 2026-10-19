<template>
  <view class="gds-page fav">
    <gds-navbar fixed :solid="true" title="我的收藏" />

    <view class="content" :style="{ marginTop: appStore.navTotalHeight + 'px' }">
      <!-- 类型筛选 -->
      <scroll-view class="tabs" scroll-x :show-scrollbar="false">
        <view
          v-for="t in tabs"
          :key="t.key"
          class="tab"
          :class="{ active: tab === t.key }"
          @tap="switchTab(t.key)"
        >
          {{ t.name }}<text class="cnt" v-if="countOf(t.key)">{{ countOf(t.key) }}</text>
        </view>
      </scroll-view>

      <!-- 加载态 -->
      <view v-if="loading" class="state">
        <text class="s-txt">加载中…</text>
      </view>

      <!-- 空态 -->
      <view v-else-if="!currentList.length" class="state">
        <text class="s-ico">⭐</text>
        <text class="s-txt">还没有收藏内容</text>
        <view class="s-btn" @tap="goExplore">去逛逛</view>
      </view>

      <template v-else>
        <!-- 帖子 -->
        <view v-if="tab === 'post' || tab === 'all'" class="sec" v-show="data.posts.length">
          <view class="sec-title" v-if="tab === 'all'">帖子 · {{ data.posts.length }}</view>
          <view class="card post" v-for="p in data.posts" :key="p.id" @tap="goPost(p)">
            <image class="thumb" :src="p.images && p.images[0]" mode="aspectFill" />
            <view class="info">
              <text class="title">{{ p.title || '无标题' }}</text>
              <text class="sub">{{ p.authorName }} · {{ $fmt.formatDate(p.createdAt) }}</text>
              <view class="meta">
                <text>❤ {{ p.likes || 0 }}</text>
                <text>💬 {{ p.comments || 0 }}</text>
              </view>
            </view>
            <view class="unfav" @tap.stop="unfav('post', p)">取消</view>
          </view>
        </view>

        <!-- 商品 -->
        <view v-if="tab === 'food' || tab === 'all'" class="sec" v-show="data.foods.length">
          <view class="sec-title" v-if="tab === 'all'">健康食材 · {{ data.foods.length }}</view>
          <view class="card food" v-for="f in data.foods" :key="f.id" @tap="goFood(f)">
            <image class="thumb sq" :src="f.cover" mode="aspectFill" />
            <view class="info">
              <text class="title">{{ f.name }}</text>
              <text class="sub">{{ f.origin || '亳州' }} · {{ f.category || '初级农产品' }}</text>
              <text class="price">¥{{ $fmt.formatPrice(f.price) }}</text>
            </view>
            <view class="unfav" @tap.stop="unfav('food', f)">取消</view>
          </view>
        </view>

        <!-- 院子 -->
        <view v-if="tab === 'yard' || tab === 'all'" class="sec" v-show="data.yards.length">
          <view class="sec-title" v-if="tab === 'all'">耕读小院 · {{ data.yards.length }}</view>
          <view class="card yard" v-for="y in data.yards" :key="y.id" @tap="goYard(y)">
            <image class="thumb" :src="y.cover" mode="aspectFill" />
            <view class="info">
              <text class="title">{{ y.name }}</text>
              <text class="sub">{{ y.city }} · {{ (y.tags || []).slice(0, 2).join(' / ') }}</text>
              <text class="price">¥{{ $fmt.formatPrice(y.priceWeek) }}/周起</text>
            </view>
            <view class="unfav" @tap.stop="unfav('yard', y)">取消</view>
          </view>
        </view>
      </template>

      <view class="home-fab" @tap="goHome">🏠</view>
    </view>
  </view>
</template>

<script setup>
import { ref, reactive, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useAppStore } from '@/store/app'
import { getFavorites, toggleFavorite } from '@/api/favorite'

const appStore = useAppStore()

const tabs = [
  { key: 'all', name: '全部' },
  { key: 'post', name: '帖子' },
  { key: 'food', name: '食材' },
  { key: 'yard', name: '院子' },
]

const tab = ref('all')
const loading = ref(true)
const data = reactive({ posts: [], foods: [], yards: [] })

const currentList = computed(() => {
  if (tab.value === 'post') return data.posts
  if (tab.value === 'food') return data.foods
  if (tab.value === 'yard') return data.yards
  return [...data.posts, ...data.foods, ...data.yards]
})

function countOf(key) {
  if (key === 'post') return data.posts.length
  if (key === 'food') return data.foods.length
  if (key === 'yard') return data.yards.length
  return data.posts.length + data.foods.length + data.yards.length
}

async function load() {
  loading.value = true
  try {
    const res = await getFavorites('all')
    data.posts = res.posts || []
    data.foods = res.foods || []
    data.yards = res.yards || []
  } catch (e) {
    console.error('[fav] 加载失败', e)
  } finally {
    loading.value = false
  }
}

function switchTab(key) {
  tab.value = key
}

/** 取消收藏：乐观更新 + 失败回滚 */
async function unfav(type, item) {
  const bucket = type === 'post' ? data.posts : type === 'food' ? data.foods : data.yards
  const idx = bucket.findIndex((x) => x.id === item.id)
  if (idx < 0) return
  const removed = bucket.splice(idx, 1)[0]
  try {
    await toggleFavorite(type, item.id)
    uni.showToast({ title: '已取消收藏', icon: 'none' })
  } catch (e) {
    bucket.splice(idx, 0, removed)
    uni.showToast({ title: '操作失败', icon: 'none' })
  }
}

function goPost(p) {
  uni.navigateTo({ url: `/pages/post-detail/post-detail?id=${p.id}` })
}
function goFood(f) {
  uni.navigateTo({ url: `/pages/food/detail/food-detail?id=${f.id}` })
}
function goYard(y) {
  uni.navigateTo({ url: `/pages/yard/immersive/yard-immersive?id=${y.id}` })
}
function goExplore() {
  uni.switchTab({ url: '/pages/index/index' })
}
function goHome() {
  uni.switchTab({ url: '/pages/index/index' })
}

onShow(load)
</script>

<style lang="scss" scoped>
.fav {
  min-height: 100vh;
  background: #f5f3ee;
}

.content {
  padding: 0 24rpx 120rpx;
}

/* 类型 tab */
.tabs {
  white-space: nowrap;
  padding: 20rpx 0 12rpx;
}
.tab {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 10rpx 30rpx;
  margin-right: 16rpx;
  font-size: 27rpx;
  color: #6b6b62;
  background: #fff;
  border-radius: 999rpx;
  border: 1rpx solid rgba(0, 0, 0, 0.06);

  &.active {
    color: #fff;
    background: #2f6b4f;
    border-color: #2f6b4f;
  }

  .cnt {
    font-size: 22rpx;
    opacity: 0.75;
  }
}

/* 分区标题 */
.sec {
  margin-top: 20rpx;
}
.sec-title {
  font-size: 25rpx;
  color: #8a857a;
  padding: 12rpx 6rpx;
}

/* 卡片 */
.card {
  display: flex;
  align-items: center;
  gap: 20rpx;
  background: #fff;
  border-radius: 20rpx;
  padding: 20rpx;
  margin-bottom: 16rpx;
  position: relative;
}
.thumb {
  width: 150rpx;
  height: 150rpx;
  border-radius: 14rpx;
  background: #eee;
  flex: none;

  &.sq {
    width: 150rpx;
    height: 150rpx;
  }
}
.info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8rpx;

  .title {
    font-size: 29rpx;
    font-weight: 500;
    color: #2b2b26;
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }
  .sub {
    font-size: 23rpx;
    color: #8a857a;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta {
    display: flex;
    gap: 24rpx;
    font-size: 23rpx;
    color: #9c968b;
  }
  .price {
    font-size: 29rpx;
    font-weight: 600;
    color: #b5713c;
  }
}

.unfav {
  position: absolute;
  right: 20rpx;
  bottom: 20rpx;
  font-size: 23rpx;
  color: #a6a197;
  padding: 6rpx 18rpx;
  border: 1rpx solid #e2ddd2;
  border-radius: 999rpx;
}

/* 状态 */
.state {
  padding: 180rpx 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20rpx;

  .s-ico {
    font-size: 78rpx;
  }
  .s-txt {
    font-size: 27rpx;
    color: #8a857a;
  }
  .s-btn {
    margin-top: 12rpx;
    padding: 14rpx 48rpx;
    background: #2f6b4f;
    color: #fff;
    font-size: 27rpx;
    border-radius: 999rpx;
  }
}

.home-fab {
  position: fixed;
  right: 32rpx;
  bottom: 60rpx;
  width: 88rpx;
  height: 88rpx;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 6rpx 20rpx rgba(0, 0, 0, 0.12);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 38rpx;
  z-index: 10;
}
</style>
