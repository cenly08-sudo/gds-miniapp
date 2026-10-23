<template>
  <view class="gds-page mgg">
    <!-- 概览 -->
    <view class="hero">
      <view class="hs">
        <text class="hs-num">{{ groups.length }}</text>
        <text class="hs-lab">团期总数</text>
      </view>
      <view class="hs">
        <text class="hs-num">{{ countBy('recruiting') }}</text>
        <text class="hs-lab">招募中</text>
      </view>
      <view class="hs">
        <text class="hs-num">{{ countBy('locked') + countBy('delivering') }}</text>
        <text class="hs-lab">已成团</text>
      </view>
      <view class="hs">
        <text class="hs-num">¥{{ $fmt.formatPrice(totalAmount) }}</text>
        <text class="hs-lab">累计成交额</text>
      </view>
    </view>

    <scroll-view class="tabs" scroll-x :show-scrollbar="false">
      <view class="tabs-inner">
        <view v-for="t in tabs" :key="t.key" class="tab" :class="{ on: activeTab === t.key }" @tap="activeTab = t.key">
          {{ t.name }}
        </view>
      </view>
    </scroll-view>

    <view class="list">
      <view v-for="g in visibleGroups" :key="g.id" class="card">
        <view class="c-top">
          <text class="status" :style="{ backgroundColor: statusColor(g) }">{{ statusText(g) }}</text>
          <text class="title">{{ g.title }}</text>
        </view>
        <view class="meta">
          <text class="m">团长 {{ g.leaderName || '—' }}</text>
          <text class="m">自提点 {{ g.pickupName || '待定' }}</text>
          <text class="m">截单 {{ shortDate(g.endAt) }}</text>
        </view>
        <view class="stats">
          <text class="s">{{ g.stats && g.stats.members || 0 }} 人</text>
          <text class="s">{{ g.stats && g.stats.qty || 0 }} 件</text>
          <text class="s amount">¥{{ $fmt.formatPrice(g.stats && g.stats.amount || 0) }}</text>
        </view>
        <view class="acts">
          <text class="btn ghost" @tap="goDetail(g)">查看详情</text>
          <text
            v-if="['recruiting', 'locked'].includes(g.status)"
            class="btn danger"
            @tap="changeStatus(g, 'closed')"
          >流团退款</text>
          <text v-else-if="g.status === 'delivering'" class="btn" @tap="changeStatus(g, 'done')">标记完成</text>
        </view>
      </view>

      <gds-empty v-if="!visibleGroups.length" icon="👥" text="这个状态下暂无团期" />
    </view>

    <view class="bottom-gap" />
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad, onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import { listGroups, updateGroupStatus, setAdminMode } from '@/api/group'
import { GROUP_STATUS, GROUP_STATUS_COLOR } from '@/constants/group'

const tabs = [
  { key: 'all', name: '全部' },
  { key: 'recruiting', name: '招募中' },
  { key: 'locked', name: '已成团' },
  { key: 'delivering', name: '配送中' },
  { key: 'done', name: '已完成' },
  { key: 'closed', name: '已流团' },
]

const groups = ref([])
const activeTab = ref('all')

const visibleGroups = computed(() => {
  if (activeTab.value === 'all') return groups.value
  const merged = ['locked', 'delivering'].includes(activeTab.value) ? [activeTab.value] : [activeTab.value]
  return groups.value.filter((g) => merged.includes(g.status))
})

const totalAmount = computed(() =>
  groups.value.reduce((n, g) => n + Number((g.stats && g.stats.amount) || 0), 0)
)

function countBy(status) {
  return groups.value.filter((g) => g.status === status).length
}

