<template>
  <view class="gds-page gc">
    <!-- 非团长：拦截引导 -->
    <view v-if="!checked" class="loading-box">
      <text class="lb-txt">加载中…</text>
    </view>

    <view v-else-if="!isLeader" class="gate">
      <text class="gate-ico">🧑‍🌾</text>
      <text class="gate-title">先成为团长，才能开团</text>
      <text class="gate-desc">
        团购是「团长找人」的模式：团长挑选商品、设定门槛与自提点，邻居跟单后统一配送到自提点，团长按成交额拿佣金（默认 {{ DEFAULT_COMMISSION_RATE }}%）。
      </text>
      <view class="gate-tip" v-if="pendingApply">你的申请还在审核中，通过后即可开团（演示环境可点击「立即成为团长」直接通过）。</view>
      <view class="gate-btn" @tap="goLeader">{{ pendingApply ? '查看申请进度' : '申请成为团长' }}</view>
      <view class="gate-link" @tap="goPlaza">先去团购广场看看 ›</view>
    </view>

    <!-- 团长：开团表单 -->
    <block v-else>
      <view class="form">
        <view class="card">
          <view class="card-title">基本信息</view>

          <view class="row">
            <text class="lab">团购标题</text>
            <input v-model="form.title" class="ipt" placeholder="例：增城荔城 · 时令蔬菜周团" maxlength="40" />
          </view>

          <view class="row col">
            <text class="lab">团购说明</text>
            <textarea
              v-model="form.desc"
              class="area"
              placeholder="写清楚什么时候截单、什么时候自提、有没有特殊要求"
              maxlength="200"
              :auto-height="true"
            />
          </view>
        </view>

        <view class="card">
          <view class="card-title">自提点</view>
          <view v-if="pickups.length" class="row">
            <text class="lab">选择自提点</text>
            <picker :range="pickupNames" :value="pickupIndex" @change="onPickupChange">
              <view class="pick">
                <text>{{ form.pickupName || '请选择' }}</text>
                <text class="pick-arr">›</text>
              </view>
            </picker>
          </view>
          <view v-else class="no-pickup">
            <text class="np-txt">还没有自提点，先去「团长中心」添加一个</text>
            <view class="np-btn" @tap="goLeader">去添加</view>
          </view>
        </view>

        <view class="card">
          <view class="card-title">时间</view>
          <view class="row">
            <text class="lab">截单日期</text>
            <picker mode="date" :value="form.endDate" :start="today" @change="onEndChange">
              <view class="pick">
                <text>{{ form.endDate }}</text>
                <text class="pick-arr">›</text>
              </view>
            </picker>
          </view>
          <view class="row">
            <text class="lab">自提日期</text>
            <picker mode="date" :value="form.pickupDate" :start="today" @change="onPickupDateChange">
              <view class="pick">
                <text>{{ form.pickupDate }}</text>
                <text class="pick-arr">›</text>
              </view>
            </picker>
          </view>
          <view class="row-tip">自提当天默认 16:00 起可取，具体时段在自提点资料里维护</view>
        </view>

        <view class="card">
          <view class="card-title">成团门槛</view>
          <view class="seg">
            <view v-for="t in thresholds" :key="t.key" class="sg" :class="{ on: form.thresholdType === t.key }" @tap="form.thresholdType = t.key">
              {{ t.name }}
            </view>
          </view>
          <view class="row" v-if="form.thresholdType === 'amount'">
            <text class="lab">门槛金额</text>
            <input v-model="form.minAmountYuan" class="ipt num" type="digit" placeholder="例：800" />
            <text class="unit">元</text>
          </view>
          <view class="row" v-else>
            <text class="lab">门槛件数</text>
            <input v-model="form.minQty" class="ipt num" type="number" placeholder="例：5" />
            <text class="unit">件</text>
          </view>
          <view class="row-tip">达到任一门槛即可截单成团；两个都留 0 表示不设门槛，随时可截单</view>
        </view>

        <view class="card">
          <view class="card-title">团购清单（{{ form.items.length }}）</view>
          <view v-if="form.items.length" class="items">
            <view v-for="(it, i) in form.items" :key="it.foodId + it.skuId" class="it">
              <image class="it-img" :src="it.cover" mode="aspectFill" />
              <view class="it-body">
                <text class="it-name">{{ it.name }}</text>
                <view class="it-fields">
                  <view class="fld">
                    <text class="f-lab">团购价</text>
                    <input
                      class="f-ipt"
                      type="digit"
                      :value="fenToYuan(it.groupPrice)"
                      @input="(e) => setPrice(i, e.detail.value)"
                    />
                    <text class="f-unit">元</text>
                  </view>
                  <view class="fld">
                    <text class="f-lab">限购</text>
                    <input
                      class="f-ipt"
                      type="number"
                      :value="it.limit"
                      @input="(e) => setLimit(i, e.detail.value)"
                    />
                    <text class="f-unit">件</text>
                  </view>
                </view>
                <text class="it-origin">售价 ¥{{ $fmt.formatPrice(it.originPrice) }}</text>
              </view>
              <view class="it-del" @tap="removeItem(i)">×</view>
            </view>
          </view>
          <view v-else class="empty-items">还没选商品，团购至少要有一件</view>
          <view class="add-btn" @tap="showPicker = true">＋ 从商城选商品</view>
        </view>
      </view>

      <view class="bottom-gap" />
      <view class="footbar">
        <view class="fb-btn" @tap="submit">发布团购</view>
      </view>
    </block>

    <!-- 选品弹层 -->
    <view v-if="showPicker" class="mask" @tap="showPicker = false">
      <view class="sheet" @tap.stop>
        <view class="sheet-head">
          <text class="sh-title">选择团购商品</text>
          <text class="sh-close" @tap="showPicker = false">×</text>
        </view>
        <view class="sheet-search">
          <input v-model="foodKeyword" class="ss-ipt" placeholder="搜索商品名称" />
        </view>
        <scroll-view class="sheet-list" scroll-y>
          <view
            v-for="f in filteredFoods"
            :key="f.foodId + f.skuId"
            class="fd"
            :class="{ on: isSelected(f) }"
            @tap="toggleFood(f)"
          >
            <image class="fd-img" :src="f.cover" mode="aspectFill" />
            <view class="fd-body">
              <text class="fd-name">{{ f.name }}</text>
              <text class="fd-meta">{{ f.origin || '产地直发' }} · 建议价 ¥{{ $fmt.formatPrice(f.price) }}</text>
            </view>
            <text class="fd-ck">{{ isSelected(f) ? '✓' : '' }}</text>
          </view>
        </scroll-view>
        <view class="sheet-foot" @tap="showPicker = false">完成（已选 {{ form.items.length }}）</view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref, reactive } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import { bootstrap, listPickups, createGroup, candidateFoods } from '@/api/group'
