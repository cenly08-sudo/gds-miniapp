<template>
  <view class="gds-page home">
    <!-- 自定义导航：滚动后转实心 -->
    <gds-navbar fixed :solid="navSolid" :title="navSolid ? '耕读社' : ''">
      <view v-if="!navSolid" class="brand">
        <text class="brand-name">耕读社</text>
        <text class="brand-slogan">耕读传家 · 食安为本</text>
      </view>
    </gds-navbar>

    <!-- 顶部 hero（透明导航时作为背景） -->
    <view class="hero" :style="{ paddingTop: appStore.navTotalHeight + 'px' }">
      <view class="hero-bg" />
      <view class="search-row">
        <view class="search" @tap="goSearch">
          <text class="ico">🔍</text>
          <text class="ph">搜食材 / 院子 / 帖子</text>
        </view>
        <view class="cart-entry" @tap="goCart">
          <text class="ico">🛒</text>
          <text v-if="cartStore.totalCount" class="badge">{{ cartStore.totalCount > 99 ? '99+' : cartStore.totalCount }}</text>
        </view>
      </view>
    </view>

    <view class="content">
      <!-- 四大模块入口 -->
      <view class="modules">
        <!-- hover-class：按下即变色，用来区分「tap 被遮挡吞掉」与「跳转失败」 -->
        <view
          v-for="m in modules"
          :key="m.key"
          class="module"
          hover-class="module-hover"
          :hover-stay-time="80"
          @tap="goModule(m)"
        >
          <view class="m-ico" :style="{ backgroundColor: m.bg }">
            <text>{{ m.icon }}</text>
          </view>
          <view class="m-txt">
            <text class="m-name">{{ m.name }}</text>
            <text class="m-desc">{{ m.desc }}</text>
          </view>
        </view>
      </view>

      <!-- 角色后台快捷入口：演示版直接展示，真机不需要再绕到「我的」里找 -->
      <view v-if="USE_MOCK || userStore.role !== 'guest'" class="role-entry" @tap="goMgmt">
        <view class="role-entry-icon">⚙️</view>
        <view class="role-entry-body">
          <text class="role-entry-title">角色管理后台</text>
          <text class="role-entry-desc">当前角色：{{ roleLabel }} · 商品发布 / 发帖审核 / 订单管理</text>
        </view>
        <text class="role-entry-arrow">›</text>
      </view>

      <!-- 耕读广场精选 -->
      <gds-section-title title="耕读广场" sub="优质内容" :more="true" @more="goPlaza" />
      <view v-if="plazaPosts.length" class="waterfall">
        <view class="col">
          <gds-post-card
            v-for="p in plazaPosts.filter((_, i) => i % 2 === 0)"
            :key="p.id"
            :post="p"
            mode="waterfall"
            class="wf-item"
            @open="goPostDetail"
            @like="onLike"
          />
        </view>
        <view class="col">
          <gds-post-card
            v-for="p in plazaPosts.filter((_, i) => i % 2 === 1)"
            :key="p.id"
            :post="p"
            mode="waterfall"
            class="wf-item"
            @open="goPostDetail"
            @like="onLike"
          />
        </view>
      </view>
      <gds-empty v-else icon="🌾" text="广场还没内容，去发第一帖吧" btn-text="去发帖" @action="goPostEdit" />

      <!-- 初级农产品推荐 -->
      <gds-section-title title="道地好物 · 精选" sub="亳州产地 / 勤邦检测" :more="true" @more="goFoods" />
      <scroll-view scroll-x class="hscroll" :show-scrollbar="false">
        <view class="hscroll-inner">
          <view v-for="f in foods" :key="f.id" class="food-card" @tap="goFoodDetail(f)">
            <image class="f-img" :src="(f.images && f.images[0]) || ''" mode="aspectFill" />
            <text class="f-name gds-clamp-2">{{ f.name }}</text>
            <view class="f-meta">
              <text class="f-price">¥{{ $fmt.formatPrice(f.price) }}</text>
              <text class="f-sales">已售{{ $fmt.formatCount(f.sales) }}</text>
            </view>
            <view class="f-cert">
              <text>勤邦检测</text>
            </view>
          </view>
        </view>
      </scroll-view>

      <!-- 耕读小院推荐 -->
      <gds-section-title title="耕读小院" sub="周 / 月 / 年 预定" :more="true" @more="goYards" />
      <scroll-view scroll-x class="hscroll" :show-scrollbar="false">
        <view class="hscroll-inner">
          <view v-for="y in yards" :key="y.id" class="yard-card" @tap="goYardDetail(y)">
            <image class="y-img" :src="y.cover" mode="aspectFill" />
            <view class="y-body">
              <text class="y-name gds-ellipsis">{{ y.name }}</text>
              <text class="y-city">{{ y.city }} · {{ y.area }}㎡</text>
              <view class="y-price">
                <text class="num">¥{{ $fmt.formatPrice(y.priceWeek) }}</text>
                <text class="unit">/周起</text>
              </view>
            </view>
          </view>
        </view>
      </scroll-view>

      <view class="footer-tip">
        <text>耕读社 · 内容聚人 · 食材变现 · 小院承载线下</text>
        <text v-if="USE_MOCK" class="demo-role">演示身份：{{ roleLabel }} · 去「我的」可切换</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad, onShow, onPullDownRefresh, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app'
