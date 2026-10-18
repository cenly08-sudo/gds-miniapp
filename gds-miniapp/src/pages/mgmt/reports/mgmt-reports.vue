<template>
  <view class="gds-page">
    <!-- 状态筛选 -->
    <view class="tabs">
      <view
        v-for="t in statusTabs"
        :key="t.key"
        class="tab"
        :class="{ on: curStatus === t.key }"
        @tap="switchStatus(t.key)"
      >
        <text>{{ t.name }}</text>
        <text v-if="t.count" class="badge">{{ t.count }}</text>
      </view>
    </view>

    <!-- 类型筛选 -->
    <view class="types">
      <view
        v-for="t in typeTabs"
        :key="t.key"
        class="type"
        :class="{ on: curType === t.key }"
        @tap="switchType(t.key)"
      >{{ t.name }}</view>
    </view>

    <view v-if="loading" class="loading">加载中…</view>

    <view v-for="r in list" :key="r.id" class="row">
      <view class="head">
        <text class="tt" :class="`tt-${r.targetType}`">{{ typeName(r.targetType) }}</text>
        <text class="status" :style="{ color: (REPORT_STATUS[r.status] || {}).color }">{{ (REPORT_STATUS[r.status] || {}).name || r.status }}</text>
      </view>
      <view class="meta">
        <text>对象：{{ r.targetId }}</text>
        <text>举报人：{{ r.reporterId }}</text>
      </view>
      <view class="reason">
        <text class="r-tag">{{ r.reason }}</text>
        <text v-if="r.detail" class="r-detail">{{ r.detail }}</text>
      </view>
      <view class="time">{{ $fmt.formatDate(r.createdAt) }}</view>

      <view class="ops" v-if="r.status === 'pending'">
        <text class="op" @tap="handle(r, 'dismiss')">驳回</text>
        <text class="op warn" @tap="openActionSheet(r)">受理</text>
      </view>
      <view class="ops" v-else>
        <text class="op done">已{{ (REPORT_HANDLE_ACTIONS[r.handleAction] || '处理') }}</text>
      </view>
    </view>

    <gds-empty v-if="!loading && !list.length" icon="🛡️" text="暂无举报" />
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import request from '@/utils/request'
import { REPORT_STATUS, REPORT_HANDLE_ACTIONS, REPORT_TARGET_TYPES } from '@/constants'
import { useUserStore } from '@/store/user'

const userStore = useUserStore()
const canManage = computed(() => userStore.role === 'admin')

const statusTabs = [
  { key: 'all', name: '全部' },
  { key: 'pending', name: '待处理' },
  { key: 'resolved', name: '已受理' },
  { key: 'rejected', name: '已驳回' },
]
const typeTabs = [
  { key: 'all', name: '全部' },
  { key: 'post', name: '帖子' },
  { key: 'comment', name: '评论' },
  { key: 'user', name: '用户' },
]

const curStatus = ref('pending')
const curType = ref('all')
const list = ref([])
const loading = ref(false)

const typeName = (t) => ({ post: '帖子', comment: '评论', user: '用户' }[t] || t)

async function load() {
  if (!canManage.value) {
    uni.showToast({ title: '仅管理员可访问', icon: 'none' })
    return
  }
  loading.value = true
  try {
    const data = await request({ url: '/reports', data: { status: curStatus.value, type: curType.value } })
    list.value = data || []
  } catch (e) {
    uni.showToast({ title: '加载失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

function switchStatus(k) {
  curStatus.value = k
  load()
}
function switchType(k) {
  curType.value = k
  load()
}

async function handle(r, action, note) {
  try {
    const res = await request({ url: `/reports/${r.id}/handle`, method: 'POST', data: { action, note } })
    uni.showToast({ title: res.message || '已处理', icon: 'none' })
    load()
  } catch (e) {
    uni.showToast({ title: (e && e.message) || '操作失败', icon: 'none' })
  }
}

/** 受理后选择具体动作：警告 / 下架内容 / 封禁用户 */
function openActionSheet(r) {
  uni.showActionSheet({
    itemList: ['警告发布者', '下架内容（帖子）', '封禁用户'],
    success: ({ tapIndex }) => {
      const map = ['warn', 'hide', 'ban']
      const action = map[tapIndex]
      if (action === 'hide' && r.targetType !== REPORT_TARGET_TYPES.POST) {
        uni.showToast({ title: '仅帖子可下架', icon: 'none' })
        return
      }
      if (action === 'ban' && !r.targetUserId) {
        uni.showToast({ title: '该举报无关联用户', icon: 'none' })
        return
      }
      handle(r, action)
    },
  })
}

onShow(() => load())
</script>

<style lang="scss" scoped>
.gds-page {
  padding: 20rpx 24rpx 40rpx;
}

.tabs {
  display: flex;
  gap: 12rpx;
  margin-bottom: 18rpx;
}
.tab {
  flex: 1;
  text-align: center;
  padding: 18rpx 0;
  border-radius: 14rpx;
  background: #f6f4ee;
  font-size: 26rpx;
  color: $gds-text-light;

  &.on {
    background: $gds-primary;
    color: #fff;
    font-weight: 600;
  }
  .badge {
    margin-left: 8rpx;
    font-size: 20rpx;
    opacity: 0.85;
  }
}

.types {
  display: flex;
  gap: 16rpx;
  margin-bottom: 18rpx;
}
.type {
  padding: 10rpx 26rpx;
  border-radius: 999rpx;
  background: #f0eee8;
  font-size: 24rpx;
  color: $gds-text-light;

  &.on {
    background: rgba(46, 107, 79, 0.12);
    color: $gds-primary;
    font-weight: 600;
  }
}

.row {
  background: #fff;
  border-radius: 18rpx;
  padding: 24rpx;
  margin-bottom: 18rpx;
  box-shadow: 0 2rpx 10rpx rgba(0, 0, 0, 0.04);

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 14rpx;

    .tt {
      font-size: 26rpx;
      font-weight: 600;
      color: #fff;
      padding: 4rpx 16rpx;
      border-radius: 8rpx;
      background: $gds-primary;

      &.tt-comment { background: #c8a15a; }
      &.tt-user { background: #4caf7d; }
    }
    .status {
      font-size: 24rpx;
      font-weight: 600;
    }
  }

  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 24rpx;
    font-size: 23rpx;
    color: $gds-text-light;
    margin-bottom: 12rpx;
  }

  .reason {
    font-size: 26rpx;
    color: $gds-text;
    line-height: 1.6;
    margin-bottom: 10rpx;

    .r-tag {
      display: inline-block;
      padding: 4rpx 14rpx;
      border-radius: 8rpx;
      background: rgba(192, 57, 43, 0.1);
      color: #c0392b;
      font-size: 22rpx;
      margin-right: 12rpx;
    }
    .r-detail {
      color: $gds-text-light;
      font-size: 24rpx;
    }
  }

  .time {
    font-size: 21rpx;
    color: $gds-text-light;
    margin-bottom: 14rpx;
  }

  .ops {
    display: flex;
    gap: 20rpx;

    .op {
      padding: 12rpx 30rpx;
      border-radius: 999rpx;
      font-size: 25rpx;
      background: #f0eee8;
      color: $gds-text;

      &.warn {
        background: $gds-primary;
        color: #fff;
      }
      &.done {
        background: rgba(76, 175, 125, 0.12);
        color: #4caf7d;
      }
    }
  }
}

.loading {
  text-align: center;
  padding: 60rpx 0;
  color: $gds-text-light;
}
</style>
