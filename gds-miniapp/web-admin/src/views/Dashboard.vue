<script setup>
import { ref, onMounted } from 'vue'
import { goodsApi, orderApi, queryApi, auditApi, shopApi, dashboardApi } from '../api'
import { showToast } from '../store'

const stats = ref({ goods: 0, goodsOnSale: 0, stockLow: 0, orders: 0, pendingShip: 0, posts: 0, auditQueue: 0, shopPending: 0, owners: 0, members: 0, todayGrowth: 0, salesYuan: '0.00', paidOrders: 0 })
const loading = ref(true)

async function load() {
  loading.value = true
  try {
    const d = await dashboardApi.stats().catch(() => null)
    if (d && d.users) {
      stats.value.owners = d.users.owners ?? 0
      stats.value.members = d.users.members ?? 0
      stats.value.todayGrowth = d.users.todayGrowth ?? 0
      stats.value.salesYuan = d.sales && d.sales.amountYuan ? d.sales.amountYuan : '0.00'
      stats.value.paidOrders = d.sales ? (d.sales.paidOrders ?? 0) : 0
    }
  } catch (e) { /* 用户与销售统计失败不阻断其他指标 */ }

  try {
    // 商品统计直接取 goodsAdmin 的 stats
    const g = await goodsApi.list({ limit: 1 }).catch(() => null)
    if (g && g.stats) {
      stats.value.goods = g.stats.total ?? (g.list || []).length
      stats.value.goodsOnSale = g.stats.onSale ?? 0
      stats.value.stockLow = g.stats.lowStock ?? 0
    }
  } catch (e) { /* 单项失败不阻断整页 */ }

  try {
    const o = await orderApi.list({ limit: 100 }).catch(() => null)
    const orders = (o && o.list) || []
    stats.value.orders = orders.length
    stats.value.pendingShip = orders.filter((x) => x.status === 'paid').length
  } catch (e) {}

  try {
    const p = await queryApi.collection('posts', { limit: 100 }).catch(() => null)
    stats.value.posts = ((p && p.list) || []).length
  } catch (e) {}

  try {
    const a = await auditApi.list({ limit: 100 }).catch(() => null)
    stats.value.auditQueue = ((a && a.list) || []).filter((x) => x.status !== 'pass').length
  } catch (e) {}

  try {
    const s = await shopApi.list('pending').catch(() => null)
    stats.value.shopPending = ((s && s.list) || []).length
  } catch (e) {}

  loading.value = false
}

onMounted(load)
</script>

<template>
  <div>
    <div class="toolbar">
      <div class="spacer"></div>
      <button class="btn btn-ghost btn-sm" @click="load" :disabled="loading">刷新数据</button>
    </div>
    <div v-if="loading" class="loading">加载中…</div>
    <template v-else>
      <div class="stat-grid">
        <div class="stat-card"><div class="label">社长数量</div><div class="value">{{ stats.owners }}</div><div class="hint">role = owner</div></div>
        <div class="stat-card"><div class="label">社员数量</div><div class="value">{{ stats.members }}</div><div class="hint">role = member</div></div>
        <div class="stat-card"><div class="label">今日增长</div><div class="value" style="color:var(--success)">+{{ stats.todayGrowth }}</div><div class="hint">今日新增用户</div></div>
        <div class="stat-card"><div class="label">累计销售额</div><div class="value">¥{{ stats.salesYuan }}</div><div class="hint">已支付订单 {{ stats.paidOrders }} 笔</div></div>
        <div class="stat-card"><div class="label">商品总数</div><div class="value">{{ stats.goods }}</div></div>
        <div class="stat-card"><div class="label">在售商品</div><div class="value">{{ stats.goodsOnSale }}</div></div>
        <div class="stat-card"><div class="label">库存预警</div><div class="value">{{ stats.stockLow }}</div></div>
        <div class="stat-card"><div class="label">订单总数</div><div class="value">{{ stats.orders }}</div></div>
        <div class="stat-card"><div class="label">待发货</div><div class="value" style="color:var(--danger)">{{ stats.pendingShip }}</div></div>
        <div class="stat-card"><div class="label">帖子总数</div><div class="value">{{ stats.posts }}</div></div>
        <div class="stat-card"><div class="label">待复核内容</div><div class="value" style="color:var(--warn)">{{ stats.auditQueue }}</div></div>
        <div class="stat-card"><div class="label">待审店铺</div><div class="value" style="color:var(--warn)">{{ stats.shopPending }}</div></div>
      </div>
      <div class="card">
        <h3>运营提示</h3>
        <ul style="color:var(--text-sub);line-height:2;padding-left:20px;font-size:13px">
          <li>商品发布后需确认已上架（在售）才会展示给小程序用户。</li>
          <li>内容审核队列中的 <b>pending / review / risky</b> 内容仅作者可见，通过后才公开。</li>
          <li>店铺资质审核通过后店主才能发布商品，请及时处理待审申请。</li>
          <li>订单发货请填写快递公司与实际单号，状态会自动流转为「已发货」。销售额按已支付、已发货和已完成订单累计，未支付与已关闭订单不计入。</li>
        </ul>
      </div>
    </template>
  </div>
</template>
