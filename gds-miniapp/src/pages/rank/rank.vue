<template>
  <view class="gds-page rank">
    <view class="head">
      <text class="title">🏆 耕读榜单</text>
      <text class="sub">按真实互动热度排名，下拉刷新</text>
    </view>

    <view class="tabs">
      <view
        v-for="t in TABS"
        :key="t.key"
        class="tab"
        :class="{ active: tab === t.key }"
        @tap="onTab(t.key)"
      >
        {{ t.name }}
      </view>
    </view>

    <view class="list">
      <!-- 帖子榜 -->
      <template v-if="tab === 'post'">
        <view class="row" v-for="(p, i) in currentList" :key="p.id" @tap="goPost(p)">
          <view class="rank-no" :class="rankClass(i)">{{ rankLabel(i) }}</view>
          <image class="thumb" :src="coverOf(p)" mode="aspectFill" />
          <view class="info">
            <text class="title gds-clamp-2">{{ p.title }}</text>
            <view class="meta">
              <text class="author">{{ p.authorName }}</text>
              <text class="stat">👁 {{ $fmt.formatCount(p.views) }}</text>
              <text class="stat">♥ {{ $fmt.formatCount(p.likes) }}</text>
              <text class="stat">↗ {{ $fmt.formatCount(p.shares) }}</text>
            </view>
          </view>
        </view>
      </template>

      <!-- 作者榜 -->
      <template v-else-if="tab === 'author'">
        <view class="row" v-for="(a, i) in currentList" :key="a.authorId">
          <view class="rank-no" :class="rankClass(i)">{{ rankLabel(i) }}</view>
          <image class="avatar" :src="a.authorAvatar" mode="aspectFill" />
          <view class="info">
            <view class="name-row">
              <text class="name gds-ellipsis">{{ a.authorName }}</text>
              <text class="lv" v-if="a.authorLevel">{{ a.authorLevel }}</text>
            </view>
            <view class="meta">
              <text class="stat">作品 {{ a.posts }}</text>
              <text class="stat">👍 {{ $fmt.formatCount(a.likes) }}</text>
            </view>
          </view>
        </view>
      </template>

      <!-- 院子榜 -->
      <template v-else>
        <view class="row" v-for="(y, i) in currentList" :key="y.id" @tap="goYard">
          <view class="rank-no" :class="rankClass(i)">{{ rankLabel(i) }}</view>
          <image class="thumb" :src="y.cover" mode="aspectFill" />
          <view class="info">
            <text class="title gds-ellipsis">{{ y.name }}</text>
            <view class="meta">
              <text class="author">{{ y.city }}</text>
              <text class="stat">⭐ {{ y.rating }}</text>
              <text class="stat">🔥 {{ $fmt.formatCount(y.heat) }}</text>
            </view>
          </view>
        </view>
      </template>
    </view>

    <gds-empty
      v-if="!loading && !currentList.length"
      icon="🏆"
      text="榜单暂无数据"
    />

    <view v-if="currentList.length" class="foot-note">
      热度 = 浏览 + 点赞×2 + 分享×3（帖子 / 作者）；院子按互动综合指数
    </view>
  </view>
</template>

<script setup>
import { ref, reactive, computed } from 'vue'
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import { getRankings } from '@/api/post'

const MEDALS = ['🥇', '🥈', '🥉']
const TABS = [
  { key: 'post', name: '帖子榜' },
  { key: 'author', name: '作者榜' },
  { key: 'yard', name: '院子榜' },
]

const tab = ref('post')
const loading = ref(false)
const data = reactive({ posts: [], authors: [], yards: [] })
const TAB_DATA_KEY = { post: 'posts', author: 'authors', yard: 'yards' }
const currentList = computed(() => data[TAB_DATA_KEY[tab.value]] || [])

function rankLabel(i) {
  return i < 3 ? MEDALS[i] : String(i + 1)
}
function rankClass(i) {
  return i < 3 ? 'top' + (i + 1) : 'normal'
}
function coverOf(p) {
  return (p.images && p.images[0]) || ''
}

