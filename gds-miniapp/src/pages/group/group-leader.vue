<template>
  <view class="gds-page gl">
    <!-- 身份卡 -->
    <view class="hero">
      <view class="hero-mask" />
      <view class="hero-body">
        <view class="h-top">
          <text class="h-ico">{{ heroIcon }}</text>
          <view class="h-info">
            <text class="h-title">{{ heroTitle }}</text>
            <text class="h-sub">{{ heroSub }}</text>
          </view>
        </view>
        <view v-if="leader" class="h-stats">
          <view class="hs">
            <text class="hs-num">{{ leader.commissionRate || 5 }}%</text>
            <text class="hs-lab">佣金比例</text>
          </view>
          <view class="hs">
            <text class="hs-num">{{ myGroups.length }}</text>
            <text class="hs-lab">发起团期</text>
          </view>
          <view class="hs">
            <text class="hs-num">{{ pickups.length }}</text>
            <text class="hs-lab">自提点</text>
          </view>
        </view>
      </view>
    </view>

    <!-- 未申请 / 被驳回：申请表单 -->
    <view v-if="view === 'form'" class="card">
      <view class="card-title">申请成为团长</view>
      <view class="row">
        <text class="lab">姓名</text>
        <input v-model="applyForm.nickname" class="ipt" placeholder="邻居怎么称呼你" maxlength="24" />
      </view>
      <view class="row">
        <text class="lab">手机号</text>
        <input v-model="applyForm.phone" class="ipt" type="number" placeholder="用于自提点联系" maxlength="11" />
      </view>
      <view class="row">
        <text class="lab">所在社区</text>
        <input v-model="applyForm.area" class="ipt" placeholder="例：荔城街道" maxlength="60" />
      </view>
      <view class="row">
        <text class="lab">详细地址</text>
        <input v-model="applyForm.address" class="ipt" placeholder="自提点大致位置" maxlength="120" />
      </view>
      <view class="row col">
        <text class="lab">为什么想当团长</text>
        <textarea v-model="applyForm.reason" class="area" placeholder="选填：说说你的场地/时间优势" maxlength="200" />
      </view>
      <view class="agree" @tap="agreed = !agreed">
        <view class="ck" :class="{ on: agreed }" />
        <text class="ag-txt">我已阅读并同意《团长服务规范》：按时收货、如实告知到货时间、不影响公共区域通行</text>
      </view>
      <view class="submit" @tap="submitApply">提交申请</view>
    </view>

    <!-- 审核中 -->
    <view v-else-if="view === 'pending'" class="card pending">
      <text class="pd-ico">⏳</text>
      <text class="pd-title">申请已提交，等待管理员审核</text>
      <text class="pd-sub">审核通过后会自动为你生成一个默认自提点，之后就可以开团了</text>
      <view class="pd-demo" @tap="devApprove">演示：模拟管理员通过</view>
      <view class="pd-note">真实环境请到「管理后台 → 团长审核」处理</view>
    </view>

    <!-- 已驳回 -->
    <view v-else-if="view === 'rejected'" class="card pending">
      <text class="pd-ico">🙅</text>
      <text class="pd-title">申请未通过</text>
      <text class="pd-sub">{{ rejectReason || '管理员未填写驳回原因' }}</text>
      <view class="submit" @tap="reApply">修改资料重新申请</view>
    </view>

    <!-- 已通过：自提点 + 我发起的团 -->
    <block v-if="view === 'approved'">
      <view class="card">
        <view class="card-head">
          <text class="card-title">我的自提点</text>
          <text class="card-more" @tap="addPickup">＋ 新增</text>
        </view>
        <view v-if="pickups.length" class="pk-list">
          <view v-for="p in pickups" :key="p.id" class="pk">
            <view class="pk-body">
              <text class="pk-name">{{ p.name }}</text>
              <text class="pk-addr">{{ p.address }}</text>
              <text class="pk-meta">{{ p.contact }} · {{ p.openHours || '全天' }}</text>
            </view>
            <view class="pk-acts">
              <text class="pa" @tap="editPickup(p)">编辑</text>
              <text class="pa del" @tap="delPickup(p)">停用</text>
            </view>
          </view>
        </view>
        <view v-else class="no-pk">还没有自提点，开团前先添加一个</view>
      </view>

      <view class="card">
        <view class="card-head">
          <text class="card-title">我发起的团（{{ myGroups.length }}）</text>
          <text class="card-more" @tap="goCreate">＋ 开新团</text>
        </view>
        <view v-if="myGroups.length" class="gp-list">
          <view v-for="g in myGroups" :key="g.id" class="gp" @tap="goDetail(g)">
            <view class="gp-top">
              <text class="gp-status" :style="{ backgroundColor: statusColor(g) }">{{ statusText(g) }}</text>
              <text class="gp-title">{{ g.title }}</text>
              <text class="gp-arr">›</text>
            </view>
            <view class="gp-stats">
              <text class="gs">{{ g.stats && g.stats.members || 0 }} 人</text>
              <text class="gs">{{ g.stats && g.stats.qty || 0 }} 件</text>
              <text class="gs">¥{{ $fmt.formatPrice(g.stats && g.stats.amount || 0) }}</text>
              <text class="gs time">截单 {{ shortDate(g.endAt) }}</text>
            </view>
          </view>
        </view>
        <view v-else class="no-pk">还没有发起过团</view>
      </view>
    </block>

    <view class="bottom-gap" />

    <view v-if="USE_MOCK" class="reset-demo" @tap="resetDemo">重置团购演示数据</view>

    <!-- 自提点表单弹层 -->
    <view v-if="showPickupForm" class="mask" @tap="showPickupForm = false">
      <view class="sheet" @tap.stop>
        <view class="sheet-head">
          <text class="sh-title">{{ pickupForm.id ? '编辑自提点' : '新增自提点' }}</text>
          <text class="sh-close" @tap="showPickupForm = false">×</text>
        </view>
        <view class="sheet-body">
          <view class="row">
            <text class="lab">名称</text>
            <input v-model="pickupForm.name" class="ipt" placeholder="例：荔城街道中心自提点" maxlength="40" />
          </view>
          <view class="row">
            <text class="lab">地址</text>
            <input v-model="pickupForm.address" class="ipt" placeholder="具体到门牌/楼层" maxlength="120" />
          </view>
          <view class="row">
            <text class="lab">联系电话</text>
            <input v-model="pickupForm.contact" class="ipt" type="number" placeholder="取货联系人" maxlength="20" />
          </view>
          <view class="row">
            <text class="lab">取货时段</text>
            <input v-model="pickupForm.openHours" class="ipt" placeholder="例：16:00 - 20:00" maxlength="40" />
          </view>
        </view>
        <view class="sheet-foot" @tap="savePickup">保存</view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref, reactive } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import {
  bootstrap, applyLeader, listPickups, upsertPickup, removePickup,
  myGroups as apiMyGroups, devApproveLeader, resetGroupDemo,
} from '@/api/group'
import { getUserInfo } from '@/utils/storage'
import { GROUP_STATUS, GROUP_STATUS_COLOR } from '@/constants/group'
import { USE_MOCK } from '@/env'
import { unwrap } from '@/utils/api-result'

