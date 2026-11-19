<script setup>
import { ref, onMounted } from 'vue'
import { userApi } from '../api'
import { showToast } from '../store'

const list = ref([])
const loading = ref(false)
const keyword = ref('')
const role = ref('')
const selected = ref(null)
const saving = ref(false)

const roleOptions = [
  { value: '', label: '全部角色' },
  { value: 'admin', label: '管理员' },
  { value: 'owner', label: '社长' },
  { value: 'member', label: '社员' },
  { value: 'guest', label: '游客' },
]

function roleLabel(value) {
  return roleOptions.find((x) => x.value === value)?.label || value || '社员'
}
function fmtTime(value) {
  if (!value) return '—'
  try { return new Date(value).toLocaleString('zh-CN', { hour12: false }) } catch (e) { return '—' }
}
function userName(row) { return row.nickname || '未设置昵称' }

async function load() {
  loading.value = true
  try {
    const r = await userApi.list({ keyword: keyword.value.trim(), role: role.value, limit: 200 })
    list.value = r.list || []
  } catch (e) {
    showToast(e && e.message ? e.message : '加载用户失败', 'err')
  } finally {
    loading.value = false
  }
}

async function openDetail(row) {
  try {
    const r = await userApi.detail(row.id)
    selected.value = r.user || row
  } catch (e) {
    showToast(e && e.message ? e.message : '加载用户详情失败', 'err')
  }
}

async function saveRole() {
  if (!selected.value || saving.value) return
  saving.value = true
  try {
    await userApi.updateRole(selected.value.id, selected.value.role)
    showToast('用户角色已更新')
    selected.value = null
    await load()
  } catch (e) {
    showToast(e && e.message ? e.message : '角色更新失败', 'err')
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<template>
  <div>
    <div class="card">
      <div class="hd">
        <div>
          <h3>用户管理</h3>
          <p class="subline">查看小程序用户、微信身份和角色；openid 仅显示脱敏值，完整身份不在后台页面展示。</p>
        </div>
        <button class="btn btn-ghost" @click="load">刷新</button>
      </div>
      <div class="toolbar">
        <input v-model="keyword" placeholder="搜索昵称" @keyup.enter="load" />
        <select v-model="role" @change="load">
          <option v-for="item in roleOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
        </select>
        <button class="btn" @click="load">搜索</button>
        <span class="toolbar-count">共 {{ list.length }} 位</span>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>用户</th><th>角色</th><th>openid</th><th>手机号</th><th>店铺状态</th><th>注册时间</th><th>操作</th></tr>
          </thead>
          <tbody>
            <tr v-for="row in list" :key="row.id">
              <td>
                <div class="user-cell">
                  <img v-if="row.avatarUrl" :src="row.avatarUrl" class="user-avatar" />
                  <div v-else class="user-avatar fallback">{{ userName(row).slice(0, 1) }}</div>
                  <div><b>{{ userName(row) }}</b><small>ID: {{ row.id }}</small></div>
                </div>
              </td>
              <td><span class="badge" :class="'role-' + row.role">{{ roleLabel(row.role) }}</span></td>
              <td><code>{{ row.openid || '—' }}</code></td>
              <td>{{ row.phone || '—' }}</td>
              <td>{{ row.shopStatus === 'open' ? '已开店' : row.shopStatus === 'pending' ? '审核中' : '未开店' }}</td>
              <td class="muted">{{ fmtTime(row.createdAt) }}</td>
              <td><button class="btn btn-ghost btn-sm" @click="openDetail(row)">查看 / 改角色</button></td>
            </tr>
            <tr v-if="!list.length"><td colspan="7" class="empty">{{ loading ? '加载中…' : '暂无用户记录' }}</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="selected" class="modal-mask" @click.self="selected = null">
      <div class="modal user-modal">
        <h3>用户详情</h3>
        <div class="detail-head">
          <img v-if="selected.avatarUrl" :src="selected.avatarUrl" class="detail-avatar" />
          <div>
            <b>{{ userName(selected) }}</b>
            <p>用户 ID：{{ selected.id }}</p>
            <p>openid：{{ selected.openid || '未记录' }}</p>
          </div>
        </div>
        <div class="detail-grid">
          <div><span>手机号</span><b>{{ selected.phone || '未填写' }}</b></div>
          <div><span>注册时间</span><b>{{ fmtTime(selected.createdAt) }}</b></div>
          <div><span>店铺状态</span><b>{{ selected.shopStatus === 'open' ? '已开店' : '未开店' }}</b></div>
          <div><span>当前角色</span><select v-model="selected.role"><option v-for="item in roleOptions.slice(1)" :key="item.value" :value="item.value">{{ item.label }}</option></select></div>
        </div>
        <p class="hint">角色变更会影响小程序端权限。管理员角色属于高权限操作，请仅给可信人员授予。</p>
        <div class="modal-foot"><button class="btn btn-ghost" @click="selected = null">取消</button><button class="btn" :disabled="saving" @click="saveRole">{{ saving ? '保存中…' : '保存角色' }}</button></div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.hd { display:flex; justify-content:space-between; align-items:flex-start; gap:16px; margin-bottom:16px; }
.hd h3 { margin:0; }
.subline { color:var(--text-sub); font-size:13px; margin-top:5px; }
.toolbar-count { margin-left:auto; color:var(--text-sub); font-size:13px; }
.user-cell { display:flex; align-items:center; gap:9px; min-width:150px; }
.user-cell b { display:block; }
.user-cell small { display:block; color:var(--text-sub); font-size:11px; margin-top:3px; }
.user-avatar { width:38px; height:38px; border-radius:50%; object-fit:cover; background:#eee; }
.user-avatar.fallback { display:flex; align-items:center; justify-content:center; background:#eeeaf8; color:var(--primary); font-weight:600; }
.muted { color:var(--text-sub); font-size:12px; }
.badge.role-admin { background:#fdeaea; color:#c0392b; }
.badge.role-owner { background:#e6f6ed; color:#1a8a4a; }
.badge.role-member { background:#eef0f3; color:#5b6472; }
.badge.role-guest { background:#f4f2f9; color:#8b889a; }
.user-modal { width:560px; }
.detail-head { display:flex; align-items:center; gap:14px; padding:14px; background:#faf9fd; border-radius:9px; }
.detail-avatar { width:64px; height:64px; border-radius:50%; object-fit:cover; background:#eee; }
.detail-head b { font-size:18px; color:var(--primary); }
.detail-head p { color:var(--text-sub); font-size:12px; margin-top:5px; }
.detail-grid { display:grid; grid-template-columns:1fr 1fr; gap:14px; margin-top:18px; }
.detail-grid > div { padding:12px; border:1px solid var(--border); border-radius:8px; }
.detail-grid span { display:block; color:var(--text-sub); font-size:12px; margin-bottom:6px; }
.detail-grid b { font-size:14px; }
.detail-grid select { width:100%; padding:6px 8px; border:1px solid var(--border); border-radius:6px; }
.hint { color:var(--text-sub); font-size:12px; line-height:1.6; margin-top:16px; }
@media (max-width:720px) { .toolbar-count { margin-left:0; } .detail-grid { grid-template-columns:1fr; } }
</style>
