<template>
  <view class="gds-page mgmt-goods">
    <!-- 顶部：标题 + 新建 -->
    <view class="head">
      <text class="title">商品管理</text>
      <view class="add-btn" :class="{ disabled: !shopOpen }" @tap="goCreate">+ 新建商品</view>
    </view>

    <!-- 资质闸门：未通过店铺审核不得上架经营 -->
    <view v-if="!shopOpen" class="gate">
      <text class="g-title">{{ gateTitle }}</text>
      <text class="g-desc">{{ gateDesc }}</text>
      <text class="g-btn" @tap="goShopApply">{{ shopStatus === 'none' ? '去提交资质' : '查看进度' }}</text>
    </view>

    <!-- 经营概览 -->
    <view class="stats">
      <view class="st" @tap="pickShelf('on')">
        <text class="n">{{ stats.onSale }}</text>
        <text class="k">在售</text>
      </view>
      <view class="st" @tap="pickShelf('off')">
        <text class="n">{{ stats.offShelf }}</text>
        <text class="k">已下架</text>
      </view>
      <view class="st" @tap="pickStock()">
        <text class="n" :class="{ warn: stats.lowStock > 0 }">{{ stats.lowStock }}</text>
        <text class="k">库存预警</text>
      </view>
      <view class="st">
        <text class="n">{{ stats.totalSales }}</text>
        <text class="k">累计销量</text>
      </view>
    </view>

    <!-- 搜索 -->
    <view class="search">
      <input
        v-model="keyword"
        class="search-input"
        placeholder="搜索商品名称"
        confirm-type="search"
        @confirm="reload"
        @input="onInput"
      />
      <text v-if="keyword" class="clear" @tap="clearKeyword">✕</text>
    </view>

    <!-- 分类 -->
    <scroll-view class="tabs" scroll-x>
      <view
        v-for="c in categories"
        :key="c.key"
        class="tab"
        :class="{ on: c.key === category }"
        @tap="pickCategory(c.key)"
      >{{ c.name }}</view>
    </scroll-view>

    <!-- 状态 + 排序 -->
    <view class="filter">
      <view class="f-left">
        <text
          v-for="s in shelves"
          :key="s.key"
          class="chip"
          :class="{ on: s.key === shelf }"
          @tap="pickShelf(s.key)"
        >{{ s.name }}</text>
      </view>
      <picker mode="selector" :range="sorts" range-key="name" :value="sortIdx" @change="onSortChange">
        <text class="sorter">{{ sortName }} ▾</text>
      </picker>
    </view>

    <!-- 列表 -->
    <view v-if="loading && !list.length" class="tip">加载中…</view>
    <view v-for="f in list" :key="f.id" class="row">
      <image class="cover" :src="coverOf(f)" mode="aspectFill" />
      <view class="info">
        <view class="name-line">
          <text class="name">{{ f.name }}</text>
          <text v-if="isLowStock(f)" class="badge-warn">库存紧</text>
        </view>
        <text class="meta">{{ categoryName(f.category) }} · ¥{{ $fmt.formatPrice(f.price) }}</text>
        <text class="meta">库存 {{ f.stock || 0 }} · 销量 {{ f.sales || 0 }}</text>
        <text class="meta" :class="f.onShelf ? 'on' : 'off'">{{ f.onShelf ? '在售中' : '已下架' }}</text>
      </view>
      <view class="ops">
        <text class="op" @tap="toggle(f)">{{ f.onShelf ? '下架' : '上架' }}</text>
        <text class="op" @tap="edit(f)">编辑</text>
        <text class="op del" @tap="remove(f)">删除</text>
      </view>
    </view>
    <gds-empty v-if="!loading && !list.length" icon="🛒" :text="emptyText" />

    <!-- 数据迁移入口：灌种子进来的商品没有归属，管理员认领后即可管理 -->
    <view v-if="!loading && !list.length && isAdmin" class="claim">
      <text class="c-title">还没看到商品？</text>
      <text class="c-desc">云库里早期灌入的种子数据尚未归属到任何店铺。点下方按钮认领到当前管理员账号，认领后即可正常管理。</text>
      <text class="c-btn" @tap="claim">认领无归属商品</text>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, reactive } from 'vue'
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/user'
import { FOOD_CATEGORIES } from '@/constants'
import { pickFallback } from '@/utils/img'
import { getMgmtGoods, toggleShelf as toggleShelfApi, removeMgmtGood, calcGoodsStats, claimMgmtGoods } from '@/pages/mgmt/api'

