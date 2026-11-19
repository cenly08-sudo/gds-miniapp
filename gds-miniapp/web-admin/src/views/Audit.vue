<script setup>
import { ref, onMounted } from 'vue'
import { auditApi } from '../api'
import { showToast } from '../store'

const list = ref([])
const loading = ref(false)
const statusFilter = ref('all')
const targetType = ref('all')
const detail = ref(null)      // { state, tasks, targetType, targetId }
const rejectTarget = ref(null)
const rejectReason = ref('')

const typeLabel = { post: '帖子', goods: '商品', yard: '院子' }
const statusMeta = {
  pass: ['通过', 'pass'], pending: ['待审', 'pending'],
  review: ['人工复核', 'review'], risky: ['违规', 'risky'],
}

async function load() {
  loading.value = true
  try {
    const params = { limit: 200 }
    if (statusFilter.value !== 'all') params.status = statusFilter.value
    if (targetType.value !== 'all') params.targetType = targetType.value
    const r = await auditApi.list(params)
    list.value = r.list || []
  } catch (e) {
    showToast(e && e.message ? e.message : '加载失败', 'err')
  } finally {
    loading.value = false
  }
}

async function openDetail(row) {
  try {
    const r = await auditApi.detail(row.targetType, row.targetId)
    detail.value = Object.assign({ targetType: row.targetType, targetId: row.targetId }, r)
  } catch (e) {
    showToast(e && e.message ? e.message : '加载详情失败', 'err')
  }
}

async function doReview(type, id, status, reason = '') {
  try {
    await auditApi.review(type, id, status, reason)
    showToast(status === 'pass' ? '已通过，内容恢复公开' : '已判定违规并下架')
    detail.value = null
    rejectTarget.value = null
    rejectReason.value = ''
    load()
  } catch (e) {
    showToast(e && e.message ? e.message : '复核失败', 'err')
  }
}

function fmtTime(t) {
  if (!t) return '-'
  const d = new Date(t)
  return isNaN(d.getTime()) ? '-' : d.toLocaleString('zh-CN', { hour12: false })
}

onMounted(load)
</script>

