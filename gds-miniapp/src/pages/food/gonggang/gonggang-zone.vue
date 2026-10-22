<template>
  <view class="gds-page gg-zone">
    <!-- 头部 Hero -->
    <view class="hero">
      <view class="hero-mask" />
      <view class="hero-body">
        <view class="hero-badge">共港标准</view>
        <view class="hero-title">同线同标同质</view>
        <view class="hero-sub">共港基地 · 6 小时冷链 · 批批留样可追溯</view>
      </view>
    </view>

    <!-- 四项硬指标 -->
    <view class="metrics">
      <view v-for="m in metrics" :key="m.label" class="metric">
        <text class="m-num">{{ m.num }}</text>
        <text class="m-unit">{{ m.unit }}</text>
        <text class="m-label">{{ m.label }}</text>
      </view>
    </view>

    <!-- 标准说明 -->
    <view class="block">
      <gds-section-title title="什么算共港标准？" sub="比国标更严的那一层" />
      <view class="std-list">
        <view v-for="(s, i) in standards" :key="i" class="std-item">
          <view class="std-no">{{ String(i + 1).padStart(2, '0') }}</view>
          <view class="std-main">
            <view class="std-title">{{ s.title }}</view>
            <view class="std-desc">{{ s.desc }}</view>
            <view v-if="s.compare" class="std-compare">
              <text class="c-tag gg">共港 {{ s.compare.gd }}</text>
              <text class="c-vs">vs</text>
              <text class="c-tag gb">国标 {{ s.compare.gb }}</text>
            </view>
          </view>
        </view>
      </view>
    </view>

    <!-- 全链路流程 -->
    <view class="block">
      <gds-section-title title="从地块到餐桌" sub="5 道关卡，每一关留痕" />
      <view class="flow">
        <view v-for="(f, i) in flow" :key="i" class="flow-item">
          <view class="flow-ico">{{ f.ico }}</view>
          <view class="flow-body">
            <view class="flow-title">{{ f.title }}</view>
            <view class="flow-desc">{{ f.desc }}</view>
          </view>
          <view v-if="i < flow.length - 1" class="flow-line" />
        </view>
      </view>
    </view>

    <!-- 检测背书 -->
    <view class="block">
      <gds-section-title title="勤邦检测 · 独立第三方" sub="报告随货可查" />
      <view class="cert-cards">
        <view class="cert-card">
          <text class="cc-ico">🧪</text>
          <text class="cc-num">68 项</text>
          <text class="cc-label">农残检测</text>
        </view>
        <view class="cert-card">
          <text class="cc-ico">⚗️</text>
          <text class="cc-num">5 项</text>
          <text class="cc-label">重金属</text>
        </view>
        <view class="cert-card">
          <text class="cc-ico">🌡️</text>
          <text class="cc-num">0-4℃</text>
          <text class="cc-label">全程冷链</text>
        </view>
        <view class="cert-card">
          <text class="cc-ico">📋</text>
          <text class="cc-num">100%</text>
          <text class="cc-label">批批留样</text>
        </view>
      </view>
      <view class="cert-note" @tap="showCertTip">
        <text class="cn-ico">ℹ️</text>
        <text class="cn-txt">如何验证一份检测报告的真伪？</text>
        <text class="cn-arr">›</text>
      </view>
    </view>

    <!-- 共港专区商品 -->
    <view class="block">
      <gds-section-title title="共港标准专区" :sub="`${ggFoods.length} 款在售`" />
      <view v-if="ggFoods.length" class="grid">
        <view class="col">
          <gds-food-card
            v-for="f in ggFoods.filter((_, i) => i % 2 === 0)"
            :key="f.id"
            :food="f"
            class="cell"
            @open="goDetail(f)"
          />
        </view>
        <view class="col">
          <gds-food-card
            v-for="f in ggFoods.filter((_, i) => i % 2 === 1)"
            :key="f.id"
            :food="f"
            class="cell"
            @open="goDetail(f)"
          />
        </view>
      </view>
      <gds-empty v-else icon="🥬" text="专区商品准备中" />
    </view>

    <!-- 常见问题 -->
    <view class="block">
      <gds-section-title title="常见问题" />
      <view class="faq">
        <view v-for="(q, i) in faqs" :key="i" class="faq-item" @tap="toggleFaq(i)">
          <view class="faq-q">
            <text class="q-mark">Q</text>
            <text class="q-txt">{{ q.q }}</text>
            <text class="q-arr" :class="{ open: openFaq === i }">›</text>
          </view>
          <view v-if="openFaq === i" class="faq-a">{{ q.a }}</view>
        </view>
      </view>
    </view>

    <view class="bottom-gap" />

    <!-- 底部引导 -->
    <view class="cta">
      <view class="cta-txt">看中哪款？进专区挑</view>
      <view class="cta-btn" @tap="goZone">立即选购</view>
    </view>

    <view class="home-fab" @tap="goHome">🏠</view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onLoad, onShareAppMessage } from '@dcloudio/uni-app'
