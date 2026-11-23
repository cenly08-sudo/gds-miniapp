<script setup>
import { ref, reactive, onMounted } from 'vue'
import { orderApi } from '../api'
import { showToast } from '../store'

const list = ref([])
const loading = ref(false)
const statusFilter = ref('all')
const shipTarget = ref(null)
const shipForm = reactive({ company: '顺丰速运', no: '' })

const statusMeta = {
  unpaid: ['待支付', 'review'], paid: ['待发货', 'pending'], shipped: ['已发货', 'pass'],
  done: ['已完成', 'pass'], closed: ['已关闭', 'off'],
}

async function load() {
  loading.value = true
  try {
    const params = {}
    if (statusFilter.value !== 'all') params.where = { status: statusFilter.value }
    const r = await orderApi.list(params)
    list.value = r.list || []
  } catch (e) {
    showToast(e && e.message ? e.message : '加载失败', 'err')
  } finally {
    loading.value = false
  }
}

function fmtTime(t) {
  if (!t) return '-'
  const d = new Date(t)
  return isNaN(d.getTime()) ? '-' : d.toLocaleString('zh-CN', { hour12: false })
}
function fmtMoney(n) { return '¥' + ((Number(n) || 0) / 100).toFixed(2) }
function itemSummary(o) {
  const items = o.items || []
  if (!items.length) return '-'
  const first = items[0]
  return (first.name || first.foodName || first.foodId || '商品') + (items.length > 1 ? ` 等${items.length}件` : '')
}

async function doShip() {
  if (!shipForm.no.trim()) { showToast('请填写快递单号', 'err'); return }
  const oid = shipTarget.value._id || shipTarget.value.orderNo
  if (!oid) { showToast('订单缺少 _id，无法发货', 'err'); return }
  try {
    await orderApi.ship(oid, shipForm.company, shipForm.no.trim())
    showToast('发货成功')
    shipTarget.value = null
    shipForm.no = ''
    load()
  } catch (e) {
    showToast(e && e.message ? e.message : '发货失败', 'err')
  }
}

async function closeOrder(o) {
  if (!window.confirm('确认关闭该未支付订单？')) return
  const oid = o._id || o.orderNo
  if (!oid) { showToast('订单缺少 _id，无法操作', 'err'); return }
  try {
    await orderApi.close(oid)
    showToast('订单已关闭')
    load()
  } catch (e) {
    showToast(e && e.message ? e.message : '操作失败', 'err')
  }
}

onMounted(load)
</script>

<template>
  <div>
    <div class="card">
      <div class="toolbar">
        <select v-model="statusFilter" @change="load">
          <option value="all">全部状态</option>
          <option value="unpaid">待支付</option>
          <option value="paid">待发货</option>
          <option value="shipped">已发货</option>
          <option value="done">已完成</option>
          <option value="closed">已关闭</option>
        </select>
        <button class="btn btn-sm" @click="load">刷新</button>
        <div class="spacer"></div>
        <span style="color:var(--text-sub);font-size:12px">共 {{ list.length }} 笔</span>
      </div>

      <div v-if="loading" class="loading">加载中…</div>
      <table v-else>
        <thead>
          <tr>
            <th>订单号</th><th>商品</th><th>收货人</th><th>金额</th>
            <th>状态</th><th>物流</th><th>下单时间</th><th style="width:120px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="o in list" :key="o.orderNo || o._id">
            <td><small>{{ o.orderNo || o._id }}</small></td>
            <td>{{ itemSummary(o) }}</td>
            <td>
              {{ (o.address && o.address.name) || '-' }}
              <br /><small style="color:var(--text-sub)">{{ (o.address && o.address.phone) || '' }}</small>
            </td>
            <td>{{ fmtMoney(o.totalAmount) }}</td>
            <td>
              <span class="badge" :class="(statusMeta[o.status] || [o.status, 'off'])[1]">
                {{ (statusMeta[o.status] || [o.status])[0] }}
              </span>
            </td>
            <td>
              <small v-if="o.expressNo">{{ o.expressCompany }}<br />{{ o.expressNo }}</small>
              <span v-else style="color:var(--text-sub)">-</span>
            </td>
            <td><small>{{ fmtTime(o.createdAt || o.paidAt) }}</small></td>
            <td>
              <div class="actions">
                <button v-if="o.status === 'paid'" class="btn btn-gold btn-sm" @click="shipTarget = o">发货</button>
                <button v-if="o.status === 'unpaid'" class="btn btn-ghost btn-sm" @click="closeOrder(o)">关闭</button>
                <span v-if="['shipped','done','closed'].includes(o.status)" style="color:var(--text-sub);font-size:12px">—</span>
              </div>
            </td>
          </tr>
          <tr v-if="!list.length"><td colspan="8" class="empty">暂无订单</td></tr>
        </tbody>
      </table>
    </div>

    <!-- 发货弹层 -->
    <div v-if="shipTarget" class="modal-mask" @click.self="shipTarget = null">
      <div class="modal" style="width:460px">
        <h3>订单发货</h3>
        <p style="color:var(--text-sub);margin-bottom:16px;font-size:13px">
          订单：{{ shipTarget.orderNo || shipTarget._id }} ｜ 收货：{{ (shipTarget.address && shipTarget.address.name) || '-' }}
        </p>
        <div class="field">
          <label>快递公司</label>
          <select v-model="shipForm.company">
            <option>顺丰速运</option><option>京东物流</option><option>中通快递</option>
            <option>圆通速递</option><option>韵达快递</option><option>邮政EMS</option><option>其他</option>
          </select>
        </div>
        <div class="field">
          <label>快递单号 *</label>
          <input v-model="shipForm.no" placeholder="请输入真实快递单号" @keyup.enter="doShip" />
        </div>
        <div class="modal-foot">
          <button class="btn btn-ghost" @click="shipTarget = null">取消</button>
          <button class="btn btn-gold" @click="doShip">确认发货</button>
        </div>
      </div>
    </div>
  </div>
</template>