<template>
  <div>
    <div class="card">
      <div class="toolbar">
        <select v-model="statusFilter" @change="load">
          <option value="all">全部状态</option>
          <option value="pending">待审</option>
          <option value="review">人工复核</option>
          <option value="risky">违规</option>
          <option value="pass">通过</option>
        </select>
        <select v-model="targetType" @change="load">
          <option value="all">全部类型</option>
          <option value="post">帖子</option>
          <option value="goods">商品</option>
          <option value="yard">院子</option>
        </select>
        <button class="btn btn-sm" @click="load">刷新</button>
        <div class="spacer"></div>
        <span style="color:var(--text-sub);font-size:12px">共 {{ list.length }} 项</span>
      </div>

      <div v-if="loading" class="loading">加载中…</div>
      <table v-else>
        <thead>
          <tr>
            <th>类型</th><th>内容 ID</th><th>聚合状态</th><th>命中标签</th>
            <th>任务数</th><th>更新时间</th><th style="width:200px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in list" :key="row._id">
            <td>{{ typeLabel[row.targetType] || row.targetType }}</td>
            <td><small>{{ row.targetId }}</small></td>
            <td><span class="badge" :class="(statusMeta[row.status] || [row.status, 'off'])[1]">{{ (statusMeta[row.status] || [row.status])[0] }}</span></td>
            <td>{{ (row.labels || []).join('、') || '-' }}</td>
            <td>{{ row.count || 0 }}</td>
            <td><small>{{ fmtTime(row.updatedAt) }}</small></td>
            <td>
              <div class="actions">
                <button class="btn btn-ghost btn-sm" @click="openDetail(row)">查看详情</button>
                <button class="btn btn-sm" @click="doReview(row.targetType, row.targetId, 'pass')">通过</button>
                <button class="btn btn-danger btn-sm" @click="rejectTarget = row">下架</button>
              </div>
            </td>
          </tr>
          <tr v-if="!list.length"><td colspan="7" class="empty">{{ statusFilter==='all' && targetType==='all' ? '暂无审核记录（内容发布后会自动出现）' : '该筛选条件下暂无记录' }}</td></tr>
        </tbody>
      </table>
    </div>

    <!-- 详情弹层 -->
    <div v-if="detail" class="modal-mask" @click.self="detail = null">
      <div class="modal">
        <h3>审核详情 · {{ typeLabel[detail.targetType] || detail.targetType }}</h3>
        <p style="color:var(--text-sub);font-size:13px;margin-bottom:14px">内容 ID：{{ detail.targetId }}</p>

        <div v-if="detail.content" class="audit-content">
          <div class="audit-content-head">
            <strong>{{ detail.content.title || '无标题' }}</strong>
            <span class="badge" :class="(statusMeta[detail.content.auditStatus] || [detail.content.auditStatus, 'off'])[1]">
              {{ (statusMeta[detail.content.auditStatus] || [detail.content.auditStatus || '待审'])[0] }}
            </span>
          </div>
          <div class="audit-meta">作者：{{ detail.content.authorName || detail.content.authorId || '-' }}</div>
          <div class="audit-text">{{ detail.content.content || '（无文字内容）' }}</div>
          <div v-if="detail.content.images && detail.content.images.length" class="audit-images">
            <a v-for="(img, i) in detail.content.images" :key="img + i" :href="img" target="_blank" rel="noreferrer">
              <img :src="img" :alt="`内容图片 ${i + 1}`" />
            </a>
          </div>
          <div v-if="detail.content.audio && (detail.content.audio.url || detail.content.audio.name)" class="audit-audio">
            音频：{{ detail.content.audio.name || detail.content.audio.url }}
          </div>
        </div>
        <p v-else class="empty">未找到业务内容记录（可能已被删除）</p>

        <table v-if="detail.tasks && detail.tasks.length">
          <thead><tr><th>任务</th><th>媒体</th><th>状态</th><th>标签</th><th>来源</th></tr></thead>
          <tbody>
            <tr v-for="t in detail.tasks" :key="t._id">
              <td><small>{{ t.traceId }}</small></td>
              <td>{{ t.mediaType || 'image' }}</td>
              <td><span class="badge" :class="(statusMeta[t.status] || [t.status,'off'])[1]">{{ (statusMeta[t.status] || [t.status])[0] }}</span></td>
              <td>{{ t.labelText || t.label || '-' }}</td>
              <td>{{ t.source || '-' }}</td>
            </tr>
          </tbody>
        </table>
        <p v-else class="empty">该对象暂无媒体审核任务</p>
        <div class="modal-foot">
          <button class="btn btn-ghost" @click="detail = null">关闭</button>
          <button class="btn" @click="doReview(detail.targetType, detail.targetId, 'pass')">通过并公开</button>
          <button class="btn btn-danger" @click="rejectTarget = detail; detail = null">判定违规下架</button>
        </div>
      </div>
    </div>

    <!-- 下架原因弹层 -->
    <div v-if="rejectTarget" class="modal-mask" @click.self="rejectTarget = null">
      <div class="modal" style="width:440px">
        <h3>判定违规并下架</h3>
        <p style="color:var(--text-sub);font-size:13px;margin-bottom:14px">
          {{ typeLabel[rejectTarget.targetType] || rejectTarget.targetType }} · {{ rejectTarget.targetId }}
        </p>
        <div class="field">
          <label>原因（可选）</label>
          <input v-model="rejectReason" placeholder="如：含违规图片 / 虚假宣传" />
        </div>
        <div class="modal-foot">
          <button class="btn btn-ghost" @click="rejectTarget = null">取消</button>
          <button class="btn btn-danger" @click="doReview(rejectTarget.targetType, rejectTarget.targetId, 'risky', rejectReason)">确认下架</button>
        </div>
      </div>
    </div>
  </div>
</template>