import { getFoods } from '@/api/food'
import { track } from '@/utils/track'

const ggFoods = ref([])
const openFaq = ref(-1)

const metrics = [
  { num: '68', unit: '项', label: '农残检测' },
  { num: '6', unit: 'h', label: '采后冷链' },
  { num: '100', unit: '%', label: '批批留样' },
  { num: '3', unit: '重', label: '溯源闭环' },
]

const standards = [
  {
    title: '农药残留限量更严',
    desc: '共港蔬菜执行香港《食物内除害剂残余规例》，多数项目限量比内地国标收紧 2-5 倍，且必检项目更多。',
    compare: { gd: '≤ 0.01mg/kg', gb: '≤ 0.05mg/kg' },
  },
  {
    title: '产地环境前置管控',
    desc: '基地土壤、灌溉水需先做重金属与微生物本底检测，达标后方可纳入共港备案地块。',
  },
  {
    title: '批批检测 + 留样备查',
    desc: '每一批出园前留样，检测合格才放行；留样保存至保质期后 6 个月，出现争议可复检。',
  },
  {
    title: '全程冷链不脱链',
    desc: '采后 6 小时内预冷至 0-4℃，冷库—冷藏车—前置仓全程温控记录，超温自动告警。',
  },
  {
    title: '一物一码可追溯',
    desc: '扫码可查地块、采摘日期、检测报告编号、冷链温度曲线，责任可倒查到具体批次。',
  },
]

const flow = [
  { ico: '🌱', title: '备案地块', desc: '土壤/水源本底检测合格，纳入共港基地名录' },
  { ico: '🧺', title: '清晨采摘', desc: '露水未干时采收，减少机械损伤与呼吸热' },
  { ico: '❄️', title: '6h 预冷', desc: '田头预冷 + 冷库降温，锁住鲜度' },
  { ico: '🧪', title: '批批检测', desc: '勤邦检测 68 项农残 + 重金属，合格放行' },
  { ico: '🚚', title: '冷链直发', desc: '冷藏车全程 0-4℃，温控记录随货可查' },
]

const faqs = [
  {
    q: '共港标准和有机食品是一回事吗？',
    a: '不是。有机认证关注的是「生产过程不使用化学合成投入品」；共港标准关注的是「成品农残/重金属等指标的限量更严 + 全链路留痕」。两者可以叠加，但判定口径不同。',
  },
  {
    q: '检测报告怎么看是不是真的？',
    a: '三步：① 报告上有 CMA/CNAS 资质章与唯一报告编号；② 拿着编号到检测机构官网或公众号查询；③ 核对样品名称、批号与收到的实物是否一致。三条都对得上，才可信。',
  },
  {
    q: '为什么共港食材价格会高一些？',
    a: '主要贵在三处：更严的检测频次、更短的采后时间窗口、以及冷链全程不断链。这些成本最终摊到单价上，换来的是更低的风险和更稳定的品相。',
  },
  {
    q: '收到货发现不新鲜怎么办？',
    a: '生鲜类支持签收后 24 小时内拍照反馈，核实是品控问题可全额退款或补发，无需寄回。请在「我的订单」内发起，客服 2 小时内响应。',
  },
]

onLoad(() => {
  track('gg_zone_view', {})
  loadFoods()
})

async function loadFoods() {
  try {
    const res = await getFoods({ category: 'gonggang', pageSize: 20 })
    ggFoods.value = (res && res.list) || []
  } catch (e) {
    ggFoods.value = []
  }
}

function toggleFaq(i) {
  openFaq.value = openFaq.value === i ? -1 : i
}

