<template>
  <view class="gds-page">
    <view class="tabs">
      <view
        v-for="t in tabs"
        :key="t.key"
        class="tab"
        :class="{ on: cur === t.key }"
        @tap="switchTab(t.key)"
      >
        <text>{{ t.name }}</text>
      </view>
    </view>
    <view v-if="loading" class="loading">加载中…</view>
    <view v-for="p in list" :key="p.id" class="row">
      <image class="cover" :src="(p.images && p.images[0]) || ''" mode="aspectFill" />
      <view class="info">
        <text class="title">{{ p.title || '无标题' }}</text>
        <text class="meta">{{ p.authorName }} · {{ $fmt.formatDate(p.createdAt) }}</text>
        <view class="badges">
          <text class="b" :class="p.status">{{ statusName(p.status) }}</text>
          <text
            v-if="p.auditStatus && p.auditStatus !== 'pass'"
            class="b"
            :class="`au-${p.auditStatus}`"
          >机审·{{ auditName(p.auditStatus) }}</text>
          <text v-if="p.pinned" class="b pin">置顶</text>
        </view>
      </view>
      <view class="ops" v-if="canReview">
        <text v-if="p.auditStatus && p.auditStatus !== 'pass'" class="op" @tap="review(p, 'pass')">放行</text>
        <text v-if="p.auditStatus && p.auditStatus !== 'pass'" class="op warn" @tap="review(p, 'risky')">下架</text>
        <text v-if="p.status !== 'approved'" class="op" @tap="act(p, 'approve')">通过</text>
        <text v-if="p.status !== 'rejected'" class="op" @tap="act(p, 'reject')">拒绝</text>
        <text class="op" @tap="act(p, 'pin')">置顶</text>
        <text class="op danger" @tap="remove(p)">删</text>
      </view>
      <view class="ops" v-else>
        <text class="op" @tap="edit(p)">编辑</text>
      </view>
    </view>
    <gds-empty v-if="!loading && !list.length" icon="📝" text="暂无内容" />
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import request from '@/utils/request'
import { auditMeta } from '@/constants'
import { useUserStore } from '@/store/user'

const userStore = useUserStore()
// 仅管理员/社长有审核权；社员进此页只能看/编辑自己的内容
const canReview = computed(() => userStore.role === 'admin' || userStore.role === 'owner')
const isSelf = computed(() => userStore.role === 'member')

const tabs = [
  { key: 'all', name: '全部' },
  { key: 'pending', name: '待审核' },
  { key: 'approved', name: '已通过' },
  { key: 'rejected', name: '已拒绝' },
  { key: 'audit', name: '机审未过' },
]
const cur = ref('all')
const list = ref([])
const loading = ref(false)

const statusName = (s) => ({ pending: '待审核', approved: '已通过', rejected: '已拒绝' }[s] || s)
/** 机审状态名（pending 审核中 / risky 未通过 / review 待复核） */
const auditName = (s) => auditMeta(s).name

