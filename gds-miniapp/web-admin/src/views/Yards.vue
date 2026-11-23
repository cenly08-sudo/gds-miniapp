<script setup>
import { ref, onMounted } from 'vue'
import { yardApi } from '../api'
import { showToast } from '../store'

const list = ref([])
const loading = ref(false)

const auditMeta = {
  pass: ['通过', 'pass'],
  pending: ['待审', 'pending'],
  review: ['复核', 'review'],
  risky: ['违规', 'risky'],
}

async function load() {
  loading.value = true
  try {
    const result = await yardApi.list()
    list.value = result.list || []
  } catch (error) {
    showToast(error && error.message ? error.message : '加载院子失败', 'err')
  } finally {
    loading.value = false
  }
}

function fmtMoney(value) {
  return `¥${((Number(value) || 0) / 100).toFixed(2)}`
}

function auditLabel(status) {
  return auditMeta[status] || ['通过', 'pass']
}

function shelfLabel(yard) {
  return yard.onShelf === false || yard.on_shelf === false ? ['已下架', 'off'] : ['已上架', 'pass']
}

onMounted(load)
</script>

<template>
  <div>
    <div class="card">
      <div class="toolbar">
        <button class="btn btn-sm" @click="load">刷新</button>
        <div class="spacer"></div>
        <span style="color:var(--text-sub);font-size:12px">共 {{ list.length }} 个院子</span>
      </div>

      <div v-if="loading" class="loading">加载中…</div>
      <table v-else>
        <thead>
          <tr>
            <th>院子</th><th>城市</th><th>月租</th><th>院主</th>
            <th>上架状态</th><th>审核状态</th><th>更新时间</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="yard in list" :key="yard._id || yard.id">
            <td><b>{{ yard.name || '-' }}</b><br /><small style="color:var(--text-sub)">{{ yard.id || yard._id || '-' }}</small></td>
            <td>{{ yard.city || '-' }}</td>
            <td>{{ fmtMoney(yard.priceMonth ?? yard.price_month) }}</td>
            <td>{{ yard.ownerName || yard.owner_name || yard.ownerId || yard.owner_id || '-' }}</td>
            <td><span class="badge" :class="shelfLabel(yard)[1]">{{ shelfLabel(yard)[0] }}</span></td>
            <td><span class="badge" :class="auditLabel(yard.auditStatus)[1]">{{ auditLabel(yard.auditStatus)[0] }}</span></td>
            <td><small>{{ yard.updatedAt || yard.updated_at || yard.createdAt || yard.created_at || '-' }}</small></td>
          </tr>
          <tr v-if="!list.length"><td colspan="7" class="empty">暂无院子数据</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