function showCertTip() {
  uni.showModal({
    title: '如何验证检测报告',
    content:
      '1. 看资质章：报告须有 CMA / CNAS 标识与唯一报告编号\n2. 查真伪：拿编号到检测机构官网或官方公众号查询\n3. 对实物：核对样品名称、批号与收到的商品是否一致\n\n三者都对应得上，报告才可信。',
    showCancel: false,
    confirmText: '明白了',
  })
}

function goDetail(f) {
  uni.navigateTo({ url: `/pages/food/detail/food-detail?id=${f.id}` })
}

function goZone() {
  // food-index 已是 tabBar 页面，switchTab 不能带参，用 storage 中转
  uni.setStorageSync('pending_food_category', 'gonggang')
  uni.switchTab({ url: '/pages/food/index/food-index' })
}

function goHome() {
  uni.switchTab({ url: '/pages/index/index' })
}

onShareAppMessage(() => ({
  title: '耕读社 · 共港标准专区｜同线同标同质',
  path: '/pages/food/gonggang/gonggang-zone',
}))
</script>

<style lang="scss" scoped>
.gg-zone {
  background-color: $gds-bg;
}

/* Hero */
.hero {
  position: relative;
  padding: 56rpx 40rpx 72rpx;
  background: linear-gradient(135deg, #1f4a36 0%, #2e6b4f 60%, #3d7d5c 100%);
  overflow: hidden;
}
.hero-mask {
  position: absolute;
  right: -80rpx;
  top: -60rpx;
  width: 340rpx;
  height: 340rpx;
  border-radius: 50%;
  background: rgba(200, 161, 90, 0.16);
}
.hero-body {
  position: relative;
}
.hero-badge {
  display: inline-block;
  padding: 6rpx 20rpx;
  font-size: 22rpx;
  color: #2e6b4f;
  background-color: $gds-accent-light;
  border-radius: 100rpx;
  letter-spacing: 2rpx;
}
.hero-title {
  margin-top: 20rpx;
  font-size: 52rpx;
  font-weight: 700;
  color: #fff;
  letter-spacing: 4rpx;
}
.hero-sub {
  margin-top: 14rpx;
  font-size: 25rpx;
  color: rgba(255, 255, 255, 0.82);
}

/* Metrics */
.metrics {
  display: flex;
  margin: -40rpx 24rpx 0;
  padding: 28rpx 0;
  background-color: #fff;
  border-radius: $gds-radius;
  box-shadow: $gds-shadow;
  position: relative;
  z-index: 2;
}
.metric {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  position: relative;

  & + .metric::before {
    content: '';
    position: absolute;
    left: 0;
    top: 50%;
    width: 1rpx;
    height: 48rpx;
    transform: translateY(-50%);
    background-color: $gds-border;
  }
}
.m-num {
  font-size: 40rpx;
  font-weight: 700;
  color: $gds-primary;
}
.m-unit {
  font-size: 20rpx;
  color: $gds-primary;
  margin-left: 2rpx;
}
.m-label {
  margin-top: 6rpx;
  font-size: 21rpx;
  color: $gds-text-sub;
}

/* Block */
.block {
  margin-top: 36rpx;
  padding: 0 24rpx;
}

/* Standards */
.std-list {
  margin-top: 8rpx;
}
.std-item {
  display: flex;
  padding: 26rpx 24rpx;
  background-color: #fff;
  border-radius: $gds-radius;
  margin-bottom: 18rpx;
  box-shadow: $gds-shadow;
}
.std-no {
  width: 52rpx;
  font-size: 30rpx;
  font-weight: 700;
  color: $gds-primary-soft;
  font-style: italic;
  flex-shrink: 0;
}
.std-main {
  flex: 1;
}
.std-title {
  font-size: 29rpx;
  font-weight: 600;
  color: $gds-text;
}
.std-desc {
  margin-top: 10rpx;
  font-size: 24rpx;
  color: $gds-text-sub;
  line-height: 1.65;
}
.std-compare {
  margin-top: 14rpx;
  display: flex;
  align-items: center;
}
.c-tag {
  padding: 4rpx 14rpx;
  font-size: 21rpx;
  border-radius: 6rpx;

  &.gg {
    color: #fff;
    background-color: $gds-primary;
  }
  &.gb {
    color: $gds-earth;
    background-color: $gds-earth-light;
  }
}
.c-vs {
  margin: 0 12rpx;
  font-size: 20rpx;
  color: $gds-text-light;
}

/* Flow */
.flow {
  margin-top: 8rpx;
  padding: 20rpx 24rpx;
  background-color: #fff;
  border-radius: $gds-radius;
  box-shadow: $gds-shadow;
}
.flow-item {
  position: relative;
  display: flex;
  padding: 20rpx 0;
}
.flow-ico {
  width: 72rpx;
  height: 72rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 36rpx;
  background-color: $gds-primary-light;
  border-radius: 50%;
  flex-shrink: 0;
  z-index: 2;
}
.flow-body {
  flex: 1;
  margin-left: 22rpx;
  padding-top: 4rpx;
}
.flow-title {
  font-size: 28rpx;
  font-weight: 600;
  color: $gds-text;
}
.flow-desc {
  margin-top: 6rpx;
  font-size: 23rpx;
  color: $gds-text-sub;
  line-height: 1.55;
}
.flow-line {
  position: absolute;
  left: 35rpx;
  top: 84rpx;
  bottom: -6rpx;
  width: 2rpx;
  background-color: $gds-primary-soft;
  z-index: 1;
}

/* Cert */
.cert-cards {
  display: flex;
  flex-wrap: wrap;
  margin-top: 8rpx;
}
.cert-card {
  width: calc(50% - 9rpx);
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 30rpx 0;
  background-color: #fff;
  border-radius: $gds-radius;
  margin-bottom: 18rpx;
  box-shadow: $gds-shadow;

  &:nth-child(2n) {
    margin-left: 18rpx;
  }
}
.cc-ico {
  font-size: 40rpx;
}
.cc-num {
  margin-top: 12rpx;
  font-size: 34rpx;
  font-weight: 700;
  color: $gds-primary;
}
.cc-label {
  margin-top: 6rpx;
  font-size: 22rpx;
  color: $gds-text-sub;
}
.cert-note {
  display: flex;
  align-items: center;
  padding: 24rpx;
  background-color: $gds-accent-light;
  border-radius: $gds-radius;
}
.cn-ico {
  font-size: 26rpx;
}
.cn-txt {
  flex: 1;
  margin-left: 12rpx;
  font-size: 25rpx;
  color: $gds-earth;
}
.cn-arr {
  font-size: 30rpx;
  color: $gds-earth;
}

/* Grid */
.grid {
  display: flex;
  margin-top: 8rpx;
}
.col {
  flex: 1;

  & + .col {
    margin-left: 18rpx;
  }
}
.cell {
  margin-bottom: 18rpx;
}

/* FAQ */
.faq {
  margin-top: 8rpx;
}
.faq-item {
  background-color: #fff;
  border-radius: $gds-radius;
  margin-bottom: 16rpx;
  padding: 0 24rpx;
  box-shadow: $gds-shadow;
}
.faq-q {
  display: flex;
  align-items: center;
  padding: 26rpx 0;
}
.q-mark {
  width: 40rpx;
  height: 40rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22rpx;
  font-weight: 700;
  color: #fff;
  background-color: $gds-primary;
  border-radius: 50%;
  flex-shrink: 0;
}
.q-txt {
  flex: 1;
  margin-left: 16rpx;
  font-size: 27rpx;
  color: $gds-text;
  font-weight: 500;
}
.q-arr {
  font-size: 34rpx;
  color: $gds-text-light;
  transition: transform 0.2s;

  &.open {
    transform: rotate(90deg);
  }
}
.faq-a {
  padding: 0 0 26rpx 56rpx;
  font-size: 24rpx;
  color: $gds-text-sub;
  line-height: 1.7;
}

.bottom-gap {
  height: 140rpx;
}

/* CTA */
.cta {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  padding: 18rpx 24rpx calc(18rpx + env(safe-area-inset-bottom));
  background-color: #fff;
  box-shadow: 0 -4rpx 20rpx rgba(60, 50, 30, 0.06);
  z-index: 10;
}
.cta-txt {
  flex: 1;
  font-size: 25rpx;
  color: $gds-text-sub;
}
.cta-btn {
  padding: 20rpx 56rpx;
  font-size: 29rpx;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(135deg, #2e6b4f, #3d7d5c);
  border-radius: 100rpx;
}

.home-fab {
  position: fixed;
  right: 28rpx;
  bottom: 150rpx;
  width: 88rpx;
  height: 88rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 40rpx;
  background-color: #fff;
  border-radius: 50%;
  box-shadow: 0 6rpx 24rpx rgba(60, 50, 30, 0.14);
  z-index: 11;
}
</style>
