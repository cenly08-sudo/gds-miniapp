<template>
  <view class="gds-page mgl">
    <view class="tabs">
      <view v-for="t in tabs" :key="t.key" class="tab" :class="{ on: activeTab === t.key }" @tap="activeTab = t.key">
        {{ t.name }}
      </view>
    </view>

    <view class="list">
      <view v-for="l in visibleLeaders" :key="l.id" class="card">
        <view class="c-top">
          <text class="name">{{ l.nickname || '未填写' }}</text>
          <text class="status" :class="l.status">{{ statusText(l.status) }}</text>
        </view>
        <view class="row">
          <text class="lab">手机号</text>
          <text class="val">{{ l.phone }}</text>
          <text class="copy" @tap="copyPhone(l)">复制</text>
        </view>
        <view class="row">
          <text class="lab">社区</text>
          <text class="val">{{ l.area }}</text>
        </view>
        <view class="row">
          <text class="lab">地址</text>
          <text class="val">{{ l.address || '—' }}</text>
        </view>
        <view v-if="l.reason" class="row">
          <text class="lab">自述</text>
          <text class="val">{{ l.reason }}</text>
        </view>
        <view v-if="l.rejectReason" class="row">
          <text class="lab">驳回原因</text>
          <text class="val danger">{{ l.rejectReason }}</text>
        </view>
        <view class="row">
          <text class="lab">申请时间</text>
          <text class="val">{{ $fmt.formatDateTime(l.createdAt) }}</text>
        </view>

        <view v-if="l.status === 'pending'" class="acts">
          <view class="btn ghost" @tap="reject(l)">驳回</view>
          <view class="btn" @tap="approve(l)">通过并设定佣金</view>
        </view>
        <view v-else-if="l.status === 'approved'" class="acts">
          <text class="done">佣金 {{ l.commissionRate || 5 }}% · 已生成一个默认自提点</text>
        </view>
      </view>

      <gds-empty v-if="!visibleLeaders.length" icon="🧑‍🌾" :text="emptyText" sub-text="" />
    </view>

    <view class="bottom-gap" />
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad, onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import { listLeaders, auditLeader, setAdminMode } from '@/api/group'
import { LEADER_STATUS } from '@/constants/group'

const tabs = [
  { key: 'pending', name: '待审核', status: 'pending' },
  { key: 'approved', name: '已通过', status: 'approved' },
  { key: 'rejected', name: '已驳回', status: 'rejected' },
]

const leaders = ref([])
const activeTab = ref('pending')

const visibleLeaders = computed(() => {
  const t = tabs.find((x) => x.key === activeTab.value)
  return leaders.value.filter((l) => l.status === (t && t.status))
})

const emptyText = computed(() => {
  const n = { pending: '没有待审核的团长申请', approved: '还没有通过的团长', rejected: '没有驳回记录' }
  return n[activeTab.value] || '暂无数据'
})

function statusText(s) {
  return LEADER_STATUS[s] || s
}

async function load() {
  setAdminMode(true)
  try {
    const r = await listLeaders()
    if (r && r.ok === false) {
      uni.showToast({ title: r.message || '加载失败', icon: 'none' })
      leaders.value = []
      return
    }
    leaders.value = r.list || []
  } catch (e) {
    uni.showToast({ title: (e && e.message) || '加载失败', icon: 'none' })
    leaders.value = []
  }
}