function statusText(g) {
  return GROUP_STATUS[g.status] || g.status
}
function statusColor(g) {
  return GROUP_STATUS_COLOR[g.status] || GROUP_STATUS_COLOR.recruiting
}
function shortDate(ts) {
  if (!ts) return '待定'
  const d = new Date(Number(ts))
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

async function load() {
  // 后台必须以管理员口径取数（服务端同样按 openid 查 role，此处只影响演示通道）
  setAdminMode(true)
  try {
    const r = await listGroups({ limit: 100 })
    if (r && r.ok === false) {
      uni.showToast({ title: r.message || '加载失败', icon: 'none' })
      groups.value = []
      return
    }
    groups.value = r.list || []
  } catch (e) {
    uni.showToast({ title: (e && e.message) || '加载失败', icon: 'none' })
    groups.value = []
  }
}

function goDetail(g) {
  uni.navigateTo({ url: `/pages/group/group-detail?id=${g.id}` })
}

function changeStatus(g, next) {
  uni.showModal({
    title: '管理后台操作',
    content: next === 'closed'
      ? `流团会把「${g.title}」已付款的跟单全部标记退款，确定吗？`
      : `确定把「${g.title}」标记为已完成？`,
    success: async ({ confirm }) => {
      if (!confirm) return
      try {
        const res = await updateGroupStatus(g.id, next)
        if (res && res.ok === false) {
          uni.showToast({ title: res.message || '操作失败', icon: 'none' })
          return
        }
        uni.showToast({ title: '已更新', icon: 'success' })
        load()
      } catch (e) {
        uni.showToast({ title: (e && e.message) || '操作失败', icon: 'none' })
      }
    },
  })
}

onLoad(load)
onShow(load)
onPullDownRefresh(async () => {
  await load()
  uni.stopPullDownRefresh()
})
</script>

<style lang="scss" scoped>
.mgg {
  background-color: $gds-bg;
  min-height: 100vh;
}

.hero {
  display: flex;
  padding: 32rpx 20rpx;
  background: linear-gradient(135deg, #1f4a36 0%, #2e6b4f 55%, #3d7d5c 100%);
}
.hs {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.hs-num {
  font-size: 34rpx;
  font-weight: 700;
  color: #fff;
}
.hs-lab {
  margin-top: 6rpx;
  font-size: 21rpx;
  color: rgba(255, 255, 255, 0.72);
}

.tabs {
  margin-top: 20rpx;
  white-space: nowrap;
}
.tabs-inner {
  display: inline-flex;
  padding: 0 24rpx;
}
.tab {
  padding: 10rpx 26rpx;
  font-size: 24rpx;
  color: $gds-text-sub;
  background-color: #fff;
  border-radius: 100rpx;
  margin-right: 14rpx;

  &.on {
    color: #fff;
    background-color: $gds-primary;
  }
}

.list {
  padding: 20rpx 24rpx 0;
}
.card {
  padding: 24rpx;
  margin-bottom: 20rpx;
  background-color: #fff;
  border-radius: $gds-radius;
  box-shadow: $gds-shadow;
}
.c-top {
  display: flex;
  align-items: center;
}
.status {
  flex-shrink: 0;
  padding: 4rpx 14rpx;
  margin-right: 14rpx;
  font-size: 21rpx;
  color: #fff;
  border-radius: 6rpx;
}
.title {
  flex: 1;
  font-size: 28rpx;
  font-weight: 600;
  color: $gds-text;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.meta {
  display: flex;
  flex-wrap: wrap;
  margin-top: 14rpx;
}
.m {
  margin-right: 18rpx;
  font-size: 22rpx;
  color: $gds-text-sub;
}
.stats {
  display: flex;
  margin-top: 12rpx;
}
.s {
  margin-right: 20rpx;
  font-size: 23rpx;
  color: $gds-text-sub;

  &.amount {
    color: $gds-danger;
    font-weight: 600;
  }
}
.acts {
  display: flex;
  margin-top: 20rpx;
  padding-top: 18rpx;
  border-top: 2rpx solid $gds-border;
}
.btn {
  padding: 12rpx 32rpx;
  font-size: 24rpx;
  color: $gds-primary;
  background-color: $gds-primary-light;
  border-radius: 100rpx;

  &.ghost {
    margin-right: 16rpx;
  }
  &.danger {
    color: $gds-danger;
    background-color: #fdecec;
  }
}

.bottom-gap {
  height: 40rpx;
}
</style>
