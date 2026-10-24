<template>
  <view class="gds-page report">
    <gds-navbar fixed :solid="true" title="检测报告" />

    <view class="content" :style="{ marginTop: appStore.navTotalHeight + 'px' }">
      <!-- 说明 -->
      <view class="notice">
        <text class="n-ico">🧪</text>
        <view class="n-txt">
          <text class="n-t">勤邦检测 · 批次可溯</text>
          <text class="n-s">上架食材均附第三方检测报告，报告随批次更新，扫码或点开即可核对。</text>
        </view>
      </view>

      <!-- 筛选 -->
      <view class="tabs">
        <view
          v-for="t in TABS"
          :key="t.key"
          class="tab"
          :class="{ active: tab === t.key }"
          @tap="tab = t.key"
        >
          {{ t.name }}<text v-if="countOf(t.key)" class="cnt">{{ countOf(t.key) }}</text>
        </view>
      </view>

      <view v-if="loading" class="state"><text class="s-txt">加载中…</text></view>

      <gds-empty
        v-else-if="!curList.length"
        icon="🧪"
        :text="tab === 'mine' ? '暂无已购食材的检测报告' : '暂无可查报告'"
        :sub-text="tab === 'mine' ? '下单购买了食材之后，对应批次的报告会出现在这里' : ''"
        btn-text="去挑选食材"
        @action="goShop"
      />

      <view v-else class="list">
        <view v-for="f in curList" :key="f.id" class="card">
          <view class="hd" @tap="goFood(f)">
            <image class="cover" :src="f.cover || (f.images && f.images[0])" mode="aspectFill" />
            <view class="meta">
              <text class="name gds-ellipsis">{{ f.name }}</text>
              <text class="origin gds-ellipsis">{{ f.origin || '亳州' }} · {{ f.category || '初级农产品' }}</text>
              <view v-if="f.cert" class="cert">
                <text class="c-badge">{{ f.cert.org }}</text>
                <text class="c-no">{{ f.cert.reportNo }}</text>
              </view>
            </view>
            <text class="cnt-badge">{{ f.reports.length }} 份</text>
          </view>

          <view class="reports">
            <view
              v-for="(r, i) in f.reports"
              :key="i"
              class="r-row"
              @tap="viewReport(r, f)"
            >
              <view class="r-left">
                <text class="r-title gds-ellipsis">{{ r.title }}</text>
                <text class="r-sub gds-ellipsis">{{ r.org }} · {{ r.reportNo }}</text>
              </view>
              <text class="r-result" :class="{ ok: r.result === '合格' }">{{ r.result }}</text>
              <text class="r-arrow">›</text>
            </view>
          </view>

          <view v-if="hasBought(f)" class="bought">✓ 你购买过 · {{ f.boughtCount }} 次</view>
        </view>

        <view class="foot-note">
          报告为演示样例数据；正式上线后由供货方按批次上传，报告编号可在检测机构官网核验。
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import gdsNavbar from '@/components/gds-navbar/gds-navbar.vue'
import gdsEmpty from '@/components/gds-empty/gds-empty.vue'
import { useAppStore } from '@/store/app'
import { getFoods } from '@/api/food'
import { getOrders } from '@/api/order'

const appStore = useAppStore()

const TABS = [
  { key: 'mine', name: '我买过的' },
  { key: 'all', name: '全部公示' },
]

const tab = ref('mine')
const loading = ref(true)
const all = ref([]) // 有报告的全部食材
const boughtMap = ref({}) // foodId -> 购买次数

const curList = computed(() =>
  tab.value === 'mine' ? all.value.filter((f) => hasBought(f)) : all.value,
)
const countOf = (key) => (key === 'mine' ? all.value.filter((f) => hasBought(f)).length : all.value.length)

const hasBought = (f) => !!(boughtMap.value[f.id] && boughtMap.value[f.id] > 0)

async function load() {
  loading.value = true
  try {
    // 购买记录失败不影响「全部公示」，所以单独兜底
    let map = {}
    try {
      const orders = await getOrders({})
      const list = Array.isArray(orders) ? orders : orders.list || []
      map = {}
      list.forEach((o) => {
        if (o.status === 'closed' || o.status === 'unpaid') return
        ;(o.items || []).forEach((it) => {
          if (!it.foodId) return
          map[it.foodId] = (map[it.foodId] || 0) + (Number(it.qty) || 1)
        })
      })
    } catch (e) {
      console.warn('[gds] 订单读取失败，已购筛选降级', e)
    }
    boughtMap.value = map

    const res = await getFoods({ pageSize: 200 })
    const list = res.list || res || []
    all.value = list
      .filter((f) => Array.isArray(f.reports) && f.reports.length)
      .map((f) => ({ ...f, boughtCount: boughtMap.value[f.id] || 0 }))
  } catch (e) {
    console.warn('[gds] 检测报告加载失败', e)
    uni.showToast({ title: '加载失败', icon: 'none' })
    all.value = []
  } finally {
    loading.value = false
  }
}