const leader = ref(null)
const pendingApply = ref(null)
const rejectedApply = ref(null)
const pickups = ref([])
const myGroups = ref([])
const agreed = ref(false)
const showPickupForm = ref(false)

const applyForm = reactive({ nickname: '', phone: '', area: '', address: '', reason: '' })
const pickupForm = reactive({ id: '', name: '', address: '', contact: '', openHours: '' })

const rejectReason = ref('')

const view = computed(() => {
  if (leader.value) return 'approved'
  if (pendingApply.value) return 'pending'
  if (rejectReason.value) return 'rejected'
  return 'form'
})

const heroIcon = computed(() => {
  if (view.value === 'approved') return '🧑‍🌾'
  if (view.value === 'pending') return '⏳'
  if (view.value === 'rejected') return '🙅'
  return '📝'
})
const heroTitle = computed(() => {
  if (view.value === 'approved') return `${leader.value.nickname || '团长'} · 已认证`
  if (view.value === 'pending') return '审核中'
  if (view.value === 'rejected') return '未通过'
  return '团长中心'
})
const heroSub = computed(() => {
  if (view.value === 'approved') return '可以开团了，去挑几样好东西给邻居'
  if (view.value === 'pending') return '管理员审核中，一般 1 个工作日内处理'
  if (view.value === 'rejected') return '按驳回原因调整后可再次提交'
  return '发起团购、管理费用与自提点，按成交额拿佣金'
})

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