import { useAppStore } from '@/store/app'
import { useUserStore } from '@/store/user'
import { USE_MOCK } from '@/env'
import { requireRole } from '@/utils/auth'
import { openTab } from '@/utils/tab'
import { useCartStore } from '@/store/cart'
import { getPosts, toggleLike as apiToggleLike } from '@/api/post'
import { getFoods } from '@/api/food'
import { getYards } from '@/api/yard'

const appStore = useAppStore()
const userStore = useUserStore()
const cartStore = useCartStore()
const roleLabel = computed(() => userStore.roleLabel)

function goMgmt() {
  openTab('/pages/mgmt/index/mgmt-index')
}

const navSolid = ref(false)
const plazaPosts = ref([])
const foods = ref([])
const yards = ref([])

const modules = [
  { key: 'space', name: '我的空间', desc: '发帖 · 背景音乐', icon: '🌱', bg: '#e8f0ea', type: 'tab', url: '/pages/space/space' },
  { key: 'plaza', name: '耕读广场', desc: '优质内容聚合', icon: '🏞️', bg: '#f7f0e0', type: 'tab', url: '/pages/plaza/plaza' },
  { key: 'food', name: '健康食材', desc: '共港 · 道地食材', icon: '🌾', bg: '#eef4ee', type: 'tab', url: '/pages/food/index/food-index' },
  { key: 'yard', name: '耕读小院', desc: '乡村院子预定', icon: '🏡', bg: '#f0eae2', type: 'tab', url: '/pages/yard/index/yard-index' },
  { key: 'group', name: '社区团购', desc: '团长开团 · 邻居跟单', icon: '👥', bg: '#f3eee2', type: 'page', url: '/pages/group/group-plaza' },
]

async function loadData() {
  try {
    const [postRes, foodRes, yardRes] = await Promise.all([
      getPosts({ plaza: true, sort: 'hot', pageSize: 6 }),
      getFoods({ category: 'yaoshi', sort: 'sales', pageSize: 6 }),
      getYards({ sort: 'rating', pageSize: 6 }),
    ])
    plazaPosts.value = postRes.list || []
    foods.value = foodRes.list || []
    yards.value = yardRes.list || []
  } catch (e) {
    console.warn('[gds] 首页数据加载失败', e)
  }
}

onLoad(() => {
  console.log('[gds] index onLoad') // 诊断埋点：确认页面脚本已重新加载（排查完可删）
  appStore.initSystemInfo()
  loadData()
})

onShow(() => {
  // 从发帖页返回时刷新
})

onPullDownRefresh(async () => {
  await loadData()
  uni.stopPullDownRefresh()
})

// 滚动：超过 60px 导航栏转实心
import { onPageScroll } from '@dcloudio/uni-app'
onPageScroll((e) => {
  navSolid.value = e.scrollTop > 60
})

function goModule(m) {
  // 诊断埋点：确认宫格 tap 是否真的触发（定位「点击没反应」用，排查完可删）
  console.log('[gds] goModule', m.key, m.type, m.url)
  if (!m.url) {
    // 未配置 url 的模块：不再跳占位页（占位页会让审核认为「功能未开发完备」）
    console.warn('[gds] 首页模块未配置跳转 url:', m.key)
    uni.showToast({ title: `${m.name} 即将上线`, icon: 'none' })
    return
  }
  // 全部统一走 openTab：由它按 tabBar / 普通页自动选 switchTab 或 navigateTo，
  // 并带双向失败兜底，避免任一方向失败时「点了完全没反应」。
  openTab(m.url)
}