function viewReport(r, f) {
  uni.showModal({
    title: `${f.name} · ${r.title}`,
    content:
      `检测机构：${r.org}\n` +
      `报告编号：${r.reportNo}\n` +
      `检测日期：${r.date || '—'}\n` +
      `检测结果：${r.result}\n` +
      `检测项目：${r.items || '—'}`,
    showCancel: false,
    confirmText: '知道了',
  })
}

const goFood = (f) => uni.navigateTo({ url: `/pages/food/detail/food-detail?id=${f.id}` })
const goShop = () => uni.switchTab({ url: '/pages/food/index/food-index' })

onShow(load)
onPullDownRefresh(() => {
  load()
  uni.stopPullDownRefresh()
})
</script>

<style lang="scss" scoped>
.report {
  min-height: 100vh;
  background: $gds-bg;
}

.content {
  padding: 0 24rpx 60rpx;
}

.notice {
  display: flex;
  align-items: flex-start;
  gap: 16rpx;
  margin: 24rpx 0;
  padding: 24rpx;
  background: linear-gradient(135deg, #eef4ee, #e8f0ea);
  border-radius: $gds-radius;

  .n-ico {
    font-size: 40rpx;
    line-height: 1;
  }

  .n-txt {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 6rpx;
  }

  .n-t {
    font-size: 27rpx;
    font-weight: 600;
    color: $gds-primary-deep;
  }

  .n-s {
    font-size: 23rpx;
    color: $gds-text-sub;
    line-height: 1.5;
  }
}

.tabs {
  display: flex;
  gap: 16rpx;
  margin-bottom: 20rpx;

  .tab {
    padding: 14rpx 32rpx;
    font-size: 26rpx;
    color: $gds-text-sub;
    background: #fff;
    border: 2rpx solid $gds-border;
    border-radius: 100rpx;

    &.active {
      color: #fff;
      background: $gds-primary;
      border-color: $gds-primary;
    }
  }

  .cnt {
    margin-left: 8rpx;
    font-size: 22rpx;
    opacity: 0.75;
  }
}

.state {
  padding: 120rpx 0;
  text-align: center;

  .s-txt {
    font-size: 26rpx;
    color: $gds-text-light;
  }
}

.card {
  margin-bottom: 20rpx;
  background: #fff;
  border-radius: $gds-radius;
  box-shadow: $gds-shadow;
  overflow: hidden;

  .hd {
    display: flex;
    align-items: center;
    padding: 20rpx;
    border-bottom: 2rpx solid $gds-border;
  }

  .cover {
    width: 104rpx;
    height: 104rpx;
    flex-shrink: 0;
    border-radius: $gds-radius-sm;
    background: #f0eee8;
  }

  .meta {
    flex: 1;
    min-width: 0;
    margin-left: 20rpx;
    display: flex;
    flex-direction: column;
    gap: 6rpx;
  }

  .name {
    font-size: 28rpx;
    font-weight: 600;
    color: $gds-text;
  }

  .origin {
    font-size: 22rpx;
    color: $gds-text-sub;
  }

  .cert {
    display: flex;
    align-items: center;
    gap: 10rpx;
    margin-top: 4rpx;
  }

  .c-badge {
    padding: 2rpx 12rpx;
    font-size: 20rpx;
    color: #fff;
    background: $gds-primary;
    border-radius: 4rpx;
  }

  .c-no {
    font-size: 20rpx;
    color: $gds-text-light;
  }

  .cnt-badge {
    flex-shrink: 0;
    padding: 6rpx 16rpx;
    font-size: 22rpx;
    color: $gds-primary;
    background: $gds-primary-light;
    border-radius: 100rpx;
  }
}

.r-row {
  display: flex;
  align-items: center;
  padding: 22rpx 20rpx;
  border-bottom: 2rpx solid #f6f4ef;

  &:last-child {
    border-bottom: none;
  }

  .r-left {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4rpx;
  }

  .r-title {
    font-size: 26rpx;
    color: $gds-text;
  }

  .r-sub {
    font-size: 21rpx;
    color: $gds-text-light;
  }

  .r-result {
    flex-shrink: 0;
    margin: 0 12rpx;
    padding: 4rpx 16rpx;
    font-size: 22rpx;
    color: $gds-warning;
    background: #fdf6ec;
    border-radius: 100rpx;

    &.ok {
      color: $gds-success;
      background: #edf7f2;
    }
  }

  .r-arrow {
    flex-shrink: 0;
    font-size: 32rpx;
    color: $gds-text-light;
  }
}

.bought {
  padding: 14rpx 20rpx;
  font-size: 22rpx;
  color: $gds-earth;
  background: $gds-earth-light;
}

.foot-note {
  padding: 24rpx 8rpx;
  font-size: 21rpx;
  line-height: 1.6;
  color: $gds-text-light;
  text-align: center;
}
</style>
