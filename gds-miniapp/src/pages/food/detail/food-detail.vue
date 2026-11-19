<template>
  <view class="gds-page food-detail">
    <template v-if="food">
      <!-- 轮播图 -->
      <swiper class="swiper" :indicator-dots="food.images.length > 1" indicator-active-color="#2e6b4f" :autoplay="false">
        <swiper-item v-for="(img, i) in shownImages" :key="i">
          <image class="slide-img" :src="img" mode="aspectFill" @error="onSlideErr(i)" />
        </swiper-item>
      </swiper>

      <!-- 价格区 -->
      <view class="price-row">
        <template v-if="food.isGroup">
          <text class="gp">团购价 ¥{{ $fmt.formatPrice(food.groupPrice) }}</text>
          <text class="single">单买 ¥{{ $fmt.formatPrice(food.price) }}</text>
        </template>
        <template v-else>
          <text class="gp">¥{{ $fmt.formatPrice(food.price) }}</text>
        </template>
        <text v-if="food.originPrice" class="origin">¥{{ $fmt.formatPrice(food.originPrice) }}</text>
        <text v-if="food.isGroup" class="group-tag">{{ food.groupMin }}人成团</text>
      </view>

      <view class="name">{{ food.name }}</view>
      <view class="sub">
        <text>已售 {{ $fmt.formatCount(food.sales) }}</text>
        <text class="dot">·</text>
        <text>产地 {{ food.origin }}</text>
      </view>

      <!-- 标签 -->
      <view class="tags">
        <text v-for="t in food.tags" :key="t" class="tag">{{ t }}</text>
      </view>

      <!-- 生成分享海报 -->
      <view class="poster-entry" @tap="showPoster = true">
        <text class="pe-ico">🎨</text>
        <text class="pe-txt">生成分享海报</text>
        <text class="pe-arr">›</text>
      </view>

      <!-- 共港标准说明入口（仅共港类商品展示） -->
      <view
        v-if="food.category === 'gonggang'"
        class="gg-entry"
        @tap="goGonggang"
      >
        <text class="ge-ico">🥬</text>
        <view class="ge-body">
          <text class="ge-title">共港标准 · 同线同标同质</text>
          <text class="ge-sub">6h 冷链 · 68 项农残 · 批批留样可追溯</text>
        </view>
        <text class="ge-arr">›</text>
      </view>

      <!-- 检测报告信任背书 -->
      <view v-if="food.reports && food.reports.length" class="report">
        <view class="r-head">
          <text class="r-title">勤邦检测 · 信任背书</text>
          <text class="r-sub">{{ food.reports.length }} 份报告可查</text>
        </view>
        <view v-for="(r, i) in food.reports" :key="i" class="r-item" @tap="viewReport(r)">
          <view class="r-left">
            <text class="r-name">{{ r.title }}</text>
            <text class="r-no">{{ r.org }} · {{ r.reportNo }} · {{ r.date }}</text>
          </view>
          <view class="r-result" :class="{ ok: r.result === '合格' }">{{ r.result }}</view>
        </view>
      </view>

      <!-- 图文详情 -->
      <view class="desc-block">
        <view class="b-title">商品详情</view>
        <text class="b-desc">{{ food.desc }}</text>
      </view>

      <!-- 用户评价 / 晒单 -->
      <view class="review-block">
        <view class="rv-head-bar">
          <text class="rb-title">用户评价</text>
        </view>
        <gds-reviews :food-id="food.id" />
      </view>

      <view class="bottom-gap" />
    </template>

    <gds-empty
      v-else-if="!loading"
      icon="🌾"
      text="商品不存在或已下架"
      sub-text="可能链接已失效，去看看其他健康食材吧"
      btn-text="去逛食材"
      @action="goFoodList"
    />
    <gds-empty v-else icon="🌾" text="商品加载中…" />

    <!-- 底部操作栏 -->
    <view v-if="food" class="footbar">
      <view class="f-cart" @tap="goCart">
        <text class="ico">🛒</text>
        <text v-if="cartStore.totalCount" class="badge">{{ cartStore.totalCount > 99 ? '99+' : cartStore.totalCount }}</text>
      </view>
      <view class="f-fav" :class="{ active: food.favorited }" @tap="onFavorite">
        <text class="ico">{{ food.favorited ? '★' : '☆' }}</text>
      </view>
      <view class="f-cs" @tap="contact">客服</view>
      <view class="f-actions">
        <view class="f-btn is-plain" @tap="openSku">加入购物车</view>
        <view class="f-btn" @tap="openSku">立即购买</view>
      </view>
    </view>

    <!-- SKU 弹层 -->
    <gds-sku-popup
      v-if="food"
      :show="showSku"
      :food="food"
      mode="both"
      @close="showSku = false"
      @add-cart="onAddCart"
      @buy="onBuy"
    />

    <!-- 回首页悬浮按钮（详情页任意位置一键回首页） -->
    <view class="home-fab" @tap="goHome">
      <text class="ico">🏠</text>
    </view>

    <!-- 分享海报 -->
    <gds-share-poster
      v-model:show="showPoster"
      :data="posterData"
    />
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad, onShareAppMessage } from '@dcloudio/uni-app'
import { getFoodDetail } from '@/api/food'
import { toggleFavorite } from '@/api/favorite'
import { useCartStore } from '@/store/cart'
import { requireRole } from '@/utils/auth'
import { track } from '@/utils/track'
import { pushHistory } from '@/utils/history'
import { pickFallback } from '@/utils/img'
import * as fmt from '@/utils/format'