async function loadAll() {
  try {
    const bs = unwrap(await bootstrap(), '加载失败')
    leader.value = bs.leader || null
    pendingApply.value = bs.pendingApply || null
    rejectedApply.value = bs.rejectedApply || null
    rejectReason.value = rejectedApply.value ? rejectedApply.value.rejectReason || '管理员未填写驳回原因' : ''
  } catch (e) {
    leader.value = null
  }
  if (leader.value) {
    const [pk, mg] = await Promise.all([
      unwrap(await listPickups({ mine: true }), '加载自提点失败'),
      unwrap(await apiMyGroups(), '加载团购失败'),
    ])
    pickups.value = pk.list || []
    myGroups.value = mg.led || []
  } else {
    pickups.value = []
    myGroups.value = []
  }
}

async function submitApply() {
  if (!applyForm.nickname.trim()) return uni.showToast({ title: '请填写姓名', icon: 'none' })
  if (!/^\d{6,11}$/.test(applyForm.phone.trim())) return uni.showToast({ title: '手机号格式不对', icon: 'none' })
  if (!applyForm.area.trim()) return uni.showToast({ title: '请填写所在社区', icon: 'none' })
  if (!agreed.value) return uni.showToast({ title: '请先勾选同意团长服务规范', icon: 'none' })

  uni.showLoading({ title: '提交中…' })
  try {
    unwrap(await applyLeader({ ...applyForm }), '提交失败')
    uni.hideLoading()
    uni.showToast({ title: '已提交审核', icon: 'success' })
    await loadAll()
  } catch (e) {
    uni.hideLoading()
    uni.showToast({ title: (e && e.message) || '提交失败', icon: 'none' })
  }
}

async function devApprove() {
  try {
    unwrap(await devApproveLeader(), '演示操作失败')
    uni.showToast({ title: '已模拟通过', icon: 'success' })
    await loadAll()
  } catch (e) {
    uni.showToast({ title: (e && e.message) || '演示操作失败', icon: 'none' })
  }
}

function reApply() {
  // 把上次被驳回的资料回填到表单，用户改完就能再提一次
  const old = rejectedApply.value
  if (old) {
    applyForm.nickname = old.nickname || applyForm.nickname
    applyForm.phone = old.phone || applyForm.phone
    applyForm.area = old.area || applyForm.area
    applyForm.address = old.address || applyForm.address
  }
  rejectedApply.value = null
  rejectReason.value = ''
}

function addPickup() {
  Object.assign(pickupForm, { id: '', name: '', address: '', contact: '', openHours: '16:00 - 20:00' })
  showPickupForm.value = true
}

function editPickup(p) {
  Object.assign(pickupForm, {
    id: p.id, name: p.name, address: p.address, contact: p.contact || '', openHours: p.openHours || '',
  })
  showPickupForm.value = true
}

async function savePickup() {
  if (!pickupForm.name.trim()) return uni.showToast({ title: '请填写自提点名称', icon: 'none' })
  if (!pickupForm.address.trim()) return uni.showToast({ title: '请填写自提点地址', icon: 'none' })
  try {
    unwrap(await upsertPickup({ ...pickupForm }), '保存失败')
    showPickupForm.value = false
    uni.showToast({ title: '已保存', icon: 'success' })
    await loadAll()
  } catch (e) {
    uni.showToast({ title: (e && e.message) || '保存失败', icon: 'none' })
  }
}

