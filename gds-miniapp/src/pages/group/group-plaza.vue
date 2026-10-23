<template>
  <view class="gds-page grp">
    <!-- Hero -->
    <view class="hero">
      <view class="hero-mask" />
      <view class="hero-body">
        <view class="hero-badge">社区团购</view>
        <view class="hero-title">邻居一起买，团长统一提</view>
        <view class="hero-sub">同一社区的邻居拼着下单，产地直发到自提点，比单买便宜</view>
        <view class="hero-acts">
          <view class="h-btn ghost" @tap="goLeader">{{ leaderBtnText }}</view>
          <view class="h-btn" @tap="goCreate">我要开团</view>
        </view>
      </view>
    </view>

    <!-- 三步说明 -->
    <view class="steps">
      <view v-for="(s, i) in steps" :key="i" class="step">
        <view class="s-ico">{{ s.ico }}</view>
        <text class="s-txt">{{ s.txt }}</text>
        <text v-if="i < steps.length - 1" class="s-arr">›</text>
      </view>
    </view>

    <!-- 搜索 + 筛选 -->
    <view class="filter-bar">
      <view class="search">
        <text class="s-icon">🔍</text>
        <input
          v-model="keyword"
          class="s-input"
          placeholder="搜团购标题，比如「时令蔬菜」"
          placeholder-class="s-ph"
          confirm-type="search"
          @confirm="loadGroups"
        />
      </view>
    </view>
    <scroll-view class="tabs" scroll-x :show-scrollbar="false">
      <view class="tabs-inner">
        <view
          v-for="t in tabs"
          :key="t.key"
          class="tab"
          :class="{ on: activeTab === t.key }"
          @tap="switchTab(t.key)"
        >{{ t.name }}</view>
      </view>
    </scroll-view>

    <!-- 团期列表 -->
    <view class="list">
      <view v-for="g in visibleGroups" :key="g.id" class="g-card" @tap="goDetail(g)">
        <view class="gc-top">
          <text class="gc-status" :style="{ backgroundColor: statusColor(g) }">{{ statusText(g) }}</text>
          <text class="gc-title">{{ g.title }}</text>
        </view>

        <view class="gc-pickup">
          <text class="ico">📍</text>
          <text class="txt">{{ g.pickupName || '自提点待定' }}</text>
          <text class="leader">团长 {{ g.leaderName || '匿名' }}</text>
        </view>

        <view class="gc-items">
          <view v-for="(it, i) in (g.items || []).slice(0, 3)" :key="i" class="gci">
            <image class="gci-img" :src="it.cover || fallbackCover(it.name)" mode="aspectFill" />
            <text class="gci-name">{{ it.name }}</text>
            <text class="gci-price">¥{{ $fmt.formatPrice(it.groupPrice) }}</text>
          </view>
          <view v-if="(g.items || []).length > 3" class="gci more">
            <text class="gci-name">…</text>
            <text class="gci-price">共 {{ g.items.length }} 款</text>
          </view>
        </view>

        <!-- 成团进度 -->
        <view class="gc-progress">
          <view class="bar">
            <view class="bar-on" :style="{ width: progress(g).percent + '%' }" />
          </view>
          <text class="p-txt">{{ thresholdText(g) }}</text>
        </view>

        <view class="gc-foot">
          <view class="stats">
            <text class="st">{{ g.stats && g.stats.members || 0 }} 人跟团</text>
            <text class="dot">·</text>
            <text class="st">{{ g.stats && g.stats.qty || 0 }} 件</text>
            <text class="dot">·</text>
            <text class="st">¥{{ $fmt.formatPrice(g.stats && g.stats.amount || 0) }}</text>
          </view>
          <text class="gc-time">{{ timeText(g) }}</text>
        </view>

        <view class="gc-action">
          <text class="join-btn" :class="{ off: !canJoin(g) }" @tap.stop="doJoin(g)">
            {{ joinBtnText(g) }}
          </text>
        </view>
      </view>

      <gds-empty
        v-if="!visibleGroups.length && !loading"
        icon="👥"
        text="这里还没有团"
        :sub-text="emptyHint"
        btn-text="换个筛选看看"
        @action="resetFilter"
      />
    </view>

    <view class="bottom-gap" />

    <!-- 底部导航 -->
    <view class="footbar">
      <view class="fb-item" @tap="goMine">
        <text class="fb-ico">🧺</text>
        <text class="fb-txt">我的团购</text>
      </view>
      <view class="fb-main" @tap="goCreate">＋ 发起新团</view>
    </view>

    <view class="home-fab" @tap="goHome">🏠</view>
  </view>
