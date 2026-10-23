<template>
  <view class="gds-page gd">
    <view v-if="group" class="body">
      <!-- 标题卡 -->
      <view class="card head">
        <view class="h-row">
          <text class="badge" :style="{ backgroundColor: statusColor }">{{ statusText }}</text>
          <text class="countdown">{{ countdown }}</text>
        </view>
        <view class="h-title">{{ group.title }}</view>
        <view v-if="group.desc" class="h-desc">{{ group.desc }}</view>

        <view class="info-list">
          <view class="info">
            <text class="i-ico">🧑‍🌾</text>
            <text class="i-lab">团长</text>
            <text class="i-val">{{ group.leaderName || '匿名团长' }}</text>
          </view>
          <view class="info">
            <text class="i-ico">📍</text>
            <text class="i-lab">自提点</text>
            <text class="i-val">{{ group.pickupName || '待定' }}</text>
          </view>
          <view class="info">
            <text class="i-ico">⏰</text>
            <text class="i-lab">截单</text>
            <text class="i-val">{{ $fmt.formatDateTime(group.endAt) }}</text>
          </view>
          <view class="info">
            <text class="i-ico">🗓️</text>
            <text class="i-lab">自提</text>
            <text class="i-val">{{ $fmt.formatDateTime(group.pickupAt) }}</text>
          </view>
        </view>
      </view>

      <!-- 成团进度 -->
      <view class="card">
        <view class="card-title">成团进度</view>
        <view class="prog">
          <view class="bar">
            <view class="bar-on" :style="{ width: progress.percent + '%' }" />
          </view>
          <text class="p-lab">{{ thresholdText }}</text>
        </view>
        <view class="p-stats">
          <view class="ps">
            <text class="ps-num">{{ group.stats && group.stats.members || 0 }}</text>
            <text class="ps-lab">人跟团</text>
          </view>
          <view class="ps">
            <text class="ps-num">{{ group.stats && group.stats.qty || 0 }}</text>
            <text class="ps-lab">件数</text>
          </view>
          <view class="ps">
            <text class="ps-num">¥{{ $fmt.formatPrice(group.stats && group.stats.amount || 0) }}</text>
            <text class="ps-lab">已付金额</text>
          </view>
          <view class="ps">
            <text class="ps-num">{{ remainTip }}</text>
            <text class="ps-lab">还差</text>
          </view>
        </view>
        <view class="tip">按已付款金额统计 —— 未付款的跟单不计入成团进度</view>
      </view>

      <!-- 团购清单 -->
      <view class="card">
        <view class="card-title">本期清单</view>
        <view v-for="(it, i) in group.items || []" :key="i" class="item">
          <image class="it-img" :src="it.cover || fallbackCover(it.name)" mode="aspectFill" />
          <view class="it-body">
            <text class="it-name">{{ it.name }}</text>
            <text class="it-meta">限购 {{ it.limit || 20 }} {{ it.unit || '份' }} · 已订 {{ it.sold || 0 }}</text>
            <view class="it-price">
              <text class="p-now">¥{{ $fmt.formatPrice(it.groupPrice) }}</text>
              <text v-if="it.originPrice && it.originPrice > it.groupPrice" class="p-old">
                ¥{{ $fmt.formatPrice(it.originPrice) }}
              </text>
            </view>
          </view>
          <gds-stepper
            v-if="joinable"
            :model-value="qtyMap[key(it)]"
            :min="0"
            :max="it.limit || 20"
            @change="(n) => setQty(it, n)"
          />
        </view>
      </view>

      <!-- 跟单记录 -->
      <view class="card">
        <view class="card-title">跟单记录（{{ orders.length }}）</view>
        <view v-if="orders.length" class="members">
          <view v-for="o in orders" :key="o.id" class="member">
            <text class="m-ava">{{ (o.nickname || '邻')[0] }}</text>
            <view class="m-body">
              <text class="m-name">{{ o.nickname || '邻居' }}</text>
              <text class="m-info">{{ o.qty }} 件 · ¥{{ $fmt.formatPrice(o.amount) }}</text>
            </view>
            <text class="m-status" :class="o.status">{{ orderStatusText(o) }}</text>
            <text class="m-time">{{ $fmt.fromNow(o.createdAt) }}</text>
          </view>
        </view>
        <view v-else class="no-member">还没有人跟单，你可以抢第一个</view>
      </view>

      <!-- 团长操作 -->
      <view v-if="group.isMine" class="card">
        <view class="card-title">团长操作</view>
        <view class="leader-acts">
          <view v-if="group.status === 'recruiting'" class="la la-main" @tap="changeStatus('locked')">截单成团</view>
          <view v-if="group.status === 'locked'" class="la" @tap="changeStatus('delivering')">标记配送中</view>
          <view v-if="group.status === 'delivering'" class="la" @tap="changeStatus('done')">标记完成</view>
          <view
            v-if="['recruiting', 'locked'].includes(group.status)"
            class="la la-danger"
            @tap="changeStatus('closed')"
          >流团退款</view>
        </view>

        <view class="pickup-list">
          <view v-for="o in orders" :key="o.id" class="pk">
            <text class="pk-name">{{ o.nickname || '邻居' }}</text>
            <text class="pk-amt">¥{{ $fmt.formatPrice(o.amount) }} · {{ o.qty }} 件</text>
            <text v-if="o.remark" class="pk-remark">备注：{{ o.remark }}</text>
            <view class="pk-acts">
              <text v-if="o.status === 'picked'" class="pk-done">已提货</text>
              <text v-else-if="o.status === 'paid'" class="pk-btn" @tap="doPickup(o)">确认提货</text>
              <text v-else-if="o.status === 'unpaid'" class="pk-btn demo" @tap="devPay(o)">演示：模拟付款</text>
              <text v-else class="pk-off">{{ orderStatusText(o) }}</text>
            </view>
          </view>
        </view>
      </view>

      <view class="bottom-gap" />
    </view>

    <gds-empty v-else-if="!loading" icon="👥" text="这个团找不到了" btn-text="回到团购广场" @action="goPlaza" />

    <!-- 底部跟单栏 -->
    <view v-if="group" class="footbar">
      <view class="fb-left">
        <template v-if="joinable">
          <text class="fb-num">¥{{ $fmt.formatPrice(totalAmount) }}</text>
          <text class="fb-sub">{{ totalQty }} 件已选择</text>
        </template>
        <template v-else>
          <text class="fb-sub">{{ joinDisabledTip }}</text>
        </template>
      </view>
      <view class="fb-btn" :class="{ off: !joinable || totalQty === 0 }" @tap="submit">跟团下单</view>
    </view>

    <view class="home-fab" @tap="goPlaza">←</view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad, onShow, onShareAppMessage } from '@dcloudio/uni-app'