async function load() {
  loading.value = true
  try {
    const res = await getRankings()
    data.posts = res.posts || []
    data.authors = res.authors || []
    data.yards = res.yards || []
  } catch (e) {
    uni.showToast({ title: '榜单加载失败，请重试', icon: 'none' })
  } finally {
    loading.value = false
  }
}

function onTab(key) {
  if (tab.value === key) return
  tab.value = key
}

const goPost = (p) => uni.navigateTo({ url: `/pages/post-detail/post-detail?id=${p.id}` })
const goYard = () => uni.navigateTo({ url: '/pages/yard/index/yard-index' })

onShow(() => {
  load()
})

onPullDownRefresh(async () => {
  await load()
  uni.stopPullDownRefresh()
})
</script>

<style lang="scss" scoped>
.rank {
  min-height: 100vh;
  background-color: $gds-bg;
  padding: 24rpx 28rpx 60rpx;
}

.head {
  display: flex;
  flex-direction: column;
  margin-bottom: 20rpx;

  .title {
    font-size: 38rpx;
    font-weight: 700;
    color: $gds-text;
  }

  .sub {
    font-size: 22rpx;
    color: $gds-text-light;
    margin-top: 6rpx;
  }
}

.tabs {
  display: flex;
  background-color: $gds-card;
  border-radius: $gds-radius;
  padding: 10rpx;
  margin-bottom: 24rpx;
  box-shadow: $gds-shadow;

  .tab {
    flex: 1;
    text-align: center;
    font-size: 28rpx;
    color: $gds-text-sub;
    padding: 16rpx 0;
    border-radius: $gds-radius-sm;
    transition: all 0.15s;

    &.active {
      background: linear-gradient(135deg, $gds-primary, #3f7d5d);
      color: #fff;
      font-weight: 600;
    }
  }
}

.list {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}

.row {
  display: flex;
  align-items: center;
  background-color: $gds-card;
  border-radius: $gds-radius;
  padding: 20rpx;
  box-shadow: $gds-shadow;

  &:active {
    transform: scale(0.99);
  }
}

.rank-no {
  width: 56rpx;
  flex-shrink: 0;
  text-align: center;
  font-size: 32rpx;
  font-weight: 700;
  color: $gds-text-light;

  &.top1 {
    font-size: 40rpx;
  }
  &.top2,
  &.top3 {
    font-size: 36rpx;
  }
}

.thumb {
  width: 120rpx;
  height: 120rpx;
  border-radius: $gds-radius-sm;
  background-color: #efece5;
  flex-shrink: 0;
  margin: 0 20rpx;
}

.avatar {
  width: 84rpx;
  height: 84rpx;
  border-radius: 50%;
  flex-shrink: 0;
  margin: 0 20rpx;
  background-color: #efece5;
}

.info {
  flex: 1;
  min-width: 0;

  .title {
    font-size: 28rpx;
    font-weight: 600;
    color: $gds-text;
    line-height: 1.4;
  }

  .name-row {
    display: flex;
    align-items: center;

    .name {
      font-size: 28rpx;
      font-weight: 600;
      color: $gds-text;
      max-width: 360rpx;
    }

    .lv {
      flex-shrink: 0;
      margin-left: 12rpx;
      font-size: 18rpx;
      color: $gds-accent;
      background-color: rgba(200, 161, 90, 0.12);
      padding: 2rpx 12rpx;
      border-radius: 999rpx;
    }
  }

  .meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    margin-top: 12rpx;

    .author {
      font-size: 22rpx;
      color: $gds-text-sub;
      margin-right: 16rpx;
    }

    .stat {
      font-size: 20rpx;
      color: $gds-text-light;
      margin-right: 16rpx;
    }
  }
}

.foot-note {
  text-align: center;
  font-size: 20rpx;
  color: $gds-text-light;
  margin-top: 30rpx;
  padding: 0 20rpx;
}
</style>