function delPickup(p) {
  uni.showModal({
    title: '停用自提点',
    content: `停用后不能再挂载新团期，「${p.name}」正在进行中的团不受影响。确认停用？`,
    success: async ({ confirm }) => {
      if (!confirm) return
      try {
        unwrap(await removePickup(p.id), '操作失败')
        uni.showToast({ title: '已停用', icon: 'success' })
        await loadAll()
      } catch (e) {
        uni.showToast({ title: (e && e.message) || '操作失败', icon: 'none' })
      }
    },
  })
}

function resetDemo() {
  if (!USE_MOCK) return
  uni.showModal({
    title: '重置演示数据',
    content: '会清空本地团购演示数据并回到初始状态，确定吗？',
    success: async ({ confirm }) => {
      if (!confirm) return
      await resetGroupDemo()
      await loadAll()
      uni.showToast({ title: '已重置', icon: 'success' })
    },
  })
}

function goDetail(g) {
  uni.navigateTo({ url: `/pages/group/group-detail?id=${g.id}` })
}

function goCreate() {
  uni.navigateTo({ url: '/pages/group/group-create' })
}

onLoad(() => {
  const me = getUserInfo() || {}
  applyForm.nickname = me.nickname || ''
  applyForm.address = me.city || ''
  loadAll()
})

onShow(() => {
  loadAll()
})
</script>

<style lang="scss" scoped>
.gl {
  background-color: $gds-bg;
  min-height: 100vh;
}