import { groupDetail, joinGroup, updateGroupStatus, pickupConfirm, devPayGroupOrder } from '@/api/group'
import { getUserInfo } from '@/utils/storage'
import { unwrap } from '@/utils/api-result'
import { canJoin, groupProgress, countdownText, GROUP_STATUS, GROUP_STATUS_COLOR, GROUP_ORDER_STATUS } from '@/constants/group'
import { requireRole } from '@/utils/auth'

const MOCK_POOL = Array.from({ length: 40 }, (_, i) => `/static/mock/ph-${String(i + 1).padStart(2, '0')}.jpg`)
const seedHash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }
const fallbackCover = (seed) => MOCK_POOL[seedHash(seed) % MOCK_POOL.length]

const groupId = ref('')
const group = ref(null)
const orders = ref([])
const loading = ref(false)
const qtyMap = ref({})

const key = (it) => `${it.foodId}|${it.skuId}`

const statusText = computed(() => GROUP_STATUS[group.value && group.value.status] || '招募中')
const statusColor = computed(() => GROUP_STATUS_COLOR[group.value && group.value.status] || GROUP_STATUS_COLOR.recruiting)
const progress = computed(() => groupProgress(group.value))
const countdown = computed(() => {
  const g = group.value
  if (!g) return ''
  if (g.status !== 'recruiting') return statusText.value
  return countdownText(g) + '截单'
})
const joinable = computed(() => canJoin(group.value))

const joinDisabledTip = computed(() => {
  const g = group.value
  if (!g) return ''
  if (g.status === 'done') return '本团已完成'
  if (g.status === 'closed') return '本团已流团'
  if (g.status !== 'recruiting') return '已截单，等待团长配送'
  return '已过截单时间'
})

const thresholdText = computed(() => {
  const g = group.value
  if (!g) return ''
  const byAmount = Number(g.minAmount || 0) > 0
  const p = progress.value
  if (!byAmount && Number(g.minQty || 0) <= 0) return '不设门槛'
  return `${byAmount ? '金额门槛' : '件数门槛'} ${p.label}${p.reached ? ' · 已达门槛' : ''}`
})

