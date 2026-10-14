<template>
  <view class="gds-reviews">
    <!-- 评价概览 -->
    <view class="rv-summary">
      <view class="sum-left">
        <text class="sum-avg">{{ summary.avg || '5.0' }}</text>
        <view class="sum-stars">
          <text v-for="n in 5" :key="n" class="s-star" :class="{ on: n <= Math.round(Number(summary.avg || 5)) }">★</text>
        </view>
        <text class="sum-count">{{ summary.total || 0 }} 条评价</text>
      </view>
      <view class="sum-right">
        <view class="sum-rate">
          <text class="sr-num">{{ summary.goodRate || 100 }}%</text>
          <text class="sr-label">好评率</text>
        </view>
        <view class="sum-rate">
          <text class="sr-num">{{ summary.withImage || 0 }}</text>
          <text class="sr-label">带图晒单</text>
        </view>
      </view>
    </view>

    <!-- 筛选 -->
    <view class="rv-tabs">
      <view class="rv-tab" :class="{ on: filter === 'all' }" @tap="switchFilter('all')">
        全部 ({{ summary.total || 0 }})
      </view>
      <view class="rv-tab" :class="{ on: filter === 'image' }" @tap="switchFilter('image')">
        有图 ({{ summary.withImage || 0 }})
      </view>
    </view>

    <!-- 列表 -->
    <view v-if="list.length" class="rv-list">
      <view v-for="r in list" :key="r.id" class="rv-item">
        <view class="rv-head">
          <image class="rv-avatar" :src="r.avatar" mode="aspectFill" />
          <view class="rv-user">
            <text class="rv-name">{{ r.user }}</text>
            <view class="rv-stars">
              <text v-for="n in 5" :key="n" class="rs" :class="{ on: n <= r.rating }">★</text>
            </view>
          </view>
          <text v-if="r.isTop" class="rv-top">精选</text>
          <text class="rv-time">{{ timeAgo(r.createdAt) }}</text>
        </view>

        <text class="rv-content">{{ r.content }}</text>

        <view v-if="r.images && r.images.length" class="rv-imgs">
          <image
            v-for="(im, i) in r.images"
            :key="i"
            class="rv-img"
            :src="im"
            mode="aspectFill"
            @tap="previewImages(r.images, i)"
          />
        </view>

        <view v-if="r.skuName" class="rv-sku">规格：{{ r.skuName }}</view>
      </view>
    </view>

    <gds-empty v-else icon="💬" text="还没有评价，来做第一个" />
  </view>
</template>

<script setup>
import { ref, watch } from 'vue'
import { getFoodReviews } from '@/api/food'

const props = defineProps({
  foodId: { type: String, default: '' },
})

const list = ref([])
const summary = ref({ total: 0, avg: '5.0', goodRate: 100, withImage: 0 })
const filter = ref('all')

watch(
  () => props.foodId,
  (id) => { if (id) load() },
  { immediate: true }
)

async function load() {
  try {
    const res = await getFoodReviews(props.foodId, { filter: filter.value === 'image' ? 'image' : undefined })
    list.value = (res && res.list) || []
    summary.value = (res && res.summary) || summary.value
  } catch (e) {
    list.value = []
  }
}

function switchFilter(f) {
  if (filter.value === f) return
  filter.value = f
  load()
}

function previewImages(imgs, i) {
  uni.previewImage({ urls: imgs, current: i })
}

function timeAgo(ts) {
  if (!ts) return ''
  const diff = Date.now() - ts
  const m = Math.floor(diff / 60000)
  if (m < 1) return '刚刚'
  if (m < 60) return `${m} 分钟前`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} 小时前`
  const d = Math.floor(h / 24)
  if (d < 30) return `${d} 天前`
  const mo = Math.floor(d / 30)
  if (mo < 12) return `${mo} 个月前`
  return `${Math.floor(mo / 12)} 年前`
}
</script>

<style lang="scss" scoped>
.gds-reviews {
  padding: 0 24rpx;
}

/* Summary */
.rv-summary {
  display: flex;
  align-items: center;
  padding: 32rpx 28rpx;
  background-color: #fff;
  border-radius: $gds-radius;
  box-shadow: $gds-shadow;
}
.sum-left {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}
.sum-avg {
  font-size: 64rpx;
  font-weight: 700;
  color: $gds-primary;
  line-height: 1;
}
.sum-stars {
  margin-top: 10rpx;
}
.s-star {
  font-size: 24rpx;
  color: #ddd;
  margin-right: 4rpx;

  &.on {
    color: $gds-accent;
  }
}
.sum-count {
  margin-top: 10rpx;
  font-size: 22rpx;
  color: $gds-text-light;
}
.sum-right {
  display: flex;
  align-items: center;
}
.sum-rate {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0 26rpx;
  position: relative;

  & + .sum-rate::before {
    content: '';
    position: absolute;
    left: 0;
    top: 50%;
    width: 1rpx;
    height: 44rpx;
    transform: translateY(-50%);
    background-color: $gds-border;
  }
}
.sr-num {
  font-size: 34rpx;
  font-weight: 700;
  color: $gds-text;
}
.sr-label {
  margin-top: 6rpx;
  font-size: 21rpx;
  color: $gds-text-sub;
}

/* Tabs */
.rv-tabs {
  display: flex;
  margin-top: 22rpx;
}
.rv-tab {
  padding: 12rpx 28rpx;
  margin-right: 16rpx;
  font-size: 25rpx;
  color: $gds-text-sub;
  background-color: #fff;
  border-radius: 100rpx;
  border: 1rpx solid $gds-border;

  &.on {
    color: #fff;
    background-color: $gds-primary;
    border-color: $gds-primary;
  }
}

/* List */
.rv-list {
  margin-top: 22rpx;
}
.rv-item {
  padding: 26rpx 24rpx;
  background-color: #fff;
  border-radius: $gds-radius;
  margin-bottom: 18rpx;
  box-shadow: $gds-shadow;
}
.rv-head {
  display: flex;
  align-items: center;
}
.rv-avatar {
  width: 68rpx;
  height: 68rpx;
  border-radius: 50%;
  background-color: #efece5;
  flex-shrink: 0;
}
.rv-user {
  flex: 1;
  margin-left: 18rpx;
}
.rv-name {
  font-size: 26rpx;
  font-weight: 600;
  color: $gds-text;
}
.rv-stars {
  margin-top: 4rpx;
}
.rs {
  font-size: 21rpx;
  color: #ddd;
  margin-right: 2rpx;

  &.on {
    color: $gds-accent;
  }
}
.rv-top {
  padding: 4rpx 12rpx;
  font-size: 19rpx;
  color: #fff;
  background-color: $gds-accent;
  border-radius: 6rpx;
  margin-right: 12rpx;
}
.rv-time {
  font-size: 21rpx;
  color: $gds-text-light;
}
.rv-content {
  display: block;
  margin-top: 18rpx;
  font-size: 26rpx;
  color: $gds-text;
  line-height: 1.65;
}
.rv-imgs {
  display: flex;
  flex-wrap: wrap;
  margin-top: 16rpx;
}
.rv-img {
  width: 180rpx;
  height: 180rpx;
  border-radius: $gds-radius-sm;
  margin-right: 14rpx;
  margin-bottom: 14rpx;
  background-color: #efece5;
}
.rv-sku {
  margin-top: 8rpx;
  font-size: 21rpx;
  color: $gds-text-light;
}
</style>