/* Hero */
.hero {
  position: relative;
  padding: 48rpx 32rpx 56rpx;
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
.h-top {
  display: flex;
  align-items: center;
}
.h-ico {
  font-size: 64rpx;
}
.h-info {
  margin-left: 20rpx;
  flex: 1;
}
.h-title {
  display: block;
  font-size: 36rpx;
  font-weight: 700;
  color: #fff;
}
.h-sub {
  display: block;
  margin-top: 8rpx;
  font-size: 23rpx;
  color: rgba(255, 255, 255, 0.8);
}
.h-stats {
  display: flex;
  margin-top: 30rpx;
  padding-top: 24rpx;
  border-top: 2rpx solid rgba(255, 255, 255, 0.18);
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

/* Card */
.card {
  margin: 24rpx 24rpx 0;
  padding: 28rpx 24rpx;
  background-color: #fff;
  border-radius: $gds-radius;
  box-shadow: $gds-shadow;
}
.card-head {
  display: flex;
  align-items: center;
  margin-bottom: 18rpx;
}
.card-title {
  flex: 1;
  font-size: 28rpx;
  font-weight: 600;
  color: $gds-text;
}
.card-more {
  font-size: 24rpx;
  color: $gds-primary;
}
.row {
  display: flex;
  align-items: center;
  padding: 16rpx 0;
  border-bottom: 2rpx solid $gds-border;

  &.col {
    flex-direction: column;
    align-items: stretch;
  }
}
.lab {
  width: 170rpx;
  font-size: 26rpx;
  color: $gds-text;
  flex-shrink: 0;
}
.ipt {
  flex: 1;
  font-size: 26rpx;
  color: $gds-text;
}
.area {
  margin-top: 12rpx;
  min-height: 120rpx;
  font-size: 25rpx;
  color: $gds-text;
  line-height: 1.6;
}
.agree {
  display: flex;
  align-items: flex-start;
  margin-top: 26rpx;
}
.ck {
  width: 34rpx;
  height: 34rpx;
  margin-top: 4rpx;
  border: 2rpx solid $gds-primary-soft;
  border-radius: 50%;
  flex-shrink: 0;

  &.on {
    background-color: $gds-primary;
    border-color: $gds-primary;
  }
}
.ag-txt {
  flex: 1;
  margin-left: 14rpx;
  font-size: 22rpx;
  color: $gds-text-sub;
  line-height: 1.6;
}
.submit {
  margin-top: 32rpx;
  padding: 24rpx 0;
  text-align: center;
  font-size: 30rpx;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(135deg, #2e6b4f, #3d7d5c);
  border-radius: 100rpx;
}

/* Pending / Rejected */
.pending {
  text-align: center;
  margin-top: -40rpx;
  position: relative;
  z-index: 2;
  padding: 48rpx 32rpx;
}
.pd-ico {
  font-size: 76rpx;
}
.pd-title {
  display: block;
  margin-top: 20rpx;
  font-size: 32rpx;
  font-weight: 700;
  color: $gds-text;
}
.pd-sub {
  display: block;
  margin-top: 14rpx;
  font-size: 24rpx;
  color: $gds-text-sub;
  line-height: 1.7;
}
.pd-demo {
  display: inline-block;
  margin-top: 28rpx;
  padding: 16rpx 44rpx;
  font-size: 26rpx;
  color: $gds-earth;
  background-color: $gds-accent-light;
  border-radius: 100rpx;
}
.pd-note {
  display: block;
  margin-top: 18rpx;
  font-size: 21rpx;
  color: $gds-text-light;
}

/* Pickups */
.pk-list {
  border-top: 2rpx solid $gds-border;
}
.pk {
  display: flex;
  align-items: center;
  padding: 20rpx 0;
  border-bottom: 2rpx solid $gds-border;

  &:last-child {
    border-bottom: none;
  }
}
.pk-body {
  flex: 1;
  min-width: 0;
}
.pk-name {
  display: block;
  font-size: 27rpx;
  color: $gds-text;
  font-weight: 500;
}
.pk-addr {
  display: block;
  margin-top: 6rpx;
  font-size: 22rpx;
  color: $gds-text-sub;
}
.pk-meta {
  display: block;
  margin-top: 6rpx;
  font-size: 21rpx;
  color: $gds-text-light;
}
.pk-acts {
  margin-left: 16rpx;
}
.pa {
  display: inline-block;
  padding: 10rpx 24rpx;
  font-size: 23rpx;
  color: $gds-primary;
  background-color: $gds-primary-light;
  border-radius: 100rpx;

  &.del {
    margin-left: 12rpx;
    color: $gds-text-sub;
    background-color: #f2f0ea;
  }
}
.no-pk {
  padding: 30rpx 0;
  text-align: center;
  font-size: 24rpx;
  color: $gds-text-light;
}

/* My groups */
.gp-list {
  border-top: 2rpx solid $gds-border;
}
.gp {
  padding: 20rpx 0;
  border-bottom: 2rpx solid $gds-border;

  &:last-child {
    border-bottom: none;
  }
}
.gp-top {
  display: flex;
  align-items: center;
}
.gp-status {
  flex-shrink: 0;
  padding: 4rpx 14rpx;
  font-size: 21rpx;
  color: #fff;
  border-radius: 6rpx;
  margin-right: 12rpx;
}
.gp-title {
  flex: 1;
  font-size: 27rpx;
  color: $gds-text;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gp-arr {
  margin-left: 10rpx;
  font-size: 30rpx;
  color: $gds-text-light;
}
.gp-stats {
  display: flex;
  margin-top: 12rpx;
}
.gs {
  margin-right: 20rpx;
  font-size: 22rpx;
  color: $gds-text-sub;

  &.time {
    margin-left: auto;
    margin-right: 0;
    color: $gds-danger;
  }
}

.bottom-gap {
  height: 60rpx;
}
.reset-demo {
  margin: 0 auto 60rpx;
  width: fit-content;
  padding: 14rpx 40rpx;
  font-size: 23rpx;
  color: $gds-text-light;
  border: 2rpx solid $gds-border;
  border-radius: 100rpx;
}

/* Sheet */
.mask {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 50;
}
.sheet {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: #fff;
  border-radius: 32rpx 32rpx 0 0;
}
.sheet-head {
  display: flex;
  align-items: center;
  padding: 28rpx 28rpx 8rpx;
}
.sh-title {
  flex: 1;
  font-size: 30rpx;
  font-weight: 600;
  color: $gds-text;
}
.sh-close {
  font-size: 40rpx;
  color: $gds-text-light;
  line-height: 1;
}
.sheet-body {
  padding: 0 28rpx;
}
.sheet-foot {
  margin-top: 20rpx;
  padding: 26rpx 0 calc(26rpx + env(safe-area-inset-bottom));
  text-align: center;
  font-size: 29rpx;
  font-weight: 600;
  color: #fff;
  background-color: $gds-primary;
}
</style>