const remainTip = computed(() => {
  const g = group.value
  if (!g) return '—'
  if (Number(g.minAmount || 0) > 0) {
    const left = Number(g.minAmount) - Number((g.stats && g.stats.amount) || 0)
    return left > 0 ? '¥' + (left / 100).toFixed(0) : '已达成'
  }
  if (Number(g.minQty || 0) > 0) {
    const left = Number(g.minQty) - Number((g.stats && g.stats.qty) || 0)
    return left > 0 ? left + ' 件' : '已达成'
  }
  return '无门槛'
})

const totalQty = computed(() => Object.values(qtyMap.value).reduce((n, q) => n + (Number(q) || 0), 0))
const totalAmount = computed(() => {
  const items = (group.value && group.value.items) || []
  return Object.keys(qtyMap.value).reduce((sum, k) => {
    const it = items.find((x) => `${x.foodId}|${x.skuId}` === k)
    return sum + (it ? it.groupPrice * Number(qtyMap.value[k] || 0) : 0)
  }, 0)
})

function orderStatusText(o) {
  return GROUP_ORDER_STATUS[o.status] || o.status || '待付款'
}

function setQty(it, n) {
  const k = key(it)
  const next = { ...qtyMap.value }
  next[k] = Math.max(0, Math.min(it.limit || 20, Number(n) || 0))
  qtyMap.value = next
}