import { yuanToFen } from '@/utils/format'
import { DEFAULT_COMMISSION_RATE, DEFAULT_GROUP_DAYS } from '@/constants/group'
import { unwrap } from '@/utils/api-result'
import { requireRole } from '@/utils/auth'
import { checkText } from '@/utils/security'

const checked = ref(false)
const submitting = ref(false)
const isLeader = ref(false)
const pendingApply = ref(false)
const pickups = ref([])
const showPicker = ref(false)
const foodKeyword = ref('')
const foods = ref([])

const today = new Date()
const fmtDay = (d) => {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
const addDays = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return fmtDay(d)
}
const todayStr = fmtDay(today)

const form = reactive({
  title: '',
  desc: '',
  pickupId: '',
  pickupName: '',
  thresholdType: 'amount',
  minAmountYuan: '800',
  minQty: '5',
  startDate: todayStr,
  endDate: addDays(DEFAULT_GROUP_DAYS),
  pickupDate: addDays(DEFAULT_GROUP_DAYS + 1),
  items: [],
})

const thresholds = [
  { key: 'amount', name: '按金额' },
  { key: 'qty', name: '按件数' },
]

const pickupNames = computed(() => pickups.value.map((p) => p.name))
const pickupIndex = computed(() => Math.max(0, pickups.value.findIndex((p) => p.id === form.pickupId)))

const filteredFoods = computed(() => {
  const k = foodKeyword.value.trim().toLowerCase()
  if (!k) return foods.value
  return foods.value.filter((f) => String(f.name || '').toLowerCase().includes(k))
})

function fenToYuan(fen) {
  return String((Number(fen) || 0) / 100)
}