const STOCK_WARN_LINE = 10

const userStore = useUserStore()
const list = ref([])
const loading = ref(false)
const keyword = ref('')
const category = ref('all')
const shelf = ref('all')
const stock = ref('') // 'low' = 只看库存预警
const sort = ref('new')

const stats = reactive({
  total: 0, onSale: 0, offShelf: 0, lowStock: 0, totalSales: 0, totalStockValue: 0,
})

const categories = FOOD_CATEGORIES
const shelves = [
  { key: 'all', name: '全部' },
  { key: 'on', name: '在售' },
  { key: 'off', name: '下架' },
]
const sorts = [
  { key: 'new', name: '最新优先' },
  { key: 'sales', name: '销量优先' },
  { key: 'stock', name: '库存升序' },
  { key: 'price', name: '价格优先' },
]
const sortIdx = computed(() => sorts.findIndex((s) => s.key === sort.value))
const sortName = computed(() => (sorts.find((s) => s.key === sort.value) || sorts[0]).name)

/* ---------------- 店铺资质闸 ---------------- */
const shopStatus = computed(() => (userStore.userInfo && userStore.userInfo.shopStatus) || 'none')
// 管理员可代管，不受自己的店铺状态限制
const shopOpen = computed(() => userStore.role === 'admin' || shopStatus.value === 'open')

const GATE_TEXT = {
  none: { t: '尚未开通店铺', d: '提交店铺资质并通过审核后，即可上架和管理自己的商品。' },
  pending: { t: '店铺资质审核中', d: '平台会在 1-3 个工作日内反馈，审核通过即可上架商品。' },
  rejected: { t: '店铺资质未通过', d: '请检查提交的资料（尤其是营业执照）后重新申请。' },
  closed: { t: '店铺已关停', d: '如需恢复经营请联系平台管理员。' },
}
const gateTitle = computed(() => (GATE_TEXT[shopStatus.value] || GATE_TEXT.none).t)
const gateDesc = computed(() => (GATE_TEXT[shopStatus.value] || GATE_TEXT.none).d)

const emptyText = computed(() => {
  if (keyword.value || category.value !== 'all' || shelf.value !== 'all') return '没有符合条件的商品'
  return '还没有商品，点右上角新建'
})

// 管理员才显示「认领无归属商品」入口：普通店主认领会拿走别人的数据
const isAdmin = computed(() => userStore.role === 'admin')

/* ---------------- 取值 ---------------- */
const coverOf = (f) => (f.images && f.images[0]) || pickFallback(f.id || f.name)
const isLowStock = (f) => (Number(f.stock) || 0) <= (Number(f.stockWarn) || STOCK_WARN_LINE)
const categoryName = (key) => {
  const c = FOOD_CATEGORIES.find((x) => x.key === key)
  return c ? c.name : key || '未分类'
}

/* ---------------- 数据 ---------------- */
let inputTimer = null
function onInput() {
  clearTimeout(inputTimer)
  inputTimer = setTimeout(reload, 300)
}

async function load() {
  loading.value = true
  try {
    const r = await getMgmtGoods({
      keyword: keyword.value.trim(),
      category: category.value,
      shelf: shelf.value,
      stock: stock.value,
      sort: sort.value,
      stockWarnLine: STOCK_WARN_LINE,
    })
    list.value = r.list || []
    Object.assign(stats, r.stats || calcGoodsStats(list.value, STOCK_WARN_LINE))
  } catch (e) {
    uni.showToast({ title: (e && e.message) || '加载失败', icon: 'none' })
    list.value = []
  } finally {
    loading.value = false
    uni.stopPullDownRefresh()
  }
}

function reload() {
  load()
}

function clearKeyword() {
  keyword.value = ''
  reload()
}

function pickCategory(key) {
  category.value = key
  reload()
}

/** 点统计卡直接跳到对应筛选态，再点一次回到全部 */
function pickShelf(key) {
  shelf.value = shelf.value === key ? 'all' : key
  reload()
}

/** 点「库存预警」卡切换只看预警商品 */
function pickStock() {
  stock.value = stock.value === 'low' ? '' : 'low'
  reload()
}

function onSortChange(e) {
  sort.value = sorts[e.detail.value].key
  reload()
}

