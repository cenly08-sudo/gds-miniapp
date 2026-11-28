<template>
  <view class="gds-page points-page">
    <!-- 账户概览 -->
    <view class="head">
      <view class="h-deco" />
      <view class="h-label">我的工分</view>
      <view class="h-balance">{{ pointsStore.balance }}</view>
      <view class="h-sub">累计获得 {{ pointsStore.totalEarned }} 工分</view>
      <button class="h-checkin" :class="{ done: checkedToday }" @tap="onCheckin">
        {{ checkedToday ? '今日已签到' : '每日签到 +' + (rules.checkin && rules.checkin.amount || 5) }}
      </button>
    </view>

    <!-- 定位说明：只累积不兑换 -->
    <view class="notice">
      <text class="n-ico">🌾</text>
      <text class="n-txt">工分是耕读社的成长记录，用于留存与身份展示，</text>
      <text class="n-txt">当前仅累积，不可兑换、提现或转让。</text>
    </view>

    <!-- 赚工分途径 -->
    <view class="card ways">
      <view class="card-head"><text class="card-title">如何赚工分</text></view>
      <view class="way" v-for="w in ways" :key="w.type">
        <text class="w-ico">{{ w.icon }}</text>
        <text class="w-name">{{ w.label }}</text>
        <text class="w-amt">+{{ w.amount }}</text>
      </view>
    </view>

    <!-- 流水 -->
    <view class="card ledger">
      <view class="card-head">
        <text class="card-title">工分明细</text>
        <text class="card-more">最近 {{ pointsStore.list.length }} 条</text>
      </view>
      <view v-if="loading" class="empty">加载中…</view>
      <view v-else-if="!pointsStore.list.length" class="empty">
        <text class="e-ico">📭</text>
        <text class="e-txt">还没有工分记录，发条内容或签个到吧</text>
      </view>
      <view v-else class="list">
        <view v-for="it in pointsStore.list" :key="it._id" class="row">
          <view class="l">
            <text class="l-type">{{ it.memo || typeLabel(it.type) }}</text>
            <text class="l-time">{{ $fmt.formatDateTime(it.createdAt) }}</text>
          </view>
          <text class="r-amt">+{{ it.amount }}</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { usePointsStore } from '@/store/points'

const pointsStore = usePointsStore()
const loading = ref(true)
const rules = computed(() => pointsStore.rules || {})

const ways = computed(() => [
  { type: 'checkin', icon: '📅', label: '每日签到', amount: (rules.value.checkin && rules.value.checkin.amount) || 5 },
  { type: 'post', icon: '✍️', label: '发布内容', amount: (rules.value.post && rules.value.post.amount) || 10 },
  { type: 'comment', icon: '💬', label: '发表评论', amount: (rules.value.comment && rules.value.comment.amount) || 2 },
])

/** 今天是否已签到：看流水里有没有 checkin 且时间是今天 */
const checkedToday = computed(() => {
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  return (pointsStore.list || []).some((it) => {
    if (it.type !== 'checkin' || !it.createdAt) return false
    const d = new Date(it.createdAt)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    return key === today
  })
})

function typeLabel(type) {
  return { checkin: '签到', post: '发布内容', comment: '发表评论', YARD_BOOK: '预定小院' }[type] || '工分'
}

onShow(async () => {
  loading.value = true
  await pointsStore.refresh(50)
  loading.value = false
})

async function onCheckin() {
  if (checkedToday.value) {
    uni.showToast({ title: '今天已签到，明天再来吧', icon: 'none' })
    return
  }
  try {
    const r = await pointsStore.checkin()
    uni.showToast({
      title: r && r.granted ? `签到成功 +${r.amount || 5}` : (r && r.message) || '签到完成',
      icon: r && r.granted ? 'success' : 'none',
    })
  } catch (e) {
    uni.showToast({ title: (e && e.message) || '签到失败', icon: 'none' })
  }
}
</script>

<style scoped lang="scss">
.points-page {
  min-height: 100vh;
  background: #f6f7f5;
  padding-bottom: 40rpx;
}

.head {
  position: relative;
  overflow: hidden;
  padding: 48rpx 32rpx 56rpx;
  background: linear-gradient(135deg, $gds-primary-deep, $gds-primary);
  color: #fff;

  .h-deco {
    position: absolute;
    right: -80rpx;
    top: -80rpx;
    width: 300rpx;
    height: 300rpx;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.08);
  }
  .h-label { font-size: 26rpx; opacity: 0.85; }
  .h-balance { font-size: 96rpx; font-weight: 700; line-height: 1.2; margin: 8rpx 0; }
  .h-sub { font-size: 24rpx; opacity: 0.8; }

  .h-checkin {
    margin-top: 28rpx;
    display: inline-block;
    border: none;
    background: #fff;
    color: $gds-primary;
    font-size: 28rpx;
    font-weight: 600;
    padding: 14rpx 48rpx;
    border-radius: 999rpx;

    &::after { border: none; }
    &.done { background: rgba(255, 255, 255, 0.2); color: #fff; }
  }
}

.notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  margin: 24rpx 24rpx 0;
  padding: 20rpx 24rpx;
  background: #fff8e8;
  border-radius: 16rpx;
  color: #8a6a20;
  font-size: 23rpx;
  line-height: 1.6;

  .n-ico { font-size: 30rpx; margin-right: 10rpx; }
  .n-txt { flex: 1 1 100%; }
}

.card {
  margin: 24rpx;
  padding: 28rpx;
  background: #fff;
  border-radius: 20rpx;
  box-shadow: 0 4rpx 16rpx rgba(0, 0, 0, 0.03);
}

.card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20rpx;
}
.card-title { font-size: 30rpx; font-weight: 700; color: $gds-text; }
.card-more { font-size: 22rpx; color: $gds-text-light; }

.way {
  display: flex;
  align-items: center;
  padding: 18rpx 0;
  border-bottom: 1rpx solid #f2f2f2;
  &:last-child { border-bottom: none; }
  .w-ico { font-size: 36rpx; margin-right: 18rpx; }
  .w-name { flex: 1; font-size: 27rpx; color: $gds-text; }
  .w-amt { font-size: 28rpx; font-weight: 700; color: $gds-primary; }
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 48rpx 0;
  color: $gds-text-light;
  font-size: 24rpx;
  .e-ico { font-size: 60rpx; margin-bottom: 12rpx; }
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20rpx 0;
  border-bottom: 1rpx solid #f5f5f5;
  &:last-child { border-bottom: none; }
  .l { display: flex; flex-direction: column; }
  .l-type { font-size: 27rpx; color: $gds-text; }
  .l-time { font-size: 21rpx; color: $gds-text-light; margin-top: 6rpx; }
  .r-amt { font-size: 30rpx; font-weight: 700; color: $gds-primary; }
}
</style>