async function load() {
  if (!groupId.value) return
  loading.value = true
  try {
    const r = unwrap(await groupDetail(groupId.value), '加载失败')
    group.value = r.group ? { ...r.group, isMine: !!r.isMine } : null
    orders.value = r.orders || []
  } catch (e) {
    uni.showToast({ title: (e && e.message) || '加载失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

async function submit() {
  if (!joinable.value) {
    uni.showToast({ title: joinDisabledTip.value, icon: 'none' })
    return
  }
  if (totalQty.value <= 0) {
    uni.showToast({ title: '请先选择要买的商品', icon: 'none' })
    return
  }
  if (!requireRole('order')) return

  const items = Object.keys(qtyMap.value)
    .filter((k) => Number(qtyMap.value[k]) > 0)
    .map((k) => {
      const [foodId, skuId] = k.split('|')
      return { foodId, skuId, qty: Number(qtyMap.value[k]) }
    })

  const me = getUserInfo() || {}
  try {
    const r = unwrap(
      await joinGroup({
        groupId: groupId.value,
        items,
        nickname: me.nickname || '邻居',
        avatar: me.avatar || '',
        remark: '',
      }),
      '跟单失败',
    )
    qtyMap.value = {}
    uni.showToast({ title: '跟单成功', icon: 'success' })
    await load()
    uni.showModal({
      title: '跟单已记录',
      content: '付款后才能计入成团进度。微信支付在小程序备案完成后开放，届时到「我的团购」继续付款。',
      showCancel: false,
      confirmText: '知道了',
    })
    console.log('[gds] 跟单结果', r)
  } catch (e) {
    uni.showToast({ title: (e && e.message) || '跟单失败', icon: 'none' })
  }
}

async function changeStatus(next) {
  const guard = {
    locked: '截单后不能再接新单，确认已达门槛？',
    delivering: '标记配送中后，邻居可在自提点取货。',
    done: '标记完成后，本期团购结束。',
    closed: '流团会把已付款跟单全部标记退款，确定吗？',
  }
  uni.showModal({
    title: '确认操作',
    content: guard[next] || '确定执行该操作？',
    success: async ({ confirm }) => {
      if (!confirm) return
      try {
        unwrap(await updateGroupStatus(groupId.value, next), '操作失败')
        uni.showToast({ title: '已更新', icon: 'success' })
        await load()
      } catch (e) {
        uni.showToast({ title: (e && e.message) || '操作失败', icon: 'none' })
      }
    },
  })
}

async function doPickup(o) {
  uni.showModal({
    title: '确认提货',
    content: `${o.nickname || '邻居'} 已取走 ${o.qty} 件？`,
    success: async ({ confirm }) => {
      if (!confirm) return
      try {
        unwrap(await pickupConfirm(o.id), '核销失败')
        uni.showToast({ title: '已核销', icon: 'success' })
        await load()
      } catch (e) {
        uni.showToast({ title: (e && e.message) || '核销失败', icon: 'none' })
      }
    },
  })
}

/** 演示链路专用：把 unpaid 跟单推进成 paid，便于看到成团进度变化 */
async function devPay(o) {
  try {
    unwrap(await devPayGroupOrder(o.id), '演示付款失败')
    uni.showToast({ title: '已模拟付款', icon: 'success' })
    await load()
  } catch (e) {
    uni.showToast({ title: (e && e.message) || '演示付款失败', icon: 'none' })
  }
}

function goPlaza() {
  uni.navigateBack({
    fail: () => uni.redirectTo({ url: '/pages/group/group-plaza' }),
  })
}

onLoad((q) => {
  groupId.value = (q && q.id) || ''
  load().then(() => (firstLoadDone = true))
})

let firstLoadDone = false
onShow(() => {
  // 从付款/其他页返回后刷新；首帧由 onLoad 负责，避免重复请求
  if (firstLoadDone && groupId.value) load()
})

onShareAppMessage(() => ({
  title: (group.value && group.value.title) || '耕读社 · 社区团购',
  path: `/pages/group/group-detail?id=${groupId.value}`,
}))
</script>

<style lang="scss" scoped>
.gd {
  background-color: $gds-bg;
  min-height: 100vh;
  padding-bottom: 40rpx;
}

.card {
  margin: 20rpx 24rpx 0;
  padding: 26rpx 24rpx;
  background-color: #fff;
  border-radius: $gds-radius;
  box-shadow: $gds-shadow;
}
.card-title {
  font-size: 28rpx;
  font-weight: 600;
  color: $gds-text;
  margin-bottom: 20rpx;
}

.head {
  margin-top: 24rpx;
}
.h-row {
  display: flex;
  align-items: center;
}
.badge {
  padding: 4rpx 16rpx;
  font-size: 22rpx;
  color: #fff;
  border-radius: 6rpx;
}
.countdown {
  margin-left: auto;
  font-size: 23rpx;
  color: $gds-danger;
}
.h-title {
  margin-top: 16rpx;
  font-size: 36rpx;
  font-weight: 700;
  color: $gds-text;
  line-height: 1.4;
}
.h-desc {
  margin-top: 12rpx;
  font-size: 24rpx;
  color: $gds-text-sub;
  line-height: 1.65;
}
.info-list {
  margin-top: 24rpx;
  padding-top: 20rpx;
  border-top: 2rpx solid $gds-border;
}
.info {
  display: flex;
  align-items: center;
  padding: 8rpx 0;
}
.i-ico {
  width: 36rpx;
  font-size: 24rpx;
}
.i-lab {
  width: 80rpx;
  font-size: 23rpx;
  color: $gds-text-light;
}
.i-val {
  flex: 1;
  font-size: 25rpx;
  color: $gds-text;
}

/* Progress */
.prog {
  display: flex;
  align-items: center;
}
.bar {
  flex: 1;
  height: 14rpx;
  background-color: $gds-border;
  border-radius: 100rpx;
  overflow: hidden;
}
.bar-on {
  height: 100%;
  background: linear-gradient(90deg, #2e6b4f, #6aa77f);
  border-radius: 100rpx;
}
.p-lab {
  margin-left: 18rpx;
  font-size: 22rpx;
  color: $gds-text-sub;
  flex-shrink: 0;
}
.p-stats {
  display: flex;
  margin-top: 24rpx;
}
.ps {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.ps-num {
  font-size: 32rpx;
  font-weight: 700;
  color: $gds-primary;
}
.ps-lab {
  margin-top: 6rpx;
  font-size: 21rpx;
  color: $gds-text-sub;
}
.tip {
  margin-top: 18rpx;
  font-size: 21rpx;
  color: $gds-text-light;
}

/* Items */
.item {
  display: flex;
  align-items: center;
  padding: 18rpx 0;
  border-bottom: 2rpx solid $gds-border;

  &:last-child {
    border-bottom: none;
  }
}
.it-img {
  width: 130rpx;
  height: 130rpx;
  border-radius: 12rpx;
  background-color: $gds-earth-light;
  flex-shrink: 0;
}
.it-body {
  flex: 1;
  margin-left: 18rpx;
  min-width: 0;
}
.it-name {
  font-size: 27rpx;
  color: $gds-text;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  display: block;
}
.it-meta {
  display: block;
  margin-top: 6rpx;
  font-size: 21rpx;
  color: $gds-text-light;
}
.it-price {
  display: flex;
  align-items: baseline;
  margin-top: 8rpx;
}
.p-now {
  font-size: 30rpx;
  font-weight: 700;
  color: $gds-danger;
}
.p-old {
  margin-left: 10rpx;
  font-size: 21rpx;
  color: $gds-text-light;
  text-decoration: line-through;
}

/* Members */
.member {
  display: flex;
  align-items: center;
  padding: 14rpx 0;
}
.m-ava {
  width: 56rpx;
  height: 56rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24rpx;
  color: #fff;
  background-color: $gds-primary;
  border-radius: 50%;
  flex-shrink: 0;
}
.m-body {
  flex: 1;
  margin-left: 16rpx;
}
.m-name {
  display: block;
  font-size: 25rpx;
  color: $gds-text;
}
.m-info {
  display: block;
  margin-top: 4rpx;
  font-size: 21rpx;
  color: $gds-text-sub;
}
.m-status {
  font-size: 21rpx;
  padding: 4rpx 14rpx;
  border-radius: 6rpx;
  background-color: $gds-accent-light;
  color: $gds-earth;

  &.paid {
    background-color: $gds-primary-light;
    color: $gds-primary;
  }
  &.picked {
    background-color: #f0f0f0;
    color: $gds-text-sub;
  }
  &.refunded {
    background-color: #fdecec;
    color: $gds-danger;
  }
}
.m-time {
  margin-left: 14rpx;
  font-size: 20rpx;
  color: $gds-text-light;
  width: 130rpx;
  text-align: right;
}
.no-member {
  padding: 24rpx 0;
  text-align: center;
  font-size: 24rpx;
  color: $gds-text-light;
}

/* Leader */
.leader-acts {
  display: flex;
  flex-wrap: wrap;
}
.la {
  padding: 14rpx 30rpx;
  margin: 0 14rpx 14rpx 0;
  font-size: 25rpx;
  color: $gds-primary;
  background-color: $gds-primary-light;
  border-radius: 100rpx;

  &.la-main {
    color: #fff;
    background-color: $gds-primary;
  }
  &.la-danger {
    color: $gds-danger;
    background-color: #fdecec;
  }
}
.pickup-list {
  margin-top: 12rpx;
  border-top: 2rpx solid $gds-border;
  padding-top: 12rpx;
}
.pk {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  padding: 14rpx 0;
  border-bottom: 2rpx dashed $gds-border;

  &:last-child {
    border-bottom: none;
  }
}
.pk-name {
  font-size: 25rpx;
  color: $gds-text;
  font-weight: 500;
}
.pk-amt {
  margin-left: 14rpx;
  font-size: 22rpx;
  color: $gds-text-sub;
}
.pk-remark {
  width: 100%;
  margin-top: 6rpx;
  font-size: 21rpx;
  color: $gds-text-light;
}
.pk-acts {
  margin-left: auto;
}
.pk-btn {
  padding: 8rpx 24rpx;
  font-size: 23rpx;
  color: #fff;
  background-color: $gds-primary;
  border-radius: 100rpx;

  &.demo {
    color: $gds-earth;
    background-color: $gds-accent-light;
  }
}
.pk-done {
  font-size: 22rpx;
  color: $gds-text-light;
}
.pk-off {
  font-size: 22rpx;
  color: $gds-text-light;
}

.bottom-gap {
  height: 180rpx;
}

/* Footbar */
.footbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  padding: 18rpx 24rpx calc(18rpx + env(safe-area-inset-bottom));
  background-color: #fff;
  box-shadow: $gds-shadow-up;
  z-index: 10;
}
.fb-left {
  flex: 1;
  display: flex;
  flex-direction: column;
}
.fb-num {
  font-size: 40rpx;
  font-weight: 700;
  color: $gds-danger;
}
.fb-sub {
  font-size: 22rpx;
  color: $gds-text-sub;
}
.fb-btn {
  padding: 22rpx 60rpx;
  font-size: 29rpx;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(135deg, #2e6b4f, #3d7d5c);
  border-radius: 100rpx;

  &.off {
    color: $gds-text-light;
    background: #f2f0ea;
  }
}

.home-fab {
  position: fixed;
  left: 28rpx;
  bottom: 170rpx;
  width: 84rpx;
  height: 84rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 34rpx;
  color: $gds-primary;
  background-color: #fff;
  border-radius: 50%;
  box-shadow: 0 6rpx 24rpx rgba(60, 50, 30, 0.14);
  z-index: 11;
}
</style>