function onPickupChange(e) {
  const p = pickups.value[Number(e.detail.value)]
  if (!p) return
  form.pickupId = p.id
  form.pickupName = p.name
}

function onEndChange(e) {
  form.endDate = e.detail.value
  // 自提日必须晚于截单日
  if (form.pickupDate <= e.detail.value) {
    const d = new Date(e.detail.value)
    d.setDate(d.getDate() + 1)
    form.pickupDate = fmtDay(d)
  }
}

function onPickupDateChange(e) {
  if (e.detail.value <= form.endDate) {
    uni.showToast({ title: '自提日期要晚于截单日', icon: 'none' })
    return
  }
  form.pickupDate = e.detail.value
}

function isSelected(f) {
  return form.items.some((i) => i.foodId === f.foodId && i.skuId === f.skuId)
}

function toggleFood(f) {
  if (isSelected(f)) {
    form.items = form.items.filter((i) => !(i.foodId === f.foodId && i.skuId === f.skuId))
    return
  }
  if (form.items.length >= 30) {
    uni.showToast({ title: '最多 30 件商品', icon: 'none' })
    return
  }
  form.items.push({
    foodId: f.foodId,
    skuId: f.skuId,
    name: f.name,
    cover: f.cover,
    unit: f.unit || '份',
    groupPrice: Math.round((f.price || 0) * 0.9),
    originPrice: f.price || 0,
    limit: 10,
  })
}

function removeItem(i) {
  form.items.splice(i, 1)
}

function setPrice(i, val) {
  const fen = Math.round((Number(val) || 0) * 100)
  form.items[i].groupPrice = Math.max(0, fen)
}

function setLimit(i, val) {
  form.items[i].limit = Math.max(1, Math.min(99, Number(val) || 1))
}

async function loadLeader() {
  try {
    const r = unwrap(await bootstrap(), '加载失败')
    isLeader.value = !!r.isLeader
    pendingApply.value = !!r.pendingApply
  } catch (e) {
    isLeader.value = false
  } finally {
    checked.value = true
  }
}

async function loadPickups() {
  try {
    // mine=true：由服务端按 openid 过滤，避免团长看到别人名下的自提点
    const r = unwrap(await listPickups({ mine: true }), '加载自提点失败')
    pickups.value = r.list || []
    // 默认选中第一个自己的自提点，少点一步
    if (!form.pickupId && pickups.value.length) {
      form.pickupId = pickups.value[0].id
      form.pickupName = pickups.value[0].name
    }
  } catch (e) {
    pickups.value = []
  }
}

async function loadFoods() {
  try {
    const r = unwrap(await candidateFoods(), '加载商品失败')
    foods.value = r.list || []
  } catch (e) {
    foods.value = []
  }
}

async function submit() {
  if (submitting.value) return
  if (!requireRole('order')) return
  submitting.value = true
  try {
    if (!form.title.trim()) return uni.showToast({ title: '请填写团购标题', icon: 'none' })
    if (!form.pickupId) return uni.showToast({ title: '请选择自提点', icon: 'none' })
    if (!form.items.length) return uni.showToast({ title: '请至少选择一件商品', icon: 'none' })

    const endAt = new Date(`${form.endDate} 23:59:59`).getTime()
    const pickupAt = new Date(`${form.pickupDate} 16:00:00`).getTime()
    if (endAt <= Date.now()) return uni.showToast({ title: '截单时间必须晚于当前时间', icon: 'none' })

    // 内容安全校验（团购标题/说明会公开展示）
    const sec = await checkText(`${form.title}\n${form.desc}`)
    if (!sec.pass) return uni.showToast({ title: sec.reason || '内容不合规', icon: 'none' })

    const payload = {
      title: form.title.trim(),
      desc: form.desc.trim(),
      pickupId: form.pickupId,
      pickupName: form.pickupName,
      endAt,
      pickupAt,
      minAmount: form.thresholdType === 'amount' ? yuanToFen(form.minAmountYuan) : 0,
      minQty: form.thresholdType === 'qty' ? Number(form.minQty) || 0 : 0,
      items: form.items.map((i) => ({
        foodId: i.foodId,
        skuId: i.skuId,
        name: i.name,
        cover: i.cover,
        unit: i.unit,
        groupPrice: i.groupPrice,
        originPrice: i.originPrice,
        limit: i.limit,
      })),
    }

    uni.showLoading({ title: '发布中…' })
    try {
      const r = unwrap(await createGroup(payload), '发布失败')
      uni.hideLoading()
      uni.showToast({ title: '开团成功', icon: 'success' })
      setTimeout(() => {
        uni.redirectTo({ url: `/pages/group/group-detail?id=${r.group.id}` })
      }, 600)
    } catch (e) {
      uni.hideLoading()
      uni.showToast({ title: (e && e.message) || '发布失败', icon: 'none' })
    }
  } finally {
    submitting.value = false
  }
}