</template>

<script setup>
import { computed, ref, onUnmounted } from 'vue'
import { onLoad, onShow, onHide, onPullDownRefresh, onShareAppMessage } from '@dcloudio/uni-app'
import { listGroups, bootstrap } from '@/api/group'
import { canJoin, groupProgress, countdownText, GROUP_STATUS, GROUP_STATUS_COLOR } from '@/constants/group'
import { requireRole } from '@/utils/auth'
import { track } from '@/utils/track'
import { unwrap } from '@/utils/api-result'

const MOCK_POOL = Array.from({ length: 40 }, (_, i) => `/static/mock/ph-${String(i + 1).padStart(2, '0')}.jpg`)
const seedHash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }
const fallbackCover = (seed) => MOCK_POOL[seedHash(seed) % MOCK_POOL.length]

const steps = [
  { ico: '🧑‍🌾', txt: '团长开团' },
  { ico: '🛒', txt: '邻居跟单' },
  { ico: '📦', txt: '自提点取货' },
]

const tabs = [
  { key: 'all', name: '全部', status: '' },
  { key: 'recruiting', name: '招募中', status: 'recruiting' },
  { key: 'locked', name: '已成团', status: 'locked,delivering' },
  { key: 'done', name: '已结束', status: 'done,closed' },
]

const groups = ref([])
const keyword = ref('')
const activeTab = ref('all')
const loading = ref(false)
const isLeader = ref(false)
const pendingApply = ref(false)
const tick = ref(0)

let timer = null

const leaderBtnText = computed(() => {
  if (isLeader.value) return '团长中心'
  if (pendingApply.value) return '申请审核中'
  return '申请成为团长'
})

const visibleGroups = computed(() => {
  const t = tabs.find((x) => x.key === activeTab.value) || tabs[0]
  let list = groups.value.slice()
  if (t.status) {
    const wanted = t.status.split(',')
    list = list.filter((g) => wanted.includes(g.status))
  }
  if (keyword.value) {
    const k = keyword.value.toLowerCase()
    list = list.filter(
      (g) =>
        String(g.title || '').toLowerCase().includes(k) ||
        String(g.pickupName || '').toLowerCase().includes(k)
    )
  }
  // 倒计时要跟着 tick 重算
  return list.map((g) => ({ ...g, _tick: tick.value }))
})

const emptyHint = computed(() => (keyword.value ? `没有匹配「${keyword.value}」的团` : ''))

function statusText(g) {
  return GROUP_STATUS[g.status] || g.status || '招募中'
}
function statusColor(g) {
  return GROUP_STATUS_COLOR[g.status] || GROUP_STATUS_COLOR.recruiting
}
function progress(g) {
  return groupProgress(g)
}
function joinBtnText(g) {
  if (g.status === 'done') return '已结束'
  if (g.status === 'closed') return '已流团'
  if (g.status !== 'recruiting') return '已成团'
  if (g.endAt && g.endAt < Date.now()) return '已截单'
  return '去跟团'
}
function timeText(g) {
  if (g.status === 'recruiting') return countdownText(g) + '截单'
  if (g.status === 'done') return '已完成'
  if (g.status === 'closed') return '已流团'
  return '自提 ' + shortDate(g.pickupAt)
}
function shortDate(ts) {
  if (!ts) return '待定'
  const d = new Date(Number(ts))
  return `${d.getMonth() + 1}月${d.getDate()}日`
}
function thresholdText(g) {
  const p = groupProgress(g)
  const byAmount = Number(g.minAmount || 0) > 0
  if (!byAmount && Number(g.minQty || 0) <= 0) return '不设门槛 · 随时可跟'
  return `${byAmount ? '金额门槛' : '件数门槛'} ${p.label}${p.reached ? ' · 已成团' : ''}`
}