/** 轮播图加载失败兜底：按下标记录，回落到本地占位图 */
const slideErr = ref({})
function onSlideErr(i) {
  slideErr.value = { ...slideErr.value, [i]: true }
}
const shownImages = computed(() => {
  const f = food.value || {}
  const list = (f.images && f.images.length) ? f.images : ['']
  return list.map((u, i) => (slideErr.value[i] || !u ? pickFallback(`${f.id || f.name || 'gds'}-${i}`) : u))
})

const cartStore = useCartStore()
const id = ref('')
const food = ref(null)
const loading = ref(true)
const showSku = ref(false)
const showPoster = ref(false)

/** 海报数据 */
const posterData = computed(() => {
  const f = food.value || {}
  return {
    type: 'food',
    title: f.name || '',
    sub: `${f.origin || '亳州'}产 · ${(f.tags || []).slice(0, 3).join(' / ')}`,
    // 数据库存分，海报展示统一传入元字符串，避免显示 1980 而不是 19.80
    price: fmt.formatPrice(f.isGroup ? f.groupPrice : f.price),
    foodId: f.id || id.value,
    cover: (f.images && f.images[0]) || f.cover || '',
    tags: f.tags || [],
    qrText: '微信扫一扫 · 查看商品',
  }
})

onLoad((opt) => {
  // 普通分享链接使用 id；小程序码扫码进入时微信把 scene 放在 scene 参数里
  let scannedId = opt && opt.id ? String(opt.id) : ''
  if (!scannedId && opt && opt.scene) {
    try {
      const scene = decodeURIComponent(String(opt.scene))
      const m = scene.match(/^id=(.+)$/)
      if (m) scannedId = m[1]
    } catch (e) {
      console.warn('[food-detail] 小程序码 scene 解析失败', e)
    }
  }
  id.value = scannedId
  load()
})

async function load() {
  if (!id.value) {
    // 无 id 直接进入（例如刷新页面丢了 query）：不要停在「加载中」，给明确空态
    loading.value = false
    return
  }
  try {
    const f = await getFoodDetail(id.value)
    food.value = f
    track('food_view', { id: id.value, name: f && f.name ? f.name.slice(0, 20) : '' })
    if (f) {
      pushHistory({
        id: f.id,
        type: 'food',
        title: f.name,
        cover: (f.images && f.images[0]) || f.cover || '',
        sub: `${f.origin || '亳州'} · ¥${fmt.formatPrice(f.price)}`,
      })
    }
    uni.setNavigationBarTitle({ title: f.name })
  } catch (e) {
    uni.showToast({ title: '商品不存在', icon: 'none' })
  } finally {
    loading.value = false
  }
}

function goFoodList() {
  uni.switchTab({ url: '/pages/food/index/food-index' })
}

function openSku() {
  showSku.value = true
}

function goCart() {
  uni.navigateTo({ url: '/pages/food/cart/food-cart' })
}

async function onFavorite() {
  if (!food.value) return
  if (!requireRole('interact')) return
  const prev = food.value.favorited
  food.value.favorited = !prev
  try {
    const res = await toggleFavorite('food', food.value.id)
    food.value.favorited = res.favorited
    uni.showToast({ title: res.favorited ? '已收藏' : '已取消收藏', icon: 'none' })
    track('food_favorite', { id: food.value.id, favorited: res.favorited })
  } catch (e) {
    food.value.favorited = prev
    uni.showToast({ title: '操作失败', icon: 'none' })
  }
}

function goHome() {
  uni.switchTab({ url: '/pages/index/index' })
}