function goLeader() {
  uni.navigateTo({ url: '/pages/group/group-leader' })
}

function goPlaza() {
  uni.navigateTo({ url: '/pages/group/group-plaza' })
}

onLoad(() => {
  loadLeader().then(() => {
    if (isLeader.value) loadPickups()
  })
  loadFoods()
})

onShow(() => {
  // 从团长中心加完自提点回来，下拉刷新自提点
  if (checked.value && isLeader.value) loadPickups()
})
</script>

<style lang="scss" scoped>
.gc {
  background-color: $gds-bg;
  min-height: 100vh;
}

.loading-box {
  display: flex;
  justify-content: center;
  padding: 120rpx 0;
}
.lb-txt {
  font-size: 26rpx;
  color: $gds-text-light;
}

/* Gate */
.gate {
  margin: 40rpx 24rpx;
  padding: 60rpx 40rpx;
  background-color: #fff;
  border-radius: $gds-radius-lg;
  box-shadow: $gds-shadow;
  text-align: center;
}
.gate-ico {
  font-size: 96rpx;
}
.gate-title {
  display: block;
  margin-top: 24rpx;
  font-size: 34rpx;
  font-weight: 700;
  color: $gds-text;
}
.gate-desc {
  display: block;
  margin-top: 18rpx;
  font-size: 25rpx;
  color: $gds-text-sub;
  line-height: 1.7;
  text-align: left;
}
.gate-tip {
  display: block;
  margin-top: 20rpx;
  padding: 16rpx 20rpx;
  font-size: 23rpx;
  color: $gds-earth;
  background-color: $gds-accent-light;
  border-radius: 12rpx;
  text-align: left;
  line-height: 1.6;
}
.gate-btn {
  margin-top: 32rpx;
  padding: 22rpx 0;
  font-size: 29rpx;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(135deg, #2e6b4f, #3d7d5c);
  border-radius: 100rpx;
}
.gate-link {
  margin-top: 20rpx;
  font-size: 24rpx;
  color: $gds-primary;
}

/* Form */
.form {
  padding-top: 20rpx;
}
.card {
  margin: 0 24rpx 20rpx;
  padding: 26rpx 24rpx;
  background-color: #fff;
  border-radius: $gds-radius;
  box-shadow: $gds-shadow;
}
.card-title {
  font-size: 28rpx;
  font-weight: 600;
  color: $gds-text;
  margin-bottom: 18rpx;
}
.row {
  display: flex;
  align-items: center;
  padding: 14rpx 0;
  border-bottom: 2rpx solid $gds-border;

  &:last-child {
    border-bottom: none;
  }

  &.col {
    flex-direction: column;
    align-items: stretch;
  }
}
.lab {
  width: 160rpx;
  font-size: 26rpx;
  color: $gds-text;
  flex-shrink: 0;
}
.ipt {
  flex: 1;
  font-size: 26rpx;
  color: $gds-text;
}
.ipt.num {
  text-align: right;
}
.unit {
  margin-left: 10rpx;
  font-size: 24rpx;
  color: $gds-text-light;
}
.area {
  margin-top: 12rpx;
  min-height: 120rpx;
  font-size: 25rpx;
  color: $gds-text;
  line-height: 1.6;
}
.pick {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  font-size: 26rpx;
  color: $gds-text;
}
.pick-arr {
  margin-left: 12rpx;
  font-size: 30rpx;
  color: $gds-text-light;
}
.row-tip {
  margin-top: 14rpx;
  font-size: 21rpx;
  color: $gds-text-light;
  line-height: 1.6;
}

.no-pickup {
  padding: 20rpx 0;
  text-align: center;
}
.np-txt {
  font-size: 24rpx;
  color: $gds-text-sub;
}
.np-btn {
  display: inline-block;
  margin-top: 16rpx;
  padding: 12rpx 40rpx;
  font-size: 25rpx;
  color: $gds-primary;
  border: 2rpx solid $gds-primary;
  border-radius: 100rpx;
}

/* Seg */
.seg {
  display: flex;
  margin-bottom: 8rpx;
}
.sg {
  padding: 12rpx 36rpx;
  font-size: 25rpx;
  color: $gds-text-sub;
  background-color: #f4f2ec;
  border-radius: 100rpx;
  margin-right: 16rpx;

  &.on {
    color: #fff;
    background-color: $gds-primary;
  }
}

/* Items */
.items {
  border-top: 2rpx solid $gds-border;
}
.it {
  display: flex;
  align-items: flex-start;
  padding: 20rpx 0;
  border-bottom: 2rpx solid $gds-border;
}
.it-img {
  width: 120rpx;
  height: 120rpx;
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
  display: block;
  font-size: 26rpx;
  color: $gds-text;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.it-fields {
  display: flex;
  margin-top: 12rpx;
}
.fld {
  display: flex;
  align-items: center;
  margin-right: 24rpx;
  padding: 8rpx 16rpx;
  background-color: #f6f4ef;
  border-radius: 10rpx;
}
.f-lab {
  font-size: 21rpx;
  color: $gds-text-light;
}
.f-ipt {
  width: 110rpx;
  margin-left: 8rpx;
  font-size: 24rpx;
  color: $gds-text;
  text-align: center;
}
.f-unit {
  font-size: 21rpx;
  color: $gds-text-light;
}
.it-origin {
  display: block;
  margin-top: 10rpx;
  font-size: 21rpx;
  color: $gds-text-light;
}
.it-del {
  width: 48rpx;
  font-size: 34rpx;
  color: $gds-text-light;
  text-align: center;
}
.empty-items {
  padding: 30rpx 0;
  text-align: center;
  font-size: 24rpx;
  color: $gds-text-light;
}
.add-btn {
  margin-top: 18rpx;
  padding: 20rpx 0;
  text-align: center;
  font-size: 26rpx;
  color: $gds-primary;
  border: 2rpx dashed $gds-primary-soft;
  border-radius: 14rpx;
}

.bottom-gap {
  height: 140rpx;
}
.footbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 18rpx 24rpx calc(18rpx + env(safe-area-inset-bottom));
  background-color: #fff;
  box-shadow: $gds-shadow-up;
  z-index: 10;
}
.fb-btn {
  padding: 24rpx 0;
  text-align: center;
  font-size: 30rpx;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(135deg, #2e6b4f, #3d7d5c);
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
  height: 80vh;
  background-color: #fff;
  border-radius: 32rpx 32rpx 0 0;
  display: flex;
  flex-direction: column;
}
.sheet-head {
  display: flex;
  align-items: center;
  padding: 28rpx 28rpx 16rpx;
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
.sheet-search {
  padding: 0 28rpx 16rpx;
}
.ss-ipt {
  padding: 16rpx 22rpx;
  font-size: 25rpx;
  background-color: #f6f4ef;
  border-radius: 100rpx;
}
.sheet-list {
  flex: 1;
  padding: 0 28rpx;
}
.fd {
  display: flex;
  align-items: center;
  padding: 18rpx 0;
  border-bottom: 2rpx solid $gds-border;
}
.fd-img {
  width: 100rpx;
  height: 100rpx;
  border-radius: 12rpx;
  background-color: $gds-earth-light;
}
.fd-body {
  flex: 1;
  margin-left: 18rpx;
  min-width: 0;
}
.fd-name {
  display: block;
  font-size: 26rpx;
  color: $gds-text;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fd-meta {
  display: block;
  margin-top: 6rpx;
  font-size: 21rpx;
  color: $gds-text-light;
}
.fd-ck {
  width: 48rpx;
  text-align: center;
  font-size: 30rpx;
  color: $gds-primary;
}
.sheet-foot {
  padding: 24rpx 0 calc(24rpx + env(safe-area-inset-bottom));
  text-align: center;
  font-size: 29rpx;
  font-weight: 600;
  color: #fff;
  background-color: $gds-primary;
}
</style>