async function loadGroups() {
  loading.value = true
  try {
    const res = unwrap(await listGroups({ limit: 50 }), '加载失败')
    groups.value = res.list || []
  } catch (e) {
    groups.value = []
    uni.showToast({ title: (e && e.message) || '加载失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

async function loadBootstrap() {
  try {
    const r = unwrap(await bootstrap(), '加载失败')
    isLeader.value = !!r.isLeader
    pendingApply.value = !!r.pendingApply
  } catch (e) {
    /* 未登录或非团长，忽略 */
  }
}

function switchTab(key) {
  activeTab.value = key
  tick.value++
}

function resetFilter() {
  activeTab.value = 'all'
  keyword.value = ''
}

function goDetail(g) {
  uni.navigateTo({ url: `/pages/group/group-detail?id=${g.id}` })
}

function doJoin(g) {
  if (!canJoin(g)) {
    uni.showToast({ title: '该团已不能跟单了', icon: 'none' })
    return
  }
  if (!requireRole('order')) return
  track('group_join_click', { groupId: g.id })
  goDetail(g)
}

function goCreate() {
  if (!requireRole('order')) return
  uni.navigateTo({ url: '/pages/group/group-create' })
}

function goLeader() {
  uni.navigateTo({ url: '/pages/group/group-leader' })
}

function goMine() {
  uni.navigateTo({ url: '/pages/group/group-mine' })
}

function goHome() {
  uni.switchTab({ url: '/pages/index/index' })
}

onLoad(() => {
  track('group_plaza_view', {})
  startTicker()
})

onShow(() => {
  loadBootstrap()
  loadGroups()
  startTicker()
})

onHide(stopTicker)
onUnmounted(stopTicker)

onPullDownRefresh(async () => {
  await Promise.all([loadBootstrap(), loadGroups()])
  uni.stopPullDownRefresh()
})

function startTicker() {
  stopTicker()
  timer = setInterval(() => (tick.value++), 30000)
}
function stopTicker() {
  if (timer) clearInterval(timer)
  timer = null
}

onShareAppMessage(() => ({
  title: '耕读社 · 社区团购｜邻居拼着买更便宜',
  path: '/pages/group/group-plaza',
}))
</script>

<style lang="scss" scoped>
.grp {
  background-color: $gds-bg;
  min-height: 100vh;
}

/* Hero */
.hero {
  position: relative;
  padding: 48rpx 32rpx 76rpx;
  background: linear-gradient(135deg, #1f4a36 0%, #2e6b4f 55%, #3d7d5c 100%);
  overflow: hidden;
}
.hero-mask {
  position: absolute;
  right: -70rpx;
  top: -50rpx;
  width: 300rpx;
  height: 300rpx;
  border-radius: 50%;
  background: rgba(200, 161, 90, 0.18);
}
.hero-body {
  position: relative;
}
.hero-badge {
  display: inline-block;
  padding: 6rpx 20rpx;
  font-size: 22rpx;
  color: #2e6b4f;
  background-color: $gds-accent-light;
  border-radius: 100rpx;
  letter-spacing: 2rpx;
}
.hero-title {
  margin-top: 18rpx;
  font-size: 44rpx;
  font-weight: 700;
  color: #fff;
  letter-spacing: 2rpx;
}
.hero-sub {
  margin-top: 12rpx;
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.82);
  line-height: 1.6;
}
.hero-acts {
  display: flex;
  margin-top: 26rpx;
}
.h-btn {
  padding: 14rpx 34rpx;
  font-size: 25rpx;
  font-weight: 600;
  color: #fff;
  background: rgba(255, 255, 255, 0.16);
  border: 2rpx solid rgba(255, 255, 255, 0.5);
  border-radius: 100rpx;

  & + .h-btn {
    margin-left: 18rpx;
  }

  &.ghost {
    background: rgba(255, 255, 255, 0.08);
  }
}

/* Steps */
.steps {
  display: flex;
  align-items: center;
  margin: -46rpx 24rpx 0;
  padding: 24rpx 20rpx;
  background-color: #fff;
  border-radius: $gds-radius;
  box-shadow: $gds-shadow;
  position: relative;
  z-index: 2;
}
.step {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}
.s-ico {
  font-size: 32rpx;
  margin-right: 8rpx;
}
.s-txt {
  font-size: 23rpx;
  color: $gds-text-sub;
}
.s-arr {
  position: absolute;
  right: -6rpx;
  font-size: 26rpx;
  color: $gds-text-light;
}

/* Search */
.filter-bar {
  margin: 24rpx 24rpx 0;
}
.search {
  display: flex;
  align-items: center;
  padding: 16rpx 22rpx;
  background-color: #fff;
  border-radius: 100rpx;
  box-shadow: $gds-shadow;
}
.s-icon {
  font-size: 26rpx;
}
.s-input {
  flex: 1;
  margin-left: 12rpx;
  font-size: 26rpx;
  color: $gds-text;
}
.s-ph {
  color: $gds-text-light;
}

/* Tabs */
.tabs {
  margin-top: 18rpx;
  white-space: nowrap;
}
.tabs-inner {
  display: inline-flex;
  padding: 0 24rpx;
}
.tab {
  padding: 10rpx 28rpx;
  font-size: 25rpx;
  color: $gds-text-sub;
  background-color: #fff;
  border-radius: 100rpx;
  margin-right: 14rpx;

  &.on {
    color: #fff;
    background-color: $gds-primary;
  }
}

/* Group cards */
.list {
  padding: 18rpx 24rpx 0;
}
.g-card {
  padding: 26rpx 24rpx;
  margin-bottom: 20rpx;
  background-color: #fff;
  border-radius: $gds-radius;
  box-shadow: $gds-shadow;
}
.gc-top {
  display: flex;
  align-items: center;
}
.gc-status {
  flex-shrink: 0;
  padding: 4rpx 14rpx;
  font-size: 21rpx;
  color: #fff;
  border-radius: 6rpx;
  margin-right: 14rpx;
}
.gc-title {
  flex: 1;
  font-size: 30rpx;
  font-weight: 600;
  color: $gds-text;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gc-pickup {
  display: flex;
  align-items: center;
  margin-top: 14rpx;
  font-size: 23rpx;
  color: $gds-text-sub;
}
.gc-pickup .leader {
  margin-left: auto;
  color: $gds-earth;
}
.gc-items {
  display: flex;
  margin-top: 20rpx;
}
.gci {
  width: 150rpx;
  margin-right: 16rpx;
}
.gci-img {
  width: 150rpx;
  height: 150rpx;
  border-radius: 12rpx;
  background-color: $gds-earth-light;
}
.gci-name {
  display: block;
  margin-top: 8rpx;
  font-size: 21rpx;
  color: $gds-text-sub;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gci-price {
  display: block;
  margin-top: 4rpx;
  font-size: 24rpx;
  font-weight: 700;
  color: $gds-danger;
}
.gci.more {
  width: 120rpx;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
}

/* Progress */
.gc-progress {
  display: flex;
  align-items: center;
  margin-top: 22rpx;
}
.bar {
  flex: 1;
  height: 10rpx;
  background-color: $gds-border;
  border-radius: 100rpx;
  overflow: hidden;
}
.bar-on {
  height: 100%;
  background: linear-gradient(90deg, #2e6b4f, #6aa77f);
  border-radius: 100rpx;
}
.p-txt {
  margin-left: 16rpx;
  font-size: 21rpx;
  color: $gds-text-sub;
  flex-shrink: 0;
}

.gc-foot {
  display: flex;
  align-items: center;
  margin-top: 18rpx;
}
.stats {
  display: flex;
  align-items: center;
  font-size: 22rpx;
  color: $gds-text-sub;
}
.dot {
  margin: 0 8rpx;
  color: $gds-text-light;
}
.gc-time {
  margin-left: auto;
  font-size: 22rpx;
  color: $gds-danger;
}

.gc-action {
  display: flex;
  justify-content: flex-end;
  margin-top: 20rpx;
}
.join-btn {
  padding: 12rpx 40rpx;
  font-size: 26rpx;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(135deg, #2e6b4f, #3d7d5c);
  border-radius: 100rpx;

  &.off {
    color: $gds-text-light;
    background: #f2f0ea;
  }
}

.bottom-gap {
  height: 160rpx;
}

/* Footbar */
.footbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  padding: 16rpx 24rpx calc(16rpx + env(safe-area-inset-bottom));
  background-color: #fff;
  box-shadow: $gds-shadow-up;
  z-index: 10;
}
.fb-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 120rpx;
}
.fb-ico {
  font-size: 34rpx;
}
.fb-txt {
  margin-top: 2rpx;
  font-size: 20rpx;
  color: $gds-text-sub;
}
.fb-main {
  flex: 1;
  margin-left: 12rpx;
  padding: 22rpx 0;
  text-align: center;
  font-size: 29rpx;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(135deg, #2e6b4f, #3d7d5c);
  border-radius: 100rpx;
}

.home-fab {
  position: fixed;
  right: 28rpx;
  bottom: 148rpx;
  width: 84rpx;
  height: 84rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 38rpx;
  background-color: #fff;
  border-radius: 50%;
  box-shadow: 0 6rpx 24rpx rgba(60, 50, 30, 0.14);
  z-index: 11;
}
</style>
