<template>
  <view class="gds-page plaza">
    <!-- 搜索条 -->
    <view class="topbar">
      <view class="search">
        <text class="ico">🔍</text>
        <input
          v-model="keyword"
          class="input"
          type="text"
          placeholder="搜标题 / 内容"
          placeholder-class="ph"
          confirm-type="search"
          @confirm="reload"
        />
        <text v-if="keyword" class="clear" @tap="clearKeyword">✕</text>
      </view>
    </view>

    <!-- 排序 + 话题筛选 -->
    <view class="filters">
      <view class="sorts">
        <view
          v-for="s in PLAZA_SORTS"
          :key="s.key"
          class="sort"
          :class="{ active: sort === s.key }"
          @tap="onSort(s.key)"
        >
          {{ s.name }}
        </view>
      </view>
      <scroll-view scroll-x class="topics" :show-scrollbar="false">
        <view class="topics-inner">
          <view class="topic" :class="{ active: topic === 'all' }" @tap="onTopic('all')">全部</view>
          <view
            v-for="t in TOPICS"
            :key="t.key"
            class="topic"
            :class="{ active: topic === t.key }"
            @tap="onTopic(t.key)"
          >
            {{ t.name }}
          </view>
        </view>
      </scroll-view>
    </view>

    <!-- 入池规则说明 -->
    <view class="rule-bar">
      <text class="dot">📌</text>
      <text class="txt">浏览 / 点赞 / 分享 <text class="hl">任一 ≥ {{ threshold }}</text> 即自动进入广场</text>
    </view>

    <!-- 榜单入口 -->
    <view class="rank-bar" @tap="goRank">
      <text class="r-ico">🏆</text>
      <text class="r-txt">耕读榜单 · 看看本周最热内容</text>
      <text class="r-arrow">›</text>
    </view>

    <!-- 内容审核台（管理员 / 社长专属） -->
    <view v-if="userStore.can('review')" class="review-bar" @tap="goReview">
      <text class="r-ico">🛡️</text>
      <text class="r-txt">内容审核台 · 置顶 / 删除 / 加精</text>
      <text class="r-arrow">›</text>
    </view>

    <!-- 内容列表 -->
    <view class="list">
      <gds-post-card
        v-for="p in list"
        :key="p.id"
        :post="p"
        mode="list"
        @open="goDetail"
        @like="onLike"
      />
    </view>

    <gds-empty
      v-if="!loading && !list.length"
      icon="🌾"
      :text="keyword ? '没有找到相关帖子' : '广场还没有内容'"
      btn-text="去发帖"
      @action="goPostEdit"
    />

    <view v-if="list.length" class="loadmore">
      <text>{{ hasMore ? (loading ? '加载中…' : '上拉加载更多') : '— 没有更多了 —' }}</text>
    </view>

    <!-- 发帖悬浮按钮 -->
    <view class="fab" @tap="goPostEdit">
      <text class="plus">＋</text>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onShow, onPullDownRefresh, onReachBottom, onShareAppMessage } from '@dcloudio/uni-app'
import { getPosts, toggleLike as apiToggleLike } from '@/api/post'
import { TOPICS, PLAZA_SORTS, PLAZA_THRESHOLD } from '@/constants'
import { useAppStore } from '@/store/app'
import { useUserStore } from '@/store/user'
import { requireRole } from '@/utils/auth'
import { track } from '@/utils/track'

const appStore = useAppStore()
const userStore = useUserStore()

const list = ref([])
const loading = ref(false)
const hasMore = ref(true)
const page = ref(1)
const pageSize = 10
const sort = ref('hot')
const topic = ref('all')
const keyword = ref('')
const threshold = PLAZA_THRESHOLD

