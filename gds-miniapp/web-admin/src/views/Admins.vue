<script setup>
/**
 * 账号管理（仅超级管理员可见）
 * - 创建/停用/启用运营者账号
 * - 重置他人密码、删除账号
 * - 绑定运营者的微信 openid（决定其业务操作以哪个 admin 身份落库）
 */
import { ref, onMounted } from 'vue'
import { adminApi } from '../api'
import { showToast } from '../store'

const list = ref([])
const loading = ref(false)
const showCreate = ref(false)

const form = ref({ username: '', password: '', displayName: '', role: 'admin', bindOpenid: '' })
const creating = ref(false)

async function load() {
  loading.value = true
  try {
    const r = await adminApi.list()
    list.value = (r && r.list) || []
  } catch (e) {
    showToast(e && e.message ? e.message : '加载账号失败', 'err')
  } finally {
    loading.value = false
  }
}

async function create() {
  const f = form.value
  if (!f.username.trim()) { showToast('请输入账号', 'err'); return }
  if (!f.password || f.password.length < 8) { showToast('密码至少 8 位', 'err'); return }
  creating.value = true
  try {
    await adminApi.create({
      username: f.username.trim(),
      password: f.password,
      displayName: (f.displayName || '').trim(),
      role: f.role,
      bindOpenid: (f.bindOpenid || '').trim(),
    })
    showToast(`运营者账号 ${f.username.trim()} 已创建`)
    form.value = { username: '', password: '', displayName: '', role: 'admin', bindOpenid: '' }
    showCreate.value = false
    await load()
  } catch (e) {
    showToast(e && e.message ? e.message : '创建失败', 'err')
  } finally {
    creating.value = false
  }
}

async function toggle(row) {
  try {
    await adminApi.update({ id: row.id, enabled: !row.enabled })
    showToast(row.enabled ? '账号已停用' : '账号已启用')
    await load()
  } catch (e) {
    showToast(e && e.message ? e.message : '操作失败', 'err')
  }
}

async function resetPwd(row) {
  const p = window.prompt(`为「${row.displayName || row.username}」设置新密码（至少 8 位）：`)
  if (!p) return
  if (p.length < 8) { showToast('密码至少 8 位', 'err'); return }
  try {
    await adminApi.resetPassword(row.id, p)
    showToast('密码已重置')
  } catch (e) {
    showToast(e && e.message ? e.message : '重置失败', 'err')
  }
}

async function remove(row) {
  if (!window.confirm(`确定删除账号「${row.displayName || row.username}」？此操作不可恢复。`)) return
  try {
    await adminApi.remove(row.id)
    showToast('账号已删除')
    await load()
  } catch (e) {
    showToast(e && e.message ? e.message : '删除失败', 'err')
  }
}

function roleLabel(role) {
  return role === 'super_admin' ? '超级管理员' : '运营者'
}
function fmtTime(ts) {
  if (!ts) return '—'
  try { return new Date(ts).toLocaleString('zh-CN', { hour12: false }) } catch (e) { return '—' }
}

onMounted(load)
</script>

<template>
  <div>
    <div class="card">
      <div class="hd">
        <div>
          <h3>运营账号</h3>
          <p style="color:var(--text-sub);font-size:13px;margin:4px 0 0">
            超级管理员可创建运营者、停用/启用、重置密码与删除。运营者只能管理业务数据，不能管理账号。
          </p>
        </div>
        <button class="btn" @click="showCreate = !showCreate">{{ showCreate ? '收起' : '+ 新建运营者' }}</button>
      </div>

      <!-- 新建表单 -->
      <div v-if="showCreate" class="create-box">
        <div class="field-row">
          <div class="field">
            <label>账号（登录用，英文/数字）</label>
            <input v-model="form.username" placeholder="如 ops02" autocomplete="off" />
          </div>
          <div class="field">
            <label>显示名</label>
            <input v-model="form.displayName" placeholder="如 运营-小王" autocomplete="off" />
          </div>
        </div>
        <div class="field-row">
          <div class="field">
            <label>初始密码（至少 8 位）</label>
            <input v-model="form.password" type="password" placeholder="如 Ops@2026xxx" autocomplete="off" />
          </div>
          <div class="field">
            <label>绑定微信 openid（可选）</label>
            <input v-model="form.bindOpenid" placeholder="运营者的管理员 openid，留空则用主管理员身份" autocomplete="off" />
          </div>
        </div>
        <button class="btn" :disabled="creating" @click="create">{{ creating ? '创建中…' : '确认创建' }}</button>
        <span style="color:var(--text-sub);font-size:12px;margin-left:12px">
          openid 决定该运营者操作商品/订单时以哪个微信身份落库；高级用法，一般留空即可。
        </span>
      </div>

      <!-- 列表 -->
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>账号</th><th>显示名</th><th>角色</th><th>状态</th>
              <th>绑定 openid</th><th>创建时间</th><th>最近登录</th><th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in list" :key="row.id">
              <td><code>{{ row.username }}</code></td>
              <td>{{ row.displayName }}</td>
              <td>
                <span class="badge" :class="row.role === 'super_admin' ? 'badge-purple' : 'badge-gray'">
                  {{ roleLabel(row.role) }}
                </span>
              </td>
              <td>
                <span class="badge" :class="row.enabled ? 'badge-green' : 'badge-red'">
                  {{ row.enabled ? '启用' : '停用' }}
                </span>
              </td>
              <td style="font-size:12px;color:var(--text-sub)">{{ row.bindOpenid || '—' }}</td>
              <td style="font-size:12px;color:var(--text-sub)">{{ fmtTime(row.createdAt) }}</td>
              <td style="font-size:12px;color:var(--text-sub)">{{ fmtTime(row.lastLoginAt) }}</td>
              <td>
                <template v-if="row.role !== 'super_admin'">
                  <button class="btn btn-ghost btn-sm" @click="toggle(row)">{{ row.enabled ? '停用' : '启用' }}</button>
                  <button class="btn btn-ghost btn-sm" @click="resetPwd(row)">重置密码</button>
                  <button class="btn btn-ghost btn-sm danger" @click="remove(row)">删除</button>
                </template>
                <span v-else style="color:var(--text-sub);font-size:12px">当前主账号</span>
              </td>
            </tr>
            <tr v-if="!list.length">
              <td colspan="8" style="text-align:center;color:var(--text-sub);padding:32px">
                {{ loading ? '加载中…' : '暂无账号' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<style scoped>
.hd { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 16px; }
.hd h3 { margin: 0; }
.create-box { background: var(--bg, #faf9fd); border: 1px solid var(--line, #ece9f3); border-radius: 8px; padding: 16px; margin-bottom: 18px; }
.field-row { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 12px; }
.field label { font-size: 12px; color: var(--text-sub); }
.table-wrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--line, #ece9f3); white-space: nowrap; }
th { font-size: 12px; color: var(--text-sub); font-weight: 600; }
.badge { display: inline-block; padding: 2px 9px; border-radius: 10px; font-size: 12px; }
.badge-purple { background: #efeaf9; color: #6b46c1; }
.badge-gray { background: #eef0f3; color: #5b6472; }
.badge-green { background: #e6f6ec; color: #1a8a4a; }
.badge-red { background: #fdeaea; color: #c0392b; }
.btn.danger { color: #c0392b; }
code { background: #f4f2f9; padding: 2px 6px; border-radius: 4px; font-size: 12px; }
@media (max-width: 720px) { .field-row { grid-template-columns: 1fr; } }
</style>
