<script setup>
import { ref, onMounted } from 'vue'
import { bookingApi } from '../api'
import { showToast } from '../store'

const list = ref([])
const loading = ref(false)
const statusFilter = ref('all')

const statusMeta = {
  pending: ['待确认', 'pending'],
  confirmed: ['已确认', 'pass'],
  cancelled: ['已取消', 'off'],
  rejected: ['已拒绝', 'risky'],
}

async function load() {
  loading.value = true
  try {
    const params = {}
    if (statusFilter.value !== 'all') params.where = { status: statusFilter.value }
    const result = await bookingApi.list(params)
    list.value = result.list || []
  } catch (error) {
    showToast(error && error.message ? error.message : '加载预定失败', 'err')
  } finally {
    loading.value = false
  }
}

function fmtTime(value) {
  if (!value) return '-'
  const date = new Date(value)
  return isNaN(date.getTime()) ? '-' : date.toLocaleString('zh-CN', { hour12: false })
}

function fmtMoney(value) {
  return `¥${((Number(value) || 0) / 100).toFixed(2)}`
}

function statusLabel(status) {
  return statusMeta[status] || [status || '未知', 'off']
}

onMounted(load)
</script>

<template>
  <div>
    <div class="card">
      <div class="toolbar">
        <select v-model="statusFilter" @change="load">
          <option value="all">全部状态</option>
          <option value="pending">待确认</option>
          <option value="confirmed">已确认</option>
          <option value="cancelled">已取消</option>
          <option value="rejected">已拒绝</option>
        </select>
        <button class="btn btn-sm" @click="load">刷新</button>
        <div class="spacer"></div>
        <span style="color:var(--text-sub);font-size:12px">共 {{ list.length }} 笔预定</span>
      </div>

      <div v-if="loading" class="loading">加载中…</div>
      <table v-else>
        <thead>
          <tr>
            <th>预定编号</th><th>院子</th><th>入住人</th><th>联系方式</th>
            <th>入住时间</th><th>周期</th><th>金额</th><th>状态</th><th>提交时间</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="booking in list" :key="booking._id || booking.id">
            <td><small>{{ booking._id || booking.id || '-' }}</small></td>
            <td>{{ booking.yard_name || booking.yardName || booking.yard_id || '-' }}</td>
            <td>{{ booking.guest_name || booking.guestName || '-' }}</td>
            <td>{{ booking.guest_phone || booking.guestPhone || '-' }}</td>
            <td>{{ booking.start_date || booking.startDate || '-' }}</td>
            <td>{{ booking.periods || booking.months || 1 }} {{ booking.period === 'week' ? '周' : booking.period === 'year' ? '年' : '月' }}</td>
            <td>{{ fmtMoney(booking.amount) }}</td>
            <td>
              <span class="badge" :class="statusLabel(booking.status)[1]">{{ statusLabel(booking.status)[0] }}</span>
            </td>
            <td><small>{{ fmtTime(booking.created_at || booking.createdAt) }}</small></td>
          </tr>
          <tr v-if="!list.length"><td colspan="9" class="empty">暂无院子预定</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