async function fetchList(reset = false) {
  if (loading.value) return
  if (reset) {
    page.value = 1
    hasMore.value = true
  }
  if (!hasMore.value && !reset) return

  loading.value = true
  try {
    const res = await getPosts({
      plaza: true,
      sort: sort.value,
      topic: topic.value,
      keyword: keyword.value,
      page: page.value,
      pageSize,
    })
    // 云端历史数据可能存在空记录/旧字段；先在页面边界归一化，避免子组件渲染异常导致整页白屏。
    const items = (Array.isArray(res && res.list) ? res.list : [])
      .filter((item) => item && typeof item === 'object')
      .map((item) => ({
        ...item,
        id: item.id || item._id || `post-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        title: item.title || '未命名帖子',
        content: item.content || '',
        topicKey: item.topicKey || 'gengdu',
        images: Array.isArray(item.images) ? item.images : [],
        audio: item.audio && typeof item.audio === 'object' ? item.audio : null,
        authorName: item.authorName || '耕读社成员',
        authorAvatar: item.authorAvatar || '',
        views: Number(item.views) || 0,
        likes: Number(item.likes) || 0,
        comments: Number(item.comments) || 0,
      }))
    list.value = reset ? items : list.value.concat(items)
    hasMore.value = !!res.hasMore
    if (hasMore.value) page.value += 1
  } catch (e) {
    console.warn('[gds] 广场加载失败', e)
    uni.showToast({ title: '加载失败，请下拉重试', icon: 'none' })
  } finally {
    loading.value = false
  }
}

function reload() {
  fetchList(true)
}

onShow(() => {
  // 首页搜索框带过来的关键词
  if (appStore.plazaKeyword !== '' || appStore.plazaKeyword === '') {
    if (appStore.plazaKeyword && appStore.plazaKeyword !== keyword.value) {
      keyword.value = appStore.plazaKeyword
      appStore.setPlazaKeyword('')
    }
  }
  fetchList(true)
})

onPullDownRefresh(async () => {
  await fetchList(true)
  uni.stopPullDownRefresh()
})

onReachBottom(() => {
  fetchList(false)
})

function onSort(key) {
  if (sort.value === key) return
  sort.value = key
  reload()
}

function onTopic(key) {
  if (topic.value === key) return
  topic.value = key
  reload()
}

function clearKeyword() {
  keyword.value = ''
  reload()
}

async function onLike(p) {
  if (!requireRole('interact')) return
  try {
    const res = await apiToggleLike(p.id)
    const target = list.value.find((x) => x.id === p.id)
    if (target) {
      target.liked = res.liked
      target.likes = res.likes
      track('post_like', { id: p.id })
    }
    // 点赞后如不再达门槛，实时从广场移除（体现"任一指标≥10"规则）
    if (!res.isInPlaza) {
      list.value = list.value.filter((x) => x.id !== p.id)
      uni.showToast({ title: '该帖已不满足入围门槛', icon: 'none' })
    }
  } catch (e) {
    uni.showToast({ title: '操作失败', icon: 'none' })
  }
}

const goDetail = (p) => uni.navigateTo({ url: `/pages/post-detail/post-detail?id=${p.id}` })
const goPostEdit = () => {
  if (!requireRole('post')) return
  uni.navigateTo({ url: '/pages/post-edit/post-edit' })
}

/** 内容审核台：直接进后台内容管理页（入口本身已用 userStore.can('review') 做过显隐，这里不再重复拦） */
function goReview() {
  uni.navigateTo({ url: '/pages/mgmt/posts/mgmt-posts' })
}

function goRank() {
  uni.navigateTo({ url: '/pages/rank/rank' })
}

onShareAppMessage(() => ({
  title: '耕读广场 · 优质耕读内容',
  path: '/pages/plaza/plaza',
}))
</script>

<style lang="scss" scoped>
.plaza {
  padding-bottom: 40rpx;
}

.topbar {
  padding: 16rpx 28rpx;
  background-color: $gds-card;

  .search {
    height: 72rpx;
    border-radius: 999rpx;
    background-color: #f4f2ed;
    display: flex;
    align-items: center;
    padding: 0 24rpx;

    .ico {
      font-size: 26rpx;
      margin-right: 12rpx;
    }

    .input {
      flex: 1;
      font-size: 26rpx;
      color: $gds-text;
    }

    .ph {
      color: $gds-text-light;
    }

    .clear {
      font-size: 24rpx;
      color: $gds-text-light;
      padding: 0 8rpx;
    }
  }
}

.filters {
  background-color: $gds-card;
  padding-bottom: 16rpx;

  .sorts {
    display: flex;
    align-items: center;
    padding: 0 28rpx 16rpx;

    .sort {
      font-size: 28rpx;
      color: $gds-text-light;
      margin-right: 40rpx;
      padding-bottom: 8rpx;
      position: relative;

      &.active {
        color: $gds-primary;
        font-weight: 600;

        &::after {
          content: '';
          position: absolute;
          left: 50%;
          bottom: 0;
          transform: translateX(-50%);
          width: 36rpx;
          height: 6rpx;
          border-radius: 3rpx;
          background-color: $gds-primary;
        }
      }
    }
  }

  .topics {
    white-space: nowrap;

    .topics-inner {
      display: inline-flex;
      padding: 0 28rpx;
    }

    .topic {
      padding: 10rpx 26rpx;
      margin-right: 16rpx;
      border-radius: 999rpx;
      background-color: #f4f2ed;
      font-size: 24rpx;
      color: $gds-text-light;

      &.active {
        background-color: $gds-primary;
        color: #fff;
      }
    }
  }
}

.rule-bar {
  display: flex;
  align-items: center;
  margin: 20rpx 28rpx 0;
  padding: 16rpx 22rpx;
  border-radius: 14rpx;
  background-color: $gds-accent-light;

  .dot {
    font-size: 24rpx;
    margin-right: 12rpx;
  }

  .txt {
    font-size: 22rpx;
    color: $gds-earth;

    .hl {
      color: $gds-danger;
      font-weight: 600;
    }
  }
}

.list {
  padding: 20rpx 28rpx 0;

  :deep(.gds-post-card) {
    margin-bottom: 20rpx;
  }
}

.loadmore {
  text-align: center;
  padding: 30rpx 0 60rpx;

  text {
    font-size: 22rpx;
    color: $gds-text-light;
  }
}

.fab {
  position: fixed;
  right: 36rpx;
  bottom: 60rpx;
  width: 104rpx;
  height: 104rpx;
  border-radius: 50%;
  background: linear-gradient(135deg, #2e6b4f, #3f7d5d);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 10rpx 30rpx rgba(46, 107, 79, 0.35);
  z-index: 50;

  .plus {
    color: #fff;
    font-size: 56rpx;
    line-height: 1;
  }

  &:active {
    transform: scale(0.94);
  }
}

.review-bar {
  display: flex;
  align-items: center;
  margin: 20rpx 28rpx 0;
  padding: 18rpx 22rpx;
  border-radius: 14rpx;
  background: linear-gradient(90deg, rgba(46, 107, 79, 0.12), rgba(200, 161, 90, 0.12));

  .r-ico {
    font-size: 26rpx;
    margin-right: 12rpx;
  }

  .r-txt {
    flex: 1;
    font-size: 24rpx;
    color: $gds-primary;
    font-weight: 600;
  }

  .r-arrow {
    font-size: 30rpx;
    color: $gds-primary;
  }
}

.rank-bar {
  display: flex;
  align-items: center;
  margin: 20rpx 28rpx 0;
  padding: 18rpx 22rpx;
  border-radius: 14rpx;
  background: linear-gradient(90deg, rgba(200, 161, 90, 0.16), rgba(46, 107, 79, 0.12));
  box-shadow: $gds-shadow;

  .r-ico {
    font-size: 28rpx;
    margin-right: 12rpx;
  }

  .r-txt {
    flex: 1;
    font-size: 24rpx;
    color: $gds-accent;
    font-weight: 600;
  }

  .r-arrow {
    font-size: 30rpx;
    color: $gds-accent;
  }

  &:active {
    transform: scale(0.99);
  }
}
</style>
