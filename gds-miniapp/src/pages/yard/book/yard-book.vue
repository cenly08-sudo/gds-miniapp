<template>
  <view class="gds-page yard-book">
    <gds-navbar fixed :solid="true" title="预定院子" />

    <view class="content" :style="{ marginTop: appStore.navTotalHeight + 'px' }">
      <!-- 院子摘要 -->
      <view v-if="yard" class="yd">
        <image class="yd-img" :src="yard.cover" mode="aspectFill" />
        <view class="yd-info">
          <text class="yd-name">{{ yard.name }}</text>
          <text class="yd-sub">{{ yard.city }} · {{ yard.area }}㎡ · 可住{{ yard.capacity }}人</text>
          <view class="yd-badge" :style="{ backgroundColor: ownerColor }">{{ yard.ownerType }}</view>
        </view>
      </view>

      <!-- 预定周期 -->
      <view class="block">
        <text class="b-title">预定周期</text>
        <view class="periods">
          <view
            v-for="p in YARD_PERIODS"
            :key="p.key"
            class="period"
            :class="{ active: period === p.key }"
            @tap="period = p.key"
          >
            <text class="p-name">{{ p.name }}</text>
            <text class="p-price">¥{{ $fmt.formatPrice(priceOf(p.key)) }}/{{ p.unit }}</text>
          </view>
        </view>
      </view>

      <!-- 起始日期 -->
      <view class="block">
        <text class="b-title">入住日期</text>
        <picker mode="date" :value="startDate" @change="onDate">
          <view class="field">
            <text :class="['fv', { ph: !startDate }]">{{ startDate || '请选择开始日期' }}</text>
            <text class="arr">›</text>
          </view>
        </picker>
      </view>

      <!-- 月数（月/年租时填写） -->
      <view v-if="period !== 'week'" class="block">
        <text class="b-title">{{ period === 'year' ? '租用年数' : '租用月数' }}</text>
        <view class="stepper-row">
          <view class="minus" @tap="months = Math.max(1, months - 1)">−</view>
          <text class="num">{{ months }}{{ period === 'year' ? '年' : '个月' }}</text>
          <view class="plus" @tap="months = Math.min(period === 'year' ? 5 : 24, months + 1)">＋</view>
        </view>
      </view>

      <!-- 联系人 -->
      <view class="block">
        <text class="b-title">联系人</text>
        <input v-model="guestName" class="field-input" placeholder="入住人姓名" placeholder-class="ph" />
        <input v-model="guestPhone" class="field-input" placeholder="手机号" placeholder-class="ph" type="number" maxlength="11" />
      </view>

      <!-- 备注 -->
      <view class="block">
        <text class="b-title">备注（选填）</text>
        <textarea v-model="remark" class="field-area" placeholder="如：带 2 位老人、需要婴儿床…" placeholder-class="ph" />
      </view>

      <!-- 金额 -->
      <view class="amount">
        <text class="a-label">预估金额</text>
        <text class="a-num">¥{{ $fmt.formatPrice(amount) }}</text>
      </view>

      <view class="tip">一期为线下收款，提交后由管家与您确认档期并收款</view>
    </view>

    <!-- 底部提交 -->
    <view class="submit-bar">
      <view class="s-amount">
        <text class="s-label">预估</text>
        <text class="s-num">¥{{ $fmt.formatPrice(amount) }}</text>
      </view>
      <view class="s-btn" @tap="submit">提交预定</view>
    </view>

    <!-- 成功弹层 -->
    <view v-if="done" class="done-mask" @tap="closeDone">
      <view class="done-sheet" @tap.stop>
        <text class="d-ico">✓</text>
        <text class="d-title">预定申请已提交</text>
        <text class="d-sub">状态：待管家确认（线下收款）</text>
        <text class="d-yard">{{ yard.name }} · {{ periodName }}</text>
        <view class="d-btns">
          <view class="d-btn ghost" @tap="closeDone">继续逛逛</view>
          <view class="d-btn" @tap="goImmersive">查看院子</view>
        </view>
      </view>
    </view>

    <!-- 回首页 -->
    <view class="home-fab" @tap="goHome">🏠</view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { useAppStore } from '@/store/app'
import { getYardDetail, createBooking } from '@/api/yard'
import { YARD_PERIODS } from '@/constants'
import { requireRole } from '@/utils/auth'
import { track } from '@/utils/track'

const appStore = useAppStore()

const yard = ref(null)
const yardId = ref('')
const period = ref('month')
const startDate = ref('')
const months = ref(1)
const guestName = ref('')
const guestPhone = ref('')
const remark = ref('')
const done = ref(false)
const submitting = ref(false)

