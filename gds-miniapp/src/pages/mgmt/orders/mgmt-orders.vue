<template>
  <view class="gds-page mgmt-orders">
    <!-- 状态 tab -->
    <view class="tabs">
      <view
        v-for="t in tabs"
        :key="t.key"
        class="tab"
        :class="{ active: active === t.key }"
        @tap="switchTab(t.key)"
      >{{ t.name }}</view>
    </view>

    <!-- 搜索框 -->
    <view class="search-row">
      <input
        v-model="keyword"
        class="search-input"
        placeholder="按订单号 / 收货人 / 手机号搜索"
        confirm-type="search"
        @confirm="load"
      />
      <view class="search-btn" @tap="load">搜索</view>
    </view>

    <!-- 列表 -->
    <view v-if="filtered.length" class="list">
      <view v-for="o in filtered" :key="o.id" class="o-item" @tap="openDetail(o)">
        <view class="o-top">
          <text class="o-no">订单 {{ o.orderNo }}</text>
          <text class="o-status" :style="{ color: orderStatus[o.status].color }">
            {{ orderStatus[o.status].name }}
          </text>
        </view>
        <view class="o-mid">
          <image class="o-img" :src="o.items[0].image" mode="aspectFill" />
          <view class="o-body">
            <text class="o-name">{{ o.items[0].name }}</text>
            <text v-if="o.items.length > 1" class="o-more">等 {{ totalQty(o) }} 件 · {{ o.items[0].skuName || '默认规格' }}</text>
            <text v-else class="o-more">{{ o.items[0].skuName || '默认规格' }} ×{{ o.items[0].qty }}</text>
            <text class="o-receiver">收货人：{{ o.address && o.address.name || '匿名' }} {{ o.address && o.address.phone || '' }}</text>
            <text class="o-time">下单 {{ $fmt.formatDateTime(o.createdAt) }}</text>
          </view>
          <view class="o-amount">
            <text class="o-num">¥{{ $fmt.formatPrice(o.totalAmount) }}</text>
          </view>
        </view>
        <view class="o-actions" @tap.stop>
          <template v-if="o.status === 'paid'">
            <view class="act" @tap="openShip(o)">发货</view>
          </template>
          <template v-else-if="o.status === 'shipped'">
            <view class="act is-plain" @tap="confirmReceive(o)">确认收货</view>
          </template>
          <template v-else-if="o.status === 'unpaid'">
            <view class="act is-plain" @tap="closeOrder(o)">关闭</view>
          </template>
        </view>
      </view>
    </view>

    <gds-empty v-else-if="!loading" icon="📦" :text="keyword ? '没有匹配的订单' : '该分类暂无订单'" />
    <view v-if="loading" class="loading">加载中…</view>

    <!-- 详情弹层 -->
    <view v-if="detail" class="modal-mask" @tap="detail = null">
      <view class="modal-card" @tap.stop>
        <view class="modal-head">
          <text class="modal-title">订单详情</text>
          <text class="modal-close" @tap="detail = null">✕</text>
        </view>
        <scroll-view scroll-y class="modal-body">
          <view class="m-status-bar">
            <text class="m-status" :style="{ color: orderStatus[detail.status].color }">{{ orderStatus[detail.status].name }}</text>
            <text class="m-no">{{ detail.orderNo }}</text>
          </view>
          <view class="m-block" v-if="detail.address && detail.address.detail">
            <text class="m-k">收货人：{{ detail.address.name }} {{ detail.address.phone }}</text>
            <text class="m-v">地址：{{ detail.address.detail }}</text>
          </view>
          <view v-if="detail.expressCompany" class="m-block">
            <text class="m-k">物流：{{ detail.expressCompany }}</text>
            <text class="m-v">运单号：{{ detail.expressNo || '—' }}</text>
          </view>
          <view class="m-block">
            <view v-for="(it, i) in detail.items" :key="i" class="m-goods-row">
              <image class="m-img" :src="it.image" mode="aspectFill" />
              <view class="m-goods-body">
                <text class="m-goods-name">{{ it.name }}</text>
                <text class="m-goods-sku">{{ it.skuName || '默认规格' }} ×{{ it.qty }}</text>
              </view>
              <text class="m-goods-price">¥{{ $fmt.formatPrice(it.subtotal) }}</text>
            </view>
          </view>
          <view class="m-block">
            <view class="m-row"><text>商品合计</text><text>¥{{ $fmt.formatPrice(detail.totalAmount) }}</text></view>
            <view class="m-row"><text>运费</text><text>¥0</text></view>
            <view class="m-row total"><text>实付</text><text class="m-num">¥{{ $fmt.formatPrice(detail.totalAmount) }}</text></view>
          </view>
          <view v-if="detail.remark" class="m-block">
            <text class="m-k">买家备注：{{ detail.remark }}</text>
          </view>
          <view class="m-block">
            <text class="m-k">支付方式：{{ detail.payMethod === 'wechat' ? '微信支付' : detail.payMethod }}</text>
            <text class="m-k" v-if="detail.paidAt">支付时间：{{ $fmt.formatDateTime(detail.paidAt) }}</text>
            <text class="m-k" v-if="detail.shippedAt">发货时间：{{ $fmt.formatDateTime(detail.shippedAt) }}</text>
            <text class="m-k" v-if="detail.doneAt">完成时间：{{ $fmt.formatDateTime(detail.doneAt) }}</text>
            <text class="m-k" v-if="detail.closedAt">关闭时间：{{ $fmt.formatDateTime(detail.closedAt) }}</text>
          </view>
        </scroll-view>
      </view>
    </view>

    <!-- 发货弹层 -->
    <view v-if="shipTarget" class="modal-mask" @tap="shipTarget = null">
      <view class="modal-card ship" @tap.stop>
        <view class="modal-head">
          <text class="modal-title">发货</text>
          <text class="modal-close" @tap="shipTarget = null">✕</text>
        </view>
        <view class="modal-body">
          <view class="ship-info">
            <text class="ship-no">订单 {{ shipTarget.orderNo }}</text>
            <text class="ship-rec">收货人：{{ shipTarget.address && shipTarget.address.name }} {{ shipTarget.address && shipTarget.address.phone }}</text>
            <text class="ship-addr">地址：{{ shipTarget.address && shipTarget.address.detail }}</text>
          </view>
          <view class="form">
            <view class="form-row">
              <text class="form-label">快递公司</text>
              <view class="form-input-wrap">
                <picker mode="selector" :range="expressCompanies" :value="expressIdx" @change="onExpressChange">
                  <text class="form-input">{{ expressCompany }}</text>
                </picker>
                <text class="form-arr">▾</text>
              </view>
            </view>
            <view class="form-row">
              <text class="form-label">运单号</text>
              <input v-model="expressNo" class="form-input plain" placeholder="选填，不填则自动生成" />
            </view>
          </view>
          <view class="ship-submit" @tap="submitShip">确认发货</view>
        </view>
      </view>
    </view>

    <!-- 回首页 -->
    <view class="home-fab" @tap="goHome">🏠</view>
    <!-- admin 导出按钮 -->
    <view v-if="isAdmin" class="export-fab" @tap="onExport">📤</view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import { ORDER_STATUS } from '@/constants'