// 所有入口统一收口，不再直接调 switchTab / navigateTo（静默失败无法定位）
const goSearch = () => openTab('/pages/search/search')
const goPlaza = () => openTab('/pages/plaza/plaza')
const goPostEdit = () => {
  if (!requireRole('post')) return
  openTab('/pages/post-edit/post-edit')
}
const goFoods = () => openTab('/pages/food/index/food-index')
const goYards = () => openTab('/pages/yard/index/yard-index')
const goCart = () => openTab('/pages/food/cart/food-cart')

function goPostDetail(p) {
  openTab(`/pages/post-detail/post-detail?id=${p.id}`)
}

function goFoodDetail(f) {
  openTab(`/pages/food/detail/food-detail?id=${f.id}`)
}

function goYardDetail(y) {
  openTab(`/pages/yard/immersive/yard-immersive?id=${y.id}`)
}

async function onLike(p) {
  if (!requireRole('interact')) return
  try {
    const res = await apiToggleLike(p.id)
    const target = plazaPosts.value.find((x) => x.id === p.id)
    if (target) {
      target.liked = res.liked
      target.likes = res.likes
      target.isInPlaza = res.isInPlaza
    }
  } catch (e) {
    uni.showToast({ title: '操作失败', icon: 'none' })
  }
}

onShareAppMessage(() => ({
  title: '耕读社 · 耕读传家，食安为本',
  path: '/pages/index/index',
}))

onShareTimeline(() => ({
  title: '耕读社 · 耕读传家，食安为本',
}))
</script>

<style lang="scss" scoped>
.home {
  padding-bottom: 40rpx;
}

.brand {
  display: flex;
  flex-direction: column;
  align-items: center;

  .brand-name {
    font-size: 48rpx;
    font-weight: 700;
    color: #fff;
    letter-spacing: 6rpx;
  }

  .brand-slogan {
    font-size: 18rpx;
    color: rgba(255, 255, 255, 0.8);
    letter-spacing: 2rpx;
  }
}