const periodName = computed(() => (YARD_PERIODS.find((p) => p.key === period.value) || {}).name || '')

const ownerColorMap = { 博主: '#c8a15a', 房主: '#2e6b4f', 园主: '#4caf7d', 书院: '#8a6d4b', 院主: '#2e6b4f' }
const ownerColor = computed(() => ownerColorMap[yard.value && yard.value.ownerType] || '#2e6b4f')

function priceOf(key) {
  const y = yard.value
  if (!y) return 0
  if (key === 'week') return y.priceWeek
  if (key === 'year') return y.priceYear
  return y.priceMonth
}

const amount = computed(() => {
  const y = yard.value
  if (!y) return 0
  if (period.value === 'week') return y.priceWeek
  if (period.value === 'year') return y.priceYear * months.value
  return y.priceMonth * months.value
})

function onDate(e) {
  startDate.value = e.detail.value
}

async function submit() {
  if (!requireRole('book')) return
  if (!startDate.value) {
    uni.showToast({ title: '请选择入住日期', icon: 'none' })
    return
  }
  if (!guestName.value.trim()) {
    uni.showToast({ title: '请填写入住人', icon: 'none' })
    return
  }
  if (!/^1\d{10}$/.test(guestPhone.value)) {
    uni.showToast({ title: '请填写正确手机号', icon: 'none' })
    return
  }
  if (submitting.value) return
  submitting.value = true
  try {
    await createBooking({
      yardId: yardId.value,
      period: period.value,
      startDate: startDate.value,
      months: period.value === 'week' ? 1 : months.value,
      guestName: guestName.value.trim(),
      guestPhone: guestPhone.value,
      remark: remark.value.trim(),
    })
    done.value = true
    track('yard_book', { yardId: yardId.value, period: period.value })
  } catch (e) {
    uni.showToast({ title: '提交失败，请重试', icon: 'none' })
  } finally {
    submitting.value = false
  }
}

function closeDone() {
  done.value = false
  uni.navigateBack({ delta: 1, fail: () => uni.switchTab({ url: '/pages/index/index' }) })
}

function goImmersive() {
  done.value = false
  uni.redirectTo({ url: `/pages/yard/immersive/yard-immersive?id=${yardId.value}` })
}

const goHome = () => uni.switchTab({ url: '/pages/index/index' })

onLoad((options) => {
  appStore.initSystemInfo()
  yardId.value = (options && options.id) || ''
  if (yardId.value) {
    getYardDetail(yardId.value)
      .then((y) => {
        yard.value = y
      })
      .catch(() => uni.showToast({ title: '院子不存在', icon: 'none' }))
  }
})
</script>

<style lang="scss" scoped>
.yard-book {
  min-height: 100vh;
  background-color: $gds-bg;
  padding-bottom: 140rpx;
}

.content {
  padding: 24rpx 28rpx 20rpx;
}

.yd {
  display: flex;
  background-color: $gds-card;
  border-radius: $gds-radius;
  padding: 18rpx;
  box-shadow: $gds-shadow;

  .yd-img {
    width: 160rpx;
    height: 160rpx;
    border-radius: 16rpx;
    background-color: #efece5;
    flex-shrink: 0;
  }

  .yd-info {
    flex: 1;
    margin-left: 20rpx;
    position: relative;

    .yd-name {
      display: block;
      font-size: 30rpx;
      font-weight: 600;
      color: $gds-text;
    }

    .yd-sub {
      display: block;
      font-size: 22rpx;
      color: $gds-text-light;
      margin-top: 10rpx;
    }

    .yd-badge {
      position: absolute;
      right: 0;
      bottom: 0;
      color: #fff;
      font-size: 20rpx;
      padding: 4rpx 14rpx;
      border-radius: 999rpx;
    }
  }
}

.block {
  margin-top: 24rpx;
  background-color: $gds-card;
  border-radius: $gds-radius;
  padding: 24rpx;
  box-shadow: $gds-shadow;

  .b-title {
    display: block;
    font-size: 26rpx;
    color: $gds-text-light;
    margin-bottom: 18rpx;
  }
}

.periods {
  display: flex;
  justify-content: space-between;

  .period {
    flex: 1;
    margin-right: 16rpx;
    border: 2rpx solid $gds-border;
    border-radius: 14rpx;
    padding: 18rpx 0;
    text-align: center;

    &:last-child {
      margin-right: 0;
    }

    &.active {
      border-color: $gds-primary;
      background-color: $gds-primary-light;
    }

    .p-name {
      display: block;
      font-size: 27rpx;
      font-weight: 600;
      color: $gds-text;
    }

    .p-price {
      display: block;
      font-size: 20rpx;
      color: $gds-danger;
      margin-top: 8rpx;
    }
  }
}