import { getMgmtOrders, shipMgmtOrder, confirmReceiveMgmtOrder, closeMgmtOrder, exportOrders } from '@/pages/mgmt/api'
import { useUserStore } from '@/store/user'

const orderStatus = ORDER_STATUS
const userStore = useUserStore()
const isAdmin = computed(() => userStore.isAdmin)
const isOwner = computed(() => userStore.isOwner)
const tabs = [
  { key: '', name: '全部' },
  { key: 'unpaid', name: '待支付' },
  { key: 'paid', name: '待发货' },
  { key: 'shipped', name: '已发货' },
  { key: 'done', name: '已完成' },
  { key: 'closed', name: '已关闭' },
]
const expressCompanies = ['顺丰速运', '京东物流', '中通快递', '圆通速递', '韵达速递', '邮政EMS', '极兔速递']
const active = ref('paid') // 后台运营默认聚焦「待发货」
const list = ref([])
const loading = ref(false)
const keyword = ref('')

const detail = ref(null)
const shipTarget = ref(null)
const expressCompany = ref('顺丰速运')
const expressIdx = ref(0)
const expressNo = ref('')

async function load() {
  loading.value = true
  try {
    const params = { status: active.value }
    // 平台 admin 与社长(owner) 看全社订单（含买家下的单）；
    // 普通社员/买家只看到自己买的单（dataQuery 默认按 openid 过滤）
    if (isAdmin.value || isOwner.value) params.scope = 'all'
    list.value = await getMgmtOrders(params)
  } catch (e) {
    uni.showToast({ title: '加载失败', icon: 'none' })
  } finally {
    loading.value = false
    uni.stopPullDownRefresh()
  }
}