.hero {
  position: relative;
  padding-bottom: 88rpx;

  .hero-bg {
    position: absolute;
    left: 0;
    top: 0;
    right: 0;
    bottom: 0;
    background: linear-gradient(160deg, #2e6b4f 0%, #3f7d5d 55%, #6b9a7c 100%);
    border-radius: 0 0 36rpx 36rpx;
  }

  .search-row {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    padding: 0 28rpx;
  }

  .search {
    position: relative;
    z-index: 2;
    flex: 1;
    height: 76rpx;
    border-radius: 999rpx;
    background-color: rgba(255, 255, 255, 0.95);
    display: flex;
    align-items: center;
    padding: 0 28rpx;
    box-shadow: 0 6rpx 24rpx rgba(0, 0, 0, 0.08);

    .ico {
      font-size: 28rpx;
      margin-right: 12rpx;
    }

    .ph {
      font-size: 26rpx;
      color: $gds-text-light;
    }
  }

  .cart-entry {
    position: relative;
    z-index: 2;
    margin-left: 18rpx;
    width: 76rpx;
    height: 76rpx;
    flex-shrink: 0;
    border-radius: 999rpx;
    background-color: rgba(255, 255, 255, 0.95);
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 6rpx 24rpx rgba(0, 0, 0, 0.08);

    .ico {
      font-size: 36rpx;
    }

    .badge {
      position: absolute;
      top: -4rpx;
      right: -4rpx;
      min-width: 32rpx;
      height: 32rpx;
      line-height: 32rpx;
      padding: 0 6rpx;
      border-radius: 999rpx;
      background-color: #d9534f;
      color: #fff;
      font-size: 20rpx;
      text-align: center;
      box-shadow: 0 2rpx 6rpx rgba(0, 0, 0, 0.2);
    }
  }
}

.content {
  position: relative;
  z-index: 3;
  margin-top: -60rpx;
  padding: 0 28rpx;
}

.modules {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  background-color: $gds-card;
  border-radius: $gds-radius;
  padding: 12rpx;
  box-shadow: $gds-shadow;

  .module {
    width: 50%;
    display: flex;
    align-items: center;
    padding: 20rpx 16rpx;
    border-radius: 16rpx;

    /* 按下反馈：能变绿＝tap 已触发；不变＝有透明层吞了点击 */
    &.module-hover {
      background-color: rgba(46, 107, 79, 0.08);
    }

    .m-ico {
      width: 84rpx;
      height: 84rpx;
      border-radius: 22rpx;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-right: 18rpx;
      flex-shrink: 0;

      text {
        font-size: 40rpx;
      }
    }

    .m-txt {
      display: flex;
      flex-direction: column;
      overflow: hidden;

      .m-name {
        font-size: 28rpx;
        font-weight: 600;
        color: $gds-text;
      }

      .m-desc {
        font-size: 20rpx;
        color: $gds-text-light;
        margin-top: 4rpx;
      }
    }
  }
}

/* 瀑布流 */
.waterfall {
  display: flex;
  justify-content: space-between;

  .col {
    width: 48.5%;
  }

  .wf-item {
    margin-bottom: 20rpx;
  }
}

/* 横向滚动 */
.hscroll {
  width: 100%;
  white-space: nowrap;

  .hscroll-inner {
    display: inline-flex;
    padding-bottom: 8rpx;
  }
}

.food-card {
  position: relative;
  width: 260rpx;
  margin-right: 20rpx;
  background-color: $gds-card;
  border-radius: $gds-radius;
  overflow: hidden;
  box-shadow: $gds-shadow;

  .f-img {
    width: 260rpx;
    height: 260rpx;
    background-color: #efece5;
  }

  .f-name {
    display: block;
    padding: 14rpx 16rpx 0;
    font-size: 26rpx;
    font-weight: 600;
    color: $gds-text;
    line-height: 1.35;
    min-height: 70rpx;
    white-space: normal;
  }

  .f-meta {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    padding: 10rpx 16rpx 16rpx;

    .f-price {
      font-size: 30rpx;
      font-weight: 700;
      color: $gds-danger;
    }

    .f-sales {
      font-size: 20rpx;
      color: $gds-text-light;
    }
  }

  .f-cert {
    position: absolute;
    left: 0;
    top: 186rpx;
    padding: 4rpx 14rpx;
    background-color: rgba(46, 107, 79, 0.9);
    border-radius: 0 999rpx 999rpx 0;

    text {
      font-size: 20rpx;
      color: #fff;
    }
  }
}

.yard-card {
  width: 420rpx;
  margin-right: 20rpx;
  background-color: $gds-card;
  border-radius: $gds-radius;
  overflow: hidden;
  box-shadow: $gds-shadow;

  .y-img {
    width: 420rpx;
    height: 260rpx;
    background-color: #efece5;
  }

  .y-body {
    padding: 18rpx 20rpx 22rpx;

    .y-name {
      display: block;
      font-size: 28rpx;
      font-weight: 600;
      color: $gds-text;
    }

    .y-city {
      display: block;
      font-size: 20rpx;
      color: $gds-text-light;
      margin: 6rpx 0 12rpx;
    }

    .y-price {
      display: flex;
      align-items: baseline;

      .num {
        font-size: 30rpx;
        font-weight: 700;
        color: $gds-danger;
      }

      .unit {
        font-size: 20rpx;
        color: $gds-text-light;
        margin-left: 6rpx;
      }
    }
  }
}

.role-entry {
  display: flex;
  align-items: center;
  margin-top: 24rpx;
  padding: 24rpx 28rpx;
  background: #f5f0e5;
  border: 1rpx solid rgba(200, 161, 90, 0.35);
  border-radius: $gds-radius;
  box-shadow: $gds-shadow;

  &:active {
    opacity: 0.82;
  }

  .role-entry-icon {
    width: 64rpx;
    height: 64rpx;
    line-height: 64rpx;
    text-align: center;
    margin-right: 18rpx;
    border-radius: 18rpx;
    background: #fff;
    font-size: 34rpx;
  }

  .role-entry-body {
    flex: 1;
    display: flex;
    flex-direction: column;
  }

  .role-entry-title {
    font-size: 29rpx;
    font-weight: 600;
    color: $gds-text;
  }

  .role-entry-desc {
    margin-top: 5rpx;
    font-size: 22rpx;
    color: $gds-text-light;
  }

  .role-entry-arrow {
    margin-left: 14rpx;
    font-size: 36rpx;
    color: $gds-text-light;
  }
}

.footer-tip {
  text-align: center;
  padding: 50rpx 0 20rpx;

  text {
    display: block;
    font-size: 22rpx;
    color: $gds-text-light;
    letter-spacing: 1rpx;
  }

  .demo-role {
    margin-top: 12rpx;
    color: $gds-primary;
  }
}
</style>