.field {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 84rpx;
  padding: 0 20rpx;
  background-color: $gds-bg;
  border-radius: 12rpx;

  .fv {
    font-size: 27rpx;
    color: $gds-text;

    &.ph {
      color: $gds-text-light;
    }
  }

  .arr {
    color: $gds-text-light;
    font-size: 30rpx;
  }
}

.field-input {
  height: 84rpx;
  padding: 0 20rpx;
  margin-bottom: 16rpx;
  background-color: $gds-bg;
  border-radius: 12rpx;
  font-size: 27rpx;
  color: $gds-text;
}

.field-area {
  width: 100%;
  box-sizing: border-box;
  min-height: 140rpx;
  padding: 18rpx 20rpx;
  background-color: $gds-bg;
  border-radius: 12rpx;
  font-size: 27rpx;
  color: $gds-text;
}

.ph {
  color: $gds-text-light;
}

.stepper-row {
  display: flex;
  align-items: center;

  .minus,
  .plus {
    width: 64rpx;
    height: 64rpx;
    line-height: 60rpx;
    text-align: center;
    border-radius: 50%;
    background-color: $gds-bg;
    color: $gds-text;
    font-size: 40rpx;
  }

  .num {
    margin: 0 32rpx;
    font-size: 30rpx;
    color: $gds-text;
  }
}

.amount {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin: 28rpx 8rpx 6rpx;

  .a-label {
    font-size: 26rpx;
    color: $gds-text-light;
  }

  .a-num {
    font-size: 40rpx;
    font-weight: 700;
    color: $gds-danger;
  }
}

.tip {
  font-size: 20rpx;
  color: $gds-text-light;
  padding: 8rpx;
  line-height: 1.5;
}

.submit-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  height: 110rpx;
  padding: 0 28rpx calc(8rpx + env(safe-area-inset-bottom));
  background-color: #fff;
  box-shadow: $gds-shadow-up;

  .s-amount {
    flex: 1;
    display: flex;
    align-items: baseline;

    .s-label {
      font-size: 22rpx;
      color: $gds-text-light;
      margin-right: 10rpx;
    }

    .s-num {
      font-size: 36rpx;
      font-weight: 700;
      color: $gds-danger;
    }
  }

  .s-btn {
    width: 320rpx;
    height: 84rpx;
    line-height: 84rpx;
    text-align: center;
    border-radius: 999rpx;
    background: linear-gradient(90deg, $gds-primary, $gds-primary-deep);
    color: #fff;
    font-size: 30rpx;
    font-weight: 600;
  }
}

.done-mask {
  position: fixed;
  inset: 0;
  z-index: 100;
  background-color: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;

  .done-sheet {
    width: 560rpx;
    background-color: #fff;
    border-radius: 28rpx;
    padding: 50rpx 40rpx 40rpx;
    display: flex;
    flex-direction: column;
    align-items: center;

    .d-ico {
      width: 96rpx;
      height: 96rpx;
      line-height: 96rpx;
      text-align: center;
      border-radius: 50%;
      background-color: $gds-primary-light;
      color: $gds-primary;
      font-size: 56rpx;
    }

    .d-title {
      font-size: 32rpx;
      font-weight: 700;
      color: $gds-text;
      margin-top: 24rpx;
    }

    .d-sub {
      font-size: 24rpx;
      color: $gds-text-light;
      margin-top: 12rpx;
    }

    .d-yard {
      font-size: 24rpx;
      color: $gds-text-light;
      margin-top: 8rpx;
    }

    .d-btns {
      display: flex;
      width: 100%;
      margin-top: 36rpx;

      .d-btn {
        flex: 1;
        height: 80rpx;
        line-height: 80rpx;
        text-align: center;
        border-radius: 999rpx;
        background: linear-gradient(90deg, $gds-primary, $gds-primary-deep);
        color: #fff;
        font-size: 28rpx;

        &.ghost {
          background: #fff;
          color: $gds-primary;
          border: 2rpx solid $gds-primary;
          margin-right: 20rpx;
        }
      }
    }
  }
}

.home-fab {
  position: fixed;
  right: 30rpx;
  bottom: 140rpx;
  z-index: 60;
  width: 84rpx;
  height: 84rpx;
  border-radius: 50%;
  background-color: rgba(255, 255, 255, 0.92);
  box-shadow: 0 6rpx 20rpx rgba(0, 0, 0, 0.16);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 40rpx;
  border: 1rpx solid #f0eee8;

  &:active {
    transform: scale(0.94);
  }
}
</style>