async function onExport() {
  try {
    const r = await exportOrders({ range: active.value || 'all' })
    uni.showModal({
      title: '已生成导出任务',
      content: `文件名：${r.filename}\n共 ${r.count} 条订单\n\n${r.note || '后端就绪后将提供真实下载链接'}`,
      showCancel: false,
    })
  } catch (e) {
    uni.showToast({ title: e.message || '导出失败', icon: 'none' })
  }
}

function switchTab(key) {
  if (active.value === key) return
  active.value = key
  load()
}

const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return list.value
  return list.value.filter((o) => {
    return (
      (o.orderNo || '').toLowerCase().includes(kw) ||
      (o.address && (o.address.name || '').toLowerCase().includes(kw)) ||
      (o.address && (o.address.phone || '').toLowerCase().includes(kw))
    )
  })
})

function totalQty(o) {
  return o.items.reduce((n, it) => n + it.qty, 0)
}

function openDetail(o) {
  detail.value = o
}

function openShip(o) {
  shipTarget.value = o
  expressCompany.value = '顺丰速运'
  expressIdx.value = 0
  expressNo.value = ''
}

function onExpressChange(e) {
  expressIdx.value = e.detail.value
  expressCompany.value = expressCompanies[expressIdx.value]
}

async function submitShip() {
  if (!shipTarget.value) return
  try {
    await shipMgmtOrder(shipTarget.value.id, {
      expressCompany: expressCompany.value,
      expressNo: expressNo.value.trim(),
    })
    uni.showToast({ title: '已发货', icon: 'success' })
    shipTarget.value = null
    load()
  } catch (e) {
    uni.showToast({ title: e.message || '发货失败', icon: 'none' })
  }
}

async function confirmReceive(o) {
  uni.showModal({
    title: '确认收货',
    content: `订单 ${o.orderNo} 代客确认收货？`,
    success: async (r) => {
      if (!r.confirm) return
      try {
        await confirmReceiveMgmtOrder(o.id)
        uni.showToast({ title: '已确认收货', icon: 'success' })
        load()
      } catch (e) {
        uni.showToast({ title: e.message || '操作失败', icon: 'none' })
      }
    },
  })
}

async function closeOrder(o) {
  uni.showModal({
    title: '关闭订单',
    content: `订单 ${o.orderNo} 关闭后将无法支付，确定？`,
    success: async (r) => {
      if (!r.confirm) return
      try {
        await closeMgmtOrder(o.id)
        uni.showToast({ title: '已关闭', icon: 'none' })
        load()
      } catch (e) {
        uni.showToast({ title: e.message || '关闭失败', icon: 'none' })
      }
    },
  })
}

onShow(() => load())
onPullDownRefresh(() => load())

const goHome = () => uni.switchTab({ url: '/pages/index/index' })
</script>

<style lang="scss" scoped>
.mgmt-orders {
  min-height: 100vh;
  background-color: $gds-bg;
  padding-bottom: 60rpx;
}