function goGonggang() {
  track('gg_entry_click', { from: 'food-detail', id: id.value })
  uni.navigateTo({ url: '/pages/food/gonggang/gonggang-zone' })
}

function onAddCart(payload) {
  if (!requireRole('order')) return
  const sku = (food.value.skus || []).find((s) => s.id === payload.skuId)
  cartStore.addItem({
    foodId: food.value.id,
    skuId: payload.skuId,
    name: food.value.name,
    image: (food.value.images && food.value.images[0]) || '',
    skuName: payload.skuName,
    price: payload.price,
    qty: payload.qty,
    maxStock: sku ? sku.stock : 99,
  })
  showSku.value = false
  track('cart_add', { foodId: food.value.id, skuId: payload.skuId, qty: payload.qty })
  uni.showToast({ title: '已加入购物车', icon: 'success' })
}

function onBuy(payload) {
  if (!requireRole('order')) return
  showSku.value = false
  uni.navigateTo({
    url: `/pages/order/confirm/order-confirm?foodId=${food.value.id}&skuId=${payload.skuId}&qty=${payload.qty}`,
  })
}

function viewReport(r) {
  uni.showModal({
    title: r.title,
    content: `检测机构：${r.org}\n报告编号：${r.reportNo}\n检测日期：${r.date}\n检测结果：${r.result}\n检测项目：${r.items}`,
    showCancel: false,
    confirmText: '知道了',
  })
}

/** 咨询该商品：AI 客服已可用，直接进会话 */
function contact() {
  uni.navigateTo({ url: '/pages/cs/chat/cs-chat' })
}

onShareAppMessage(() => ({
  title: food.value ? food.value.name : '耕读社 · 健康食材',
  path: `/pages/food/detail/food-detail?id=${id.value}`,
}))
</script>

<style lang="scss" scoped>
.food-detail {
  background-color: $gds-bg;
}

.swiper {
  width: 100%;
  height: 750rpx;
  background-color: #efece5;

  .slide-img {
    width: 100%;
    height: 100%;
  }
}

.price-row {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  padding: 24rpx 28rpx 0;
  background-color: #fff;

  .gp {
    font-size: 44rpx;
    font-weight: 700;
    color: $gds-danger;
  }

  .single {
    margin-left: 16rpx;
    font-size: 24rpx;
    color: $gds-text-light;
  }

  .origin {
    margin-left: 14rpx;
    font-size: 24rpx;
    color: $gds-text-light;
    text-decoration: line-through;
  }

  .group-tag {
    margin-left: auto;
    padding: 4rpx 16rpx;
    border-radius: 999rpx;
    background-color: rgba(217, 83, 79, 0.1);
    color: $gds-danger;
    font-size: 22rpx;
  }
}

.name {
  padding: 16rpx 28rpx 0;
  font-size: 34rpx;
  font-weight: 700;
  color: $gds-text;
  line-height: 1.4;
  background-color: #fff;
}

.sub {
  display: flex;
  align-items: center;
  padding: 12rpx 28rpx 0;
  font-size: 24rpx;
  color: $gds-text-light;
  background-color: #fff;

  .dot {
    margin: 0 12rpx;
  }
}

.tags {
  display: flex;
  flex-wrap: wrap;
  padding: 18rpx 28rpx 28rpx;
  background-color: #fff;

  .tag {
    margin: 0 14rpx 10rpx 0;
    padding: 6rpx 18rpx;
    border-radius: 8rpx;
    background-color: #f3f1ea;
    color: $gds-earth;
    font-size: 22rpx;
  }
}

.poster-entry {
  display: flex;
  align-items: center;
  gap: 14rpx;
  margin: 0 0 20rpx;
  padding: 26rpx 28rpx;
  background-color: #fff;

  .pe-ico {
    font-size: 34rpx;
  }
  .pe-txt {
    flex: 1;
    font-size: 27rpx;
    color: #2b2b26;
  }
  .pe-arr {
    font-size: 32rpx;
    color: #c5c0b4;
  }
}

.report {
  margin: 20rpx 0;
  background-color: #fff;
  padding: 24rpx 28rpx;
  .r-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 16rpx;

    .r-title {
      font-size: 28rpx;
      font-weight: 700;
      color: $gds-primary;
    }

    .r-sub {
      font-size: 22rpx;
      color: $gds-text-light;
    }
  }

  .r-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 18rpx 0;
    border-top: 1rpx solid #f3f1ea;

    .r-left {
      display: flex;
      flex-direction: column;

      .r-name {
        font-size: 26rpx;
        color: $gds-text;
      }

      .r-no {
        margin-top: 6rpx;
        font-size: 20rpx;
        color: $gds-text-light;
      }
    }

    .r-result {
      padding: 4rpx 18rpx;
      border-radius: 999rpx;
      background-color: #f0f0f0;
      color: $gds-text-light;
      font-size: 22rpx;

      &.ok {
        background-color: rgba(46, 107, 79, 0.12);
        color: $gds-primary;
        font-weight: 600;
      }
    }
  }
}

