<template>
  <view class="gds-calendar">
    <!-- 月份切换 -->
    <view class="cal-head">
      <view class="nav" :class="{ disabled: monthIndex <= 0 }" @tap="prevMonth">‹</view>
      <text class="ym">{{ curYear }} 年 {{ curMonth }} 月</text>
      <view class="nav" :class="{ disabled: monthIndex >= maxMonthIndex }" @tap="nextMonth">›</view>
    </view>

    <!-- 星期表头 -->
    <view class="week-head">
      <text v-for="w in WEEK" :key="w" class="wh">{{ w }}</text>
    </view>

    <!-- 日期格子 -->
    <view class="grid">
      <view
        v-for="(cell, i) in monthCells"
        :key="i"
        class="cell"
        :class="[cell.status, { sel: cell.selected, empty: cell.empty }]"
        @tap="onPick(cell)"
      >
        <text v-if="!cell.empty" class="d">{{ cell.day }}</text>
        <text v-if="!cell.empty && cell.status === 'full'" class="mark">满</text>
        <text v-else-if="!cell.empty && cell.status === 'booked'" class="mark">订</text>
      </view>
    </view>

    <!-- 图例 -->
    <view class="legend">
      <text class="lg"><i class="dot av"></i>可预定</text>
      <text class="lg"><i class="dot bk"></i>他人已订</text>
      <text class="lg"><i class="dot fl"></i>已满</text>
      <text class="lg"><i class="dot sl"></i>已选</text>
    </view>

    <!-- 选中提示 -->
    <view v-if="selectedDate" class="picked">
      已选入住日期：<text class="pd">{{ selectedDate }}</text>
    </view>
    <view v-else class="picked hint">请点选入住日期（灰色为不可预定）</view>
  </view>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { getYardCalendar } from '@/api/yard'

const props = defineProps({
  yardId: { type: String, default: '' },
  /** 已选日期（v-model:selected） */
  selected: { type: String, default: '' },
  /** 查询天数 */
  days: { type: Number, default: 90 },
})
const emit = defineEmits(['update:selected', 'pick'])

const WEEK = ['日', '一', '二', '三', '四', '五', '六']

const calendar = ref([])        // 平铺的日状态列表
const monthIndex = ref(0)       // 相对本月偏移
const selectedDate = ref(props.selected)

/** 基准月（首次加载时的当前月） */
const baseDate = ref(new Date())
const maxMonthIndex = computed(() => {
  if (!calendar.value.length) return 2
  const last = new Date(calendar.value[calendar.value.length - 1].ts)
  return (last.getFullYear() - baseDate.value.getFullYear()) * 12 + (last.getMonth() - baseDate.value.getMonth())
})

const curYear = computed(() => {
  const d = new Date(baseDate.value.getFullYear(), baseDate.value.getMonth() + monthIndex.value, 1)
  return d.getFullYear()
})
const curMonth = computed(() => {
  const d = new Date(baseDate.value.getFullYear(), baseDate.value.getMonth() + monthIndex.value, 1)
  return d.getMonth() + 1
})

/** 生成本月格子（含前置空白） */
const monthCells = computed(() => {
  const first = new Date(curYear.value, curMonth.value - 1, 1)
  const lead = first.getDay()
  const daysInMonth = new Date(curYear.value, curMonth.value, 0).getDate()
  const map = {}
  calendar.value.forEach((d) => { map[d.date] = d })

  const cells = []
  for (let i = 0; i < lead; i++) cells.push({ empty: true })
  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${curYear.value}-${String(curMonth.value).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    const info = map[dateStr]
    const status = info ? info.status : 'available'
    cells.push({
      day,
      date: dateStr,
      status: status === 'past' ? 'past' : status,
      selected: dateStr === selectedDate.value,
    })
  }
  return cells
})

async function load() {
  if (!props.yardId) return
  try {
    const res = await getYardCalendar(props.yardId, props.days)
    calendar.value = res.days || []
  } catch (e) {
    console.error('[calendar] 加载失败', e)
  }
}

function onPick(cell) {
  if (cell.empty) return
  if (cell.status === 'full' || cell.status === 'past' || cell.status === 'booked') {
    const msg = cell.status === 'booked' ? '该日已被预定' : cell.status === 'full' ? '该日已满' : '不可选择'
    uni.showToast({ title: msg, icon: 'none' })
    return
  }
  selectedDate.value = cell.date
  emit('update:selected', cell.date)
  emit('pick', cell.date)
}

function prevMonth() {
  if (monthIndex.value > 0) monthIndex.value--
}
function nextMonth() {
  if (monthIndex.value < maxMonthIndex.value) monthIndex.value++
}

watch(() => props.selected, (v) => { selectedDate.value = v })
watch(() => props.yardId, load, { immediate: true })
</script>

<style lang="scss" scoped>
.gds-calendar {
  background: #fff;
  border-radius: 16rpx;
  padding: 20rpx 18rpx;

  .cal-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 16rpx;

    .ym {
      font-size: 29rpx;
      font-weight: 600;
      color: #2b2b26;
    }
    .nav {
      width: 56rpx;
      height: 56rpx;
      line-height: 52rpx;
      text-align: center;
      font-size: 36rpx;
      color: #2f6b4f;
      border-radius: 50%;
      background: #eef4f0;

      &.disabled {
        color: #cfcabd;
        background: #f5f3ee;
      }
    }
  }

  .week-head {
    display: flex;
    margin-bottom: 8rpx;

    .wh {
      flex: 1;
      text-align: center;
      font-size: 22rpx;
      color: #9c968b;
    }
  }

  .grid {
    display: flex;
    flex-wrap: wrap;
  }

  .cell {
    width: 14.285%;
    height: 88rpx;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    position: relative;

    .d {
      font-size: 27rpx;
      color: #2b2b26;
    }
    .mark {
      font-size: 17rpx;
      line-height: 1;
      margin-top: 2rpx;
      color: #b0aa9c;
    }

    &.empty { visibility: hidden; }

    &.past .d { color: #cdc8bc; }

    &.booked {
      .d { color: #b0aa9c; }
      .mark { color: #c8a15a; }
    }

    &.full {
      .d { color: #c9c4b8; }
      .mark { color: #d9534f; }
    }

    &.available {
      .d { color: #2b2b26; font-weight: 500; }
    }

    &.sel {
      background: #2f6b4f;
      border-radius: 14rpx;
      .d { color: #fff; font-weight: 600; }
      .mark { color: #d9e8df; }
    }
  }

  .legend {
    display: flex;
    gap: 22rpx;
    padding: 16rpx 4rpx 4rpx;
    border-top: 1rpx solid #f0ede6;
    margin-top: 10rpx;

    .lg {
      font-size: 21rpx;
      color: #8a857a;
      display: flex;
      align-items: center;

      .dot {
        width: 14rpx;
        height: 14rpx;
        border-radius: 4rpx;
        margin-right: 8rpx;
        display: inline-block;

        &.av { background: #2f6b4f; }
        &.bk { background: #e0c98a; }
        &.fl { background: #e8a9a5; }
        &.sl { background: #2f6b4f; border: 2rpx solid #fff; box-shadow: 0 0 0 1rpx #2f6b4f; }
      }
    }
  }

  .picked {
    margin-top: 16rpx;
    font-size: 25rpx;
    color: #3e3e38;

    &.hint { color: #9c968b; font-size: 23rpx; }

    .pd {
      color: #2f6b4f;
      font-weight: 600;
    }
  }
}
</style>