.tabs {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  background-color: #fff;
  border-bottom: 1rpx solid #f0eee8;
  overflow-x: auto;

  .tab {
    flex: 0 0 auto;
    padding: 24rpx 30rpx;
    font-size: 26rpx;
    color: $gds-text-light;
    position: relative;
    white-space: nowrap;

    &.active {
      color: $gds-primary;
      font-weight: 700;

      &::after {
        content: '';
        position: absolute;
        left: 50%;
        bottom: 8rpx;
        transform: translateX(-50%);
        width: 40rpx;
        height: 5rpx;
        border-radius: 999rpx;
        background-color: $gds-primary;
      }
    }
  }
}

.search-row {
  display: flex;
  align-items: center;
  padding: 18rpx 28rpx;
  background-color: #fff;
  border-bottom: 1rpx solid #f4f2ec;

  .search-input {
    flex: 1;
    height: 64rpx;
    background-color: #f4f2ec;
    border-radius: 32rpx;
    padding: 0 24rpx;
    font-size: 25rpx;
    color: $gds-text;
  }

  .search-btn {
    margin-left: 16rpx;
    padding: 14rpx 28rpx;
    border-radius: 999rpx;
    background-color: $gds-primary;
    color: #fff;
    font-size: 24rpx;
  }
}

.list {
  padding: 20rpx 28rpx;
}

.o-item {
  background-color: $gds-card;
  border-radius: $gds-radius;
  padding: 22rpx 24rpx;
  margin-bottom: 18rpx;
  box-shadow: $gds-shadow;

  .o-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-bottom: 14rpx;
    border-bottom: 1rpx solid #f4f2ec;

    .o-no {
      font-size: 23rpx;
      color: $gds-text-light;
    }

    .o-status {
      font-size: 26rpx;
      font-weight: 700;
    }
  }

  .o-mid {
    display: flex;
    align-items: center;
    padding: 16rpx 0;

    .o-img {
      width: 110rpx;
      height: 110rpx;
      border-radius: 12rpx;
      background-color: #efece5;
      flex-shrink: 0;
    }

    .o-body {
      flex: 1;
      margin-left: 18rpx;
      min-width: 0;
    }

    .o-name {
      display: block;
      font-size: 27rpx;
      font-weight: 600;
      color: $gds-text;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .o-more {
      display: block;
      margin-top: 6rpx;
      font-size: 22rpx;
      color: $gds-text-light;
    }

    .o-receiver {
      display: block;
      margin-top: 8rpx;
      font-size: 22rpx;
      color: $gds-text-light;
    }

    .o-time {
      display: block;
      margin-top: 4rpx;
      font-size: 21rpx;
      color: $gds-text-light;
    }

    .o-amount {
      text-align: right;

      .o-num {
        font-size: 30rpx;
        font-weight: 700;
        color: $gds-danger;
      }
    }
  }

  .o-actions {
    display: flex;
    justify-content: flex-end;
    padding-top: 12rpx;
    border-top: 1rpx solid #f4f2ec;

    .act {
      margin-left: 16rpx;
      padding: 10rpx 28rpx;
      border-radius: 999rpx;
      font-size: 24rpx;
      font-weight: 600;
      color: #fff;
      background-color: $gds-primary;

      &.is-plain {
        background-color: #fff;
        color: $gds-text-light;
        border: 2rpx solid #d8d4c8;
      }
    }
  }
}

.loading {
  text-align: center;
  font-size: 22rpx;
  color: $gds-text-light;
  padding: 30rpx 0;
}

.modal-mask {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40rpx;
}

.modal-card {
  width: 100%;
  max-height: 80vh;
  background: #fff;
  border-radius: 20rpx;
  display: flex;
  flex-direction: column;
  overflow: hidden;

  &.ship {
    max-width: 600rpx;
  }

  .modal-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 24rpx 28rpx;
    border-bottom: 1rpx solid #f4f2ec;

    .modal-title {
      font-size: 30rpx;
      font-weight: 700;
      color: $gds-text;
    }

    .modal-close {
      font-size: 32rpx;
      color: $gds-text-light;
      padding: 4rpx 10rpx;
    }
  }

  .modal-body {
    padding: 20rpx 28rpx 30rpx;
    overflow-y: auto;
  }
}