/* ---------------- 操作 ---------------- */
async function toggle(f) {
  const next = !f.onShelf
  try {
    await toggleShelfApi(f.id, next)
    uni.showToast({ title: next ? '已上架' : '已下架', icon: 'none' })
    reload()
  } catch (e) {
    uni.showToast({ title: (e && e.message) || '操作失败', icon: 'none' })
  }
}

async function remove(f) {
  const ok = await new Promise((resolve) => {
    uni.showModal({
      title: '删除商品',
      content: `确定删除「${f.name}」？删除后前台不再展示，已产生的订单不受影响。`,
      success: ({ confirm }) => resolve(confirm),
      fail: () => resolve(false),
    })
  })
  if (!ok) return
  try {
    await removeMgmtGood(f.id)
    uni.showToast({ title: '已删除', icon: 'success' })
    reload()
  } catch (e) {
    uni.showToast({ title: (e && e.message) || '删除失败', icon: 'none' })
  }
}

/**
 * 认领无归属商品
 * 灌种子进来的 foods 没有 ownerId，严格归属过滤后后台会是空的。
 * 管理员点一次即可把历史商品划到自己名下（云函数侧再校验一次角色）。
 */
async function claim() {
  const ok = await new Promise((resolve) => {
    uni.showModal({
      title: '认领无归属商品',
      content: '将把云库中尚未归属任何店铺的商品划到当前管理员账号名下，认领后即可正常管理。确定继续？',
      success: ({ confirm }) => resolve(confirm),
      fail: () => resolve(false),
    })
  })
  if (!ok) return
  try {
    const r = await claimMgmtGoods()
    const n = Number(r && r.claimed) || 0
    if (!n) {
      uni.showToast({ title: (r && r.message) || '没有需要认领的商品', icon: 'none' })
      return
    }
    uni.showToast({ title: `已认领 ${n} 件`, icon: 'success' })
    reload()
  } catch (e) {
    uni.showToast({ title: (e && e.message) || '认领失败', icon: 'none' })
  }
}

function edit(f) {
  uni.navigateTo({ url: `/pages/mgmt/goods-edit/mgmt-goods-edit?id=${f.id}` })
}

function goCreate() {
  if (!shopOpen.value) {
    uni.showToast({ title: '请先通过店铺资质审核', icon: 'none' })
    return
  }
  uni.navigateTo({ url: '/pages/mgmt/goods-edit/mgmt-goods-edit' })
}

function goShopApply() {
  uni.navigateTo({ url: '/pages/mgmt/shop-apply/mgmt-shop-apply' })
}

onShow(() => load())
onPullDownRefresh(() => load())
</script>

<style lang="scss" scoped>
.mgmt-goods {
  min-height: 100vh;
  background-color: $gds-bg;
  padding-bottom: 60rpx;
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 24rpx 28rpx;
  background-color: $gds-card;
  border-bottom: 1rpx solid $gds-border;

  .title {
    font-size: 30rpx;
    font-weight: 700;
    color: $gds-text;
  }

  .add-btn {
    padding: 12rpx 28rpx;
    border-radius: 999rpx;
    background-color: $gds-primary;
    color: #fff;
    font-size: 24rpx;
    font-weight: 600;

    &.disabled {
      background-color: $gds-border;
      color: $gds-text-light;
    }
  }
}

.gate {
  margin: 20rpx 28rpx;
  padding: 24rpx;
  border-radius: 14rpx;
  background: rgba(217, 119, 6, 0.1);
  border: 1rpx solid rgba(217, 119, 6, 0.3);

  .g-title {
    display: block;
    font-size: 27rpx;
    font-weight: 600;
    color: #854f0b;
  }

  .g-desc {
    display: block;
    margin-top: 8rpx;
    font-size: 23rpx;
    color: #a16207;
    line-height: 1.6;
  }

  .g-btn {
    display: inline-block;
    margin-top: 16rpx;
    padding: 10rpx 28rpx;
    border-radius: 999rpx;
    background: #ba7517;
    color: #fff;
    font-size: 23rpx;
  }
}

.stats {
  display: flex;
  padding: 20rpx 16rpx;
  background-color: $gds-card;

  .st {
    flex: 1;
    text-align: center;

    .n {
      display: block;
      font-size: 34rpx;
      font-weight: 700;
      color: $gds-text;

      &.warn {
        color: $gds-danger;
      }
    }

    .k {
      display: block;
      margin-top: 6rpx;
      font-size: 22rpx;
      color: $gds-text-light;
    }
  }
}