function approve(l) {
  uni.showModal({
    title: '通过团长申请',
    content: `通过后将自动为「${l.nickname}」生成一个默认自提点（${l.area}自提点），佣金比例默认 5%。`,
    editable: false,
    confirmText: '通过',
    success: async ({ confirm }) => {
      if (!confirm) return
      // 佣金比例用输入框单独问一次，避免把「通过」和「改佣金」揉成一个不可控弹窗
      uni.showModal({
        title: '佣金比例',
        content: '请输入佣金比例（0-30，单位 %）',
        editable: true,
        placeholderText: '5',
        success: async (res) => {
          if (!res.confirm) return
          const rate = Number(res.content)
          if (isNaN(rate) || rate < 0 || rate > 30) {
            uni.showToast({ title: '佣金比例需在 0-30 之间', icon: 'none' })
            return
          }
          try {
            const res = await auditLeader({ leaderId: l.id, approve: true, commissionRate: rate })
            if (res && res.ok === false) {
              uni.showToast({ title: res.message || '操作失败', icon: 'none' })
              return
            }
            uni.showToast({ title: '已通过', icon: 'success' })
            load()
          } catch (e) {
            uni.showToast({ title: (e && e.message) || '操作失败', icon: 'none' })
          }
        },
      })
    },
  })
}

function reject(l) {
  uni.showModal({
    title: '驳回申请',
    content: '请填写驳回原因，申请人可见',
    editable: true,
    placeholderText: '例：该社区暂未覆盖配送',
    confirmText: '驳回',
    success: async (res) => {
      if (!res.confirm) return
      if (!String(res.content || '').trim()) {
        uni.showToast({ title: '请填写驳回原因', icon: 'none' })
        return
      }
      try {
        const r2 = await auditLeader({ leaderId: l.id, approve: false, rejectReason: res.content })
        if (r2 && r2.ok === false) {
          uni.showToast({ title: r2.message || '操作失败', icon: 'none' })
          return
        }
        uni.showToast({ title: '已驳回', icon: 'success' })
        load()
      } catch (e) {
        uni.showToast({ title: (e && e.message) || '操作失败', icon: 'none' })
      }
    },
  })
}

function copyPhone(l) {
  uni.setClipboardData({ data: l.phone || '', success: () => uni.showToast({ title: '已复制手机号', icon: 'none' }) })
}

onLoad(load)
onShow(load)
onPullDownRefresh(async () => {
  await load()
  uni.stopPullDownRefresh()
})
</script>

<style lang="scss" scoped>
.mgl {
  background-color: $gds-bg;
  min-height: 100vh;
}

.tabs {
  display: flex;
  padding: 24rpx 24rpx 0;
}
.tab {
  flex: 1;
  padding: 16rpx 0;
  text-align: center;
  font-size: 25rpx;
  color: $gds-text-sub;
  background-color: #fff;
  border-radius: 14rpx;

  & + .tab {
    margin-left: 14rpx;
  }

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
  margin-bottom: 12rpx;
}
.name {
  flex: 1;
  font-size: 30rpx;
  font-weight: 600;
  color: $gds-text;
}
.status {
  padding: 4rpx 16rpx;
  font-size: 21rpx;
  border-radius: 6rpx;
  color: $gds-earth;
  background-color: $gds-accent-light;

  &.approved {
    color: $gds-primary;
    background-color: $gds-primary-light;
  }
  &.rejected {
    color: $gds-danger;
    background-color: #fdecec;
  }
}
.row {
  display: flex;
  align-items: baseline;
  padding: 8rpx 0;
}
.lab {
  width: 130rpx;
  font-size: 23rpx;
  color: $gds-text-light;
  flex-shrink: 0;
}
.val {
  flex: 1;
  font-size: 25rpx;
  color: $gds-text-sub;
  line-height: 1.6;

  &.danger {
    color: $gds-danger;
  }
}
.copy {
  font-size: 22rpx;
  color: $gds-primary;
}
.acts {
  display: flex;
  align-items: center;
  margin-top: 22rpx;
  padding-top: 20rpx;
  border-top: 2rpx solid $gds-border;
}
.btn {
  flex: 1;
  padding: 18rpx 0;
  text-align: center;
  font-size: 26rpx;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(135deg, #2e6b4f, #3d7d5c);
  border-radius: 100rpx;

  &.ghost {
    margin-right: 16rpx;
    color: $gds-danger;
    background-color: #fdecec;
  }
}
.done {
  font-size: 23rpx;
  color: $gds-text-light;
}

.bottom-gap {
  height: 40rpx;
}
</style>