async function load() {
  loading.value = true
  try {
    let data = await request({ url: '/mgmt/posts' })
    if (isSelf.value) {
      const myId = userStore.userInfo && userStore.userInfo.id
      data = data.filter((p) => p.authorId === myId)
    }
    if (cur.value === 'audit') {
      data = data.filter((p) => p.auditStatus && p.auditStatus !== 'pass')
    } else if (cur.value !== 'all') {
      data = data.filter((p) => (p.status || 'pending') === cur.value)
    }
    list.value = data
  } catch (e) {
    uni.showToast({ title: '加载失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

/**
 * 机审复核：人工覆盖机器结论
 * 走「按内容」而不是「按 traceId」——管理员看到的是「这条内容有问题」，
 * 不该让他去记一堆 trace_id
 */
async function review(p, status) {
  try {
    await request({ url: `/security/target/post/${p.id}/review`, method: 'POST', data: { status } })
    uni.showToast({ title: status === 'pass' ? '已放行' : '已下架', icon: 'none' })
    load()
  } catch (e) {
    uni.showToast({ title: e.message || '操作失败', icon: 'none' })
  }
}

function switchTab(key) {
  cur.value = key
  load()
}

const LABEL = { approve: '通过', reject: '拒绝', pin: '置顶' }
async function act(p, type) {
  await request({ url: `/mgmt/posts/${p.id}/${type}`, method: 'POST' })
  uni.showToast({ title: '已' + LABEL[type], icon: 'none' })
  load()
}

function remove(p) {
  uni.showModal({
    title: '确认删除',
    content: p.title || '该帖子',
    success: async (r) => {
      if (r.confirm) {
        await request({ url: `/mgmt/posts/${p.id}`, method: 'DELETE' })
        uni.showToast({ title: '已删除', icon: 'none' })
        load()
      }
    },
  })
}

/**
 * 编辑帖子：复用发帖页，带 ?postId= 进入编辑态。
 *
 * 只有非审核态（已是 members 自己内容 / 后台「我的」列表）里的条目才有这个入口，
 * admin 看到的他人内容不提供编辑 —— 他的职权是审核，不是替用户改稿。
 */
function edit(p) {
  uni.navigateTo({ url: `/pages/post-edit/post-edit?postId=${p.id}` })
}

onShow(() => load())
</script>

<style lang="scss" scoped>
.tabs {
  display: flex;
  background: #fff;
  position: sticky;
  top: 0;
  z-index: 5;

  .tab {
    flex: 1;
    text-align: center;
    padding: 24rpx 0;
    font-size: 26rpx;
    color: $gds-text-light;
    border-bottom: 3rpx solid transparent;

    &.on {
      color: $gds-primary;
      font-weight: 600;
      border-bottom-color: $gds-primary;
    }
  }
}
.loading {
  text-align: center;
  padding: 40rpx 0;
  font-size: 24rpx;
  color: $gds-text-light;
}
.row {
  display: flex;
  align-items: center;
  padding: 24rpx 28rpx;
  background: $gds-card;
  border-bottom: 1rpx solid $gds-border;

  .cover {
    width: 110rpx;
    height: 110rpx;
    border-radius: 14rpx;
    flex-shrink: 0;
    background: #eee;
  }

  .info {
    flex: 1;
    margin-left: 20rpx;
    overflow: hidden;
  }

  .title {
    display: block;
    font-size: 28rpx;
    color: $gds-text;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .meta {
    display: block;
    font-size: 22rpx;
    color: $gds-text-light;
    margin-top: 8rpx;
  }

  .badges {
    margin-top: 10rpx;
  }

  .b {
    font-size: 20rpx;
    padding: 2rpx 12rpx;
    border-radius: 999rpx;
    margin-right: 10rpx;

    &.pending {
      color: #e6a23c;
      background: rgba(230, 162, 60, 0.12);
    }
    &.approved {
      color: #2e6b4f;
      background: rgba(46, 107, 79, 0.12);
    }
    &.rejected {
      color: #d9534f;
      background: rgba(217, 83, 79, 0.12);
    }
    &.pin {
      color: #c8a15a;
      background: rgba(200, 161, 90, 0.14);
    }
    /* 机审状态（与人审 status 并存，是两个独立的维度） */
    &.au-pending {
      color: #e6a23c;
      background: rgba(230, 162, 60, 0.12);
    }
    &.au-risky {
      color: #c0392b;
      background: rgba(192, 57, 43, 0.12);
    }
    &.au-review {
      color: #d97706;
      background: rgba(217, 119, 6, 0.12);
    }
  }

  .ops {
    display: flex;
    flex-direction: column;
    gap: 10rpx;
    flex-shrink: 0;
  }

  .op {
    font-size: 22rpx;
    padding: 8rpx 18rpx;
    border-radius: 999rpx;
    background: $gds-primary-light;
    color: $gds-primary;

    &.danger {
      background: rgba(217, 83, 79, 0.1);
      color: #d9534f;
    }

    &.warn {
      background: rgba(217, 119, 6, 0.12);
      color: #b45309;
    }
  }
}
</style>