.search {
  position: relative;
  padding: 16rpx 28rpx;
  background-color: $gds-card;
  border-top: 1rpx solid $gds-border;

  .search-input {
    padding: 14rpx 56rpx 14rpx 24rpx;
    border-radius: 999rpx;
    background-color: $gds-bg;
    font-size: 25rpx;
    color: $gds-text;
  }

  .clear {
    position: absolute;
    right: 48rpx;
    top: 50%;
    transform: translateY(-50%);
    font-size: 26rpx;
    color: $gds-text-light;
  }
}

.tabs {
  white-space: nowrap;
  padding: 16rpx 28rpx;
  background-color: $gds-card;
  border-top: 1rpx solid $gds-border;

  .tab {
    display: inline-block;
    margin-right: 16rpx;
    padding: 10rpx 26rpx;
    border-radius: 999rpx;
    background-color: $gds-bg;
    font-size: 24rpx;
    color: $gds-text-light;

    &.on {
      background-color: $gds-primary-light;
      color: $gds-primary;
      font-weight: 600;
    }
  }
}

.filter {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16rpx 28rpx;
  background-color: $gds-card;
  border-bottom: 1rpx solid $gds-border;

  .chip {
    margin-right: 16rpx;
    font-size: 24rpx;
    color: $gds-text-light;

    &.on {
      color: $gds-primary;
      font-weight: 600;
    }
  }

  .sorter {
    font-size: 24rpx;
    color: $gds-text-light;
  }
}

.tip {
  text-align: center;
  padding: 40rpx 0;
  font-size: 24rpx;
  color: $gds-text-light;
}

.row {
  display: flex;
  align-items: flex-start;
  padding: 24rpx 28rpx;
  background: $gds-card;
  border-bottom: 1rpx solid $gds-border;

  .cover {
    width: 130rpx;
    height: 130rpx;
    border-radius: 14rpx;
    flex-shrink: 0;
    background: #eee;
  }

  .info {
    flex: 1;
    margin-left: 20rpx;
    overflow: hidden;
  }

  .name-line {
    display: flex;
    align-items: center;
  }

  .name {
    flex: 1;
    font-size: 28rpx;
    color: $gds-text;
    font-weight: 600;
  }

  .badge-warn {
    margin-left: 10rpx;
    padding: 4rpx 12rpx;
    border-radius: 6rpx;
    background: rgba(217, 75, 74, 0.12);
    color: $gds-danger;
    font-size: 20rpx;
    flex-shrink: 0;
  }

  .meta {
    display: block;
    font-size: 22rpx;
    color: $gds-text-light;
    margin-top: 8rpx;

    &.on {
      color: #2e6b4f;
    }
    &.off {
      color: $gds-text-light;
    }
  }

  .ops {
    display: flex;
    flex-direction: column;
    gap: 10rpx;
    flex-shrink: 0;
  }

  .op {
    font-size: 22rpx;
    padding: 8rpx 18rpx;
    text-align: center;
    border-radius: 999rpx;
    background: $gds-primary-light;
    color: $gds-primary;

    &.del {
      background: rgba(217, 75, 74, 0.1);
      color: $gds-danger;
    }
  }
}

/* 状态 chips 与排序器同行，chips 超出换行 */
.f-left {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  gap: 12rpx;
  min-width: 0;
}

/* 数据迁移提示：云库早期种子数据没有归属时会走这里 */
.claim {
  margin: 24rpx 28rpx;
  padding: 32rpx 28rpx;
  background-color: $gds-card;
  border: 1rpx dashed $gds-border;
  border-radius: 16rpx;
  text-align: center;

  .c-title {
    display: block;
    font-size: 28rpx;
    font-weight: 700;
    color: $gds-text;
    margin-bottom: 12rpx;
  }

  .c-desc {
    display: block;
    font-size: 24rpx;
    line-height: 1.7;
    color: $gds-text-light;
    margin-bottom: 24rpx;
  }

  .c-btn {
    display: inline-block;
    font-size: 26rpx;
    padding: 14rpx 40rpx;
    border-radius: 999rpx;
    background-color: $gds-primary;
    color: #fff;
  }
}
</style>