.m-status-bar {
  display: flex;
  align-items: center;
  padding: 16rpx 0;
  border-bottom: 1rpx solid #f4f2ec;

  .m-status {
    font-size: 32rpx;
    font-weight: 700;
    margin-right: 16rpx;
  }

  .m-no {
    font-size: 22rpx;
    color: $gds-text-light;
  }
}

.m-block {
  padding: 20rpx 0;
  border-bottom: 1rpx solid #f4f2ec;

  &:last-child {
    border-bottom: none;
  }

  .m-k {
    display: block;
    font-size: 26rpx;
    color: $gds-text;
    margin-bottom: 6rpx;
  }

  .m-v {
    display: block;
    font-size: 24rpx;
    color: $gds-text-light;
  }

  .m-row {
    display: flex;
    justify-content: space-between;
    font-size: 26rpx;
    color: $gds-text-light;
    padding: 6rpx 0;

    &.total {
      margin-top: 8rpx;
      padding-top: 14rpx;
      border-top: 1rpx solid #f0eee8;
      font-size: 28rpx;
      color: $gds-text;

      .m-num {
        font-size: 36rpx;
        font-weight: 700;
        color: $gds-danger;
      }
    }
  }
}

.m-goods-row {
  display: flex;
  align-items: center;
  padding: 12rpx 0;

  .m-img {
    width: 96rpx;
    height: 96rpx;
    border-radius: 10rpx;
    background-color: #efece5;
    flex-shrink: 0;
  }

  .m-goods-body {
    flex: 1;
    margin-left: 16rpx;
    min-width: 0;

    .m-goods-name {
      display: block;
      font-size: 26rpx;
      color: $gds-text;
      font-weight: 500;
    }

    .m-goods-sku {
      display: block;
      margin-top: 4rpx;
      font-size: 22rpx;
      color: $gds-text-light;
    }
  }

  .m-goods-price {
    font-size: 26rpx;
    color: $gds-text;
  }
}

.ship-info {
  background: #f9f7f1;
  padding: 18rpx 20rpx;
  border-radius: 12rpx;
  margin-bottom: 20rpx;

  .ship-no {
    display: block;
    font-size: 25rpx;
    color: $gds-text;
    font-weight: 600;
  }

  .ship-rec,
  .ship-addr {
    display: block;
    font-size: 23rpx;
    color: $gds-text-light;
    margin-top: 6rpx;
  }
}

.form {
  .form-row {
    display: flex;
    align-items: center;
    padding: 22rpx 0;
    border-bottom: 1rpx solid #f4f2ec;

    .form-label {
      width: 160rpx;
      font-size: 26rpx;
      color: $gds-text-light;
    }

    .form-input-wrap {
      flex: 1;
      position: relative;
      display: flex;
      align-items: center;
    }

    .form-input {
      flex: 1;
      font-size: 26rpx;
      color: $gds-text;

      &.plain {
        padding: 8rpx 0;
      }
    }

    .form-arr {
      margin-left: 8rpx;
      color: $gds-text-light;
      font-size: 22rpx;
    }
  }
}

.ship-submit {
  margin-top: 30rpx;
  height: 84rpx;
  line-height: 84rpx;
  text-align: center;
  border-radius: 999rpx;
  background-color: $gds-primary;
  color: #fff;
  font-size: 28rpx;
  font-weight: 600;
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

.export-fab {
  position: fixed;
  right: 30rpx;
  bottom: 240rpx;
  z-index: 60;
  width: 84rpx;
  height: 84rpx;
  border-radius: 50%;
  background: linear-gradient(135deg, #c8a15a, #8a6a30);
  color: #fff;
  box-shadow: 0 6rpx 20rpx rgba(200, 161, 90, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 40rpx;

  &:active {
    transform: scale(0.94);
  }
}
</style>