.desc-block {
  background-color: #fff;
  padding: 24rpx 28rpx 36rpx;

  .b-title {
    font-size: 28rpx;
    font-weight: 700;
    color: $gds-text;
    margin-bottom: 16rpx;
  }

  .b-desc {
    font-size: 27rpx;
    color: $gds-text-light;
    line-height: 1.8;
  }
}

.bottom-gap {
  height: 140rpx;
}

/* 共港标准入口 */
.gg-entry {
  display: flex;
  align-items: center;
  margin: 20rpx 24rpx 0;
  padding: 26rpx 24rpx;
  background: linear-gradient(135deg, #eaf3ed, #f5f9f6);
  border: 1rpx solid $gds-primary-soft;
  border-radius: $gds-radius;

  .ge-ico {
    font-size: 42rpx;
  }

  .ge-body {
    flex: 1;
    margin-left: 18rpx;
    display: flex;
    flex-direction: column;
  }

  .ge-title {
    font-size: 28rpx;
    font-weight: 600;
    color: $gds-primary-deep;
  }

  .ge-sub {
    margin-top: 6rpx;
    font-size: 22rpx;
    color: $gds-primary;
    opacity: 0.8;
  }

  .ge-arr {
    font-size: 34rpx;
    color: $gds-primary;
  }
}

/* 评价区块 */
.review-block {
  margin-top: 20rpx;
  padding: 26rpx 0 10rpx;

  .rv-head-bar {
    padding: 0 24rpx 20rpx;
  }

  .rb-title {
    font-size: 30rpx;
    font-weight: 700;
    color: $gds-text;
    position: relative;
    padding-left: 20rpx;

    &::before {
      content: '';
      position: absolute;
      left: 0;
      top: 50%;
      transform: translateY(-50%);
      width: 8rpx;
      height: 30rpx;
      background-color: $gds-primary;
      border-radius: 4rpx;
    }
  }
}

  .footbar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 50;
    display: flex;
    align-items: center;
    padding: 14rpx 28rpx calc(14rpx + env(safe-area-inset-bottom));
    background-color: #fff;
    box-shadow: 0 -4rpx 20rpx rgba(0, 0, 0, 0.05);

    .f-cart {
      position: relative;
      width: 88rpx;
      text-align: center;

      .ico {
        font-size: 40rpx;
      }

      .badge {
        position: absolute;
        top: -6rpx;
        right: 12rpx;
        min-width: 30rpx;
        height: 30rpx;
        line-height: 30rpx;
        padding: 0 6rpx;
        border-radius: 999rpx;
        background-color: #d9534f;
        color: #fff;
        font-size: 20rpx;
        text-align: center;
      }
    }

    .f-fav {      position: relative;
      width: 76rpx;
      text-align: center;

      .ico {
        font-size: 40rpx;
        color: #c9c4b8;
      }

      &.active .ico {
        color: #c9a227;
      }
    }

    .f-cs {
      width: 110rpx;
      text-align: center;
      font-size: 24rpx;
      color: $gds-text-light;
    }

  .f-actions {
    flex: 1;
    display: flex;

    .f-btn {
      flex: 1;
      height: 84rpx;
      line-height: 84rpx;
      text-align: center;
      border-radius: 999rpx;
      font-size: 30rpx;
      font-weight: 600;
      color: #fff;
      background-color: $gds-primary;

      &.is-plain {
        background-color: #fff;
        color: $gds-primary;
        border: 2rpx solid $gds-primary;
        margin-right: 20rpx;
      }
    }
  }
}

/* 回首页悬浮按钮：详情页任意位置一键回首页，避开底部购买栏 */
.home-fab {
  position: fixed;
  right: 28rpx;
  bottom: calc(160rpx + env(safe-area-inset-bottom));
  z-index: 80;
  width: 88rpx;
  height: 88rpx;
  border-radius: 999rpx;
  background-color: rgba(46, 107, 79, 0.92);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 6rpx 20rpx rgba(0, 0, 0, 0.2);

  .ico {
    font-size: 40rpx;
  }
}
</style>
