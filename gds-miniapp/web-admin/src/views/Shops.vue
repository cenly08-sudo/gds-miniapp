<script setup>
import { ref, onMounted } from 'vue'
import { shopApi } from '../api'
import { showToast } from '../store'

const list = ref([])
const loading = ref(false)
const status = ref('pending')
const detail = ref(null)
const rejectTarget = ref(null)
const rejectReason = ref('资质不符，请补充后重新提交')

async function load() {
  loading.value = true
  try {
    const r = await shopApi.list(status.value)
    list.value = r.list || []
  } catch (e) {
    showToast(e && e.message ? e.message : '加载失败', 'err')
  } finally {
    loading.value = false
  }
}

async function approve(id) {
  if (!window.confirm('确认通过该店铺的资质申请？通过后店主即可发布商品。')) return
  try {
    await shopApi.approve(id)
    showToast('已通过')
    detail.value = null
    load()
  } catch (e) {
    showToast(e && e.message ? e.message : '操作失败', 'err')
  }
}

async function reject(id) {
  try {
    await shopApi.reject(id, rejectReason.value)
    showToast('已拒绝')
    rejectTarget.value = null
    load()
  } catch (e) {
    showToast(e && e.message ? e.message : '操作失败', 'err')
  }
}

function fmtTime(t) {
  if (!t) return '-'
  const d = new Date(t)
  return isNaN(d.getTime()) ? '-' : d.toLocaleString('zh-CN', { hour12: false })
}
function licenseOf(a) {
  return a.licenseUrl || a.license || (a.licenseImages && a.licenseImages[0]) || ''
}

onMounted(load)
</script>

<template>
  <div>
    <div class="card">
      <div class="toolbar">
        <select v-model="status" @change="load">
          <option value="pending">待审核</option>
          <option value="approved">已通过</option>
          <option value="rejected">已拒绝</option>
          <option value="">全部</option>
        </select>
        <button class="btn btn-sm" @click="load">刷新</button>
        <div class="spacer"></div>
        <span style="color:var(--text-sub);font-size:12px">共 {{ list.length }} 份申请</span>
      </div>

      <div v-if="loading" class="loading">加载中…</div>
      <table v-else>
        <thead>
          <tr>
            <th>店铺名称</th><th>申请人</th><th>联系方式</th>
            <th>提交时间</th><th>状态</th><th style="width:160px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="a in list" :key="a._id">
            <td><b>{{ a.name || a.shopName || '-' }}</b></td>
            <td>{{ a.contactName || a.ownerName || a.userName || '-' }}</td>
            <td>{{ a.contactPhone || a.phone || '-' }}</td>
            <td><small>{{ fmtTime(a.created_at || a.createdAt) }}</small></td>
            <td>
              <span class="badge" :class="a.status==='approved'?'pass':a.status==='rejected'?'risky':'pending'">
                {{ a.status==='approved'?'已通过':a.status==='rejected'?'已拒绝':'待审核' }}
              </span>
            </td>
            <td>
              <div class="actions">
                <button class="btn btn-ghost btn-sm" @click="detail = a">查看资质</button>
                <template v-if="a.status === 'pending'">
                  <button class="btn btn-sm" @click="approve(a._id)">通过</button>
                  <button class="btn btn-danger btn-sm" @click="rejectTarget = a">拒绝</button>
                </template>
              </div>
            </td>
          </tr>
          <tr v-if="!list.length"><td colspan="6" class="empty">暂无{{ status==='pending'?'待审':'' }}申请</td></tr>
        </tbody>
      </table>
    </div>

    <!-- 资质详情 -->
    <div v-if="detail" class="modal-mask" @click.self="detail = null">
      <div class="modal" style="width:520px">
        <h3>店铺资质 · {{ detail.name || detail.shopName || '-' }}</h3>
        <div style="margin:16px 0;line-height:2;font-size:13px">
          <p><b>申请人：</b>{{ detail.contactName || detail.ownerName || detail.userName || '-' }}</p>
          <p><b>联系方式：</b>{{ detail.contactPhone || detail.phone || '-' }}</p>
          <p><b>经营地址：</b>{{ detail.address || '-' }}</p>
          <p><b>营业执照号：</b>{{ detail.licenseNo || '-' }}</p>
          <p><b>提交时间：</b>{{ fmtTime(detail.created_at || detail.createdAt) }}</p>
        </div>
        <div v-if="licenseOf(detail)" class="field">
          <label>资质图片</label>
          <a :href="licenseOf(detail)" target="_blank" rel="noopener">
            <img :src="licenseOf(detail)" style="max-width:100%;max-height:260px;border-radius:8px;border:1px solid var(--border)" alt="资质图片" />
          </a>
          <small style="color:var(--text-sub);display:block;margin-top:6px">点击图片可在新标签页查看大图</small>
        </div>
        <div v-else class="empty">未上传资质图片</div>
        <div class="modal-foot">
          <button class="btn btn-ghost" @click="detail = null">关闭</button>
          <template v-if="detail.status === 'pending'">
            <button class="btn btn-danger" @click="rejectTarget = detail; detail = null">拒绝</button>
            <button class="btn btn-gold" @click="approve(detail._id)">通过</button>
          </template>
        </div>
      </div>
    </div>

    <!-- 拒绝原因 -->
    <div v-if="rejectTarget" class="modal-mask" @click.self="rejectTarget = null">
      <div class="modal" style="width:440px">
        <h3>拒绝店铺申请</h3>
        <div class="field">
          <label>拒绝原因</label>
          <textarea v-model="rejectReason"></textarea>
        </div>
        <div class="modal-foot">
          <button class="btn btn-ghost" @click="rejectTarget = null">取消</button>
          <button class="btn btn-danger" @click="reject(rejectTarget._id)">确认拒绝</button>
        </div>
      </div>
    </div>
  </div>
</template>
