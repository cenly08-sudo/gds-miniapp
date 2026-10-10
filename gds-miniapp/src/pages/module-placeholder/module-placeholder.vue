<template>
  <view class="gds-page placeholder">
    <view class="hero">
      <text class="icon">{{ meta.icon }}</text>
      <text class="name">{{ meta.name }}</text>
      <view class="badge">二期开发</view>
    </view>

    <view class="card">
      <text class="card-title">本模块规划功能</text>
      <view v-for="(f, i) in meta.features" :key="i" class="line">
        <text class="dot" />
        <text class="txt">{{ f }}</text>
      </view>
    </view>

    <view class="card">
      <text class="card-title">当前进度</text>
      <text class="note">
        本期（一期）已交付「我的空间 / 耕读广场 / 发帖 / 帖子详情」内容域闭环。
        {{ meta.name }} 已纳入功能清单，待一期主流程验收后启动开发。
      </text>
    </view>

    <view class="actions">
      <view class="gds-btn is-plain" @tap="goPlaza">先去逛耕读广场</view>
      <view class="gds-btn" @tap="goHome">返回首页</view>
    </view>

    <!-- 回首页 -->
    <view class="home-fab" @tap="goHome">🏠</view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'

const MODULE_META = {
  food: {
    name: '健康食材',
    icon: '🌾',
    features: [
      '供港食品专区（供港标准 · 冷链直发）',
      '107 种药食同源食材（亳州产地）',
      '在线购买 + 团购拼单',
      '勤邦检测报告信任背书（可查批次）',
      '商品详情 / 规格选择 / 购物车 / 下单',
      '订单管理 + 后台发货',
    ],
  },
  yard: {
    name: '耕读小院',
    icon: '🏡',
    features: [
      '仿小红书瀑布流房源展示',
      '乡村院子 / 城市别墅 / 书院 / 分院 / 闲置房子',
      '周 / 月 / 年 周期预定',
      '房态日历与冲突校验',
      '多用户社区 + 发帖（限管理员/会员）',
      '一期线下收款登记，二期接入微信支付',
    ],
  },
}

const moduleKey = ref('food')
const customName = ref('')

const meta = computed(() => {
  const base = MODULE_META[moduleKey.value] || MODULE_META.food
  return { ...base, name: customName.value || base.name }
})

onLoad((options) => {
  moduleKey.value = options.module || 'food'
  customName.value = options.name ? decodeURIComponent(options.name) : ''
})

const goPlaza = () => uni.switchTab({ url: '/pages/plaza/plaza' })
const goHome = () => uni.switchTab({ url: '/pages/index/index' })
</script>

<style lang="scss" scoped>
.placeholder {
  padding: 60rpx 28rpx;
}

.hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 40rpx 0 56rpx;

  .icon {
    font-size: 108rpx;
    margin-bottom: 20rpx;
  }

  .name {
    font-size: 40rpx;
    font-weight: 700;
    color: $gds-text;
  }

  .badge {
    margin-top: 18rpx;
    padding: 8rpx 26rpx;
    border-radius: 999rpx;
    background-color: $gds-accent-light;
    color: $gds-earth;
    font-size: 24rpx;
  }
}

.card {
  background-color: $gds-card;
  border-radius: $gds-radius;
  padding: 28rpx;
  margin-bottom: 24rpx;
  box-shadow: $gds-shadow;

  .card-title {
    display: block;
    font-size: 30rpx;
    font-weight: 600;
    color: $gds-text;
    margin-bottom: 20rpx;
  }

  .line {
    display: flex;
    align-items: flex-start;
    margin-bottom: 16rpx;

    .dot {
      width: 12rpx;
      height: 12rpx;
      border-radius: 50%;
      background-color: $gds-primary;
      margin: 14rpx 16rpx 0 0;
      flex-shrink: 0;
    }

    .txt {
      flex: 1;
      font-size: 26rpx;
      color: $gds-text-light;
      line-height: 1.6;
    }
  }

  .note {
    font-size: 26rpx;
    color: $gds-text-light;
    line-height: 1.7;
  }
}

.actions {
  margin-top: 40rpx;

  .gds-btn {
    margin-bottom: 20rpx;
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
