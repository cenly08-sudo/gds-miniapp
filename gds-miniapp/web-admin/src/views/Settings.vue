<script setup>
import { ref } from 'vue'
import { authApi } from '../api'
import { getGatewayUrl } from '../api/client'
import { showToast } from '../store'

const oldPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const loading = ref(false)

async function submit() {
  if (!oldPassword.value || !newPassword.value) {
    showToast('请填写原密码和新密码', 'err'); return
  }
  if (newPassword.value.length < 8) {
    showToast('新密码至少 8 位', 'err'); return
  }
  if (newPassword.value !== confirmPassword.value) {
    showToast('两次输入的新密码不一致', 'err'); return
  }
  loading.value = true
  try {
    await authApi.changePassword(oldPassword.value, newPassword.value)
    showToast('密码已修改，请用新密码重新登录')
    oldPassword.value = newPassword.value = confirmPassword.value = ''
    // 让 App 感知 token 失效并回登录页
    setTimeout(() => window.location.reload(), 1200)
  } catch (e) {
    showToast(e && e.message ? e.message : '修改失败', 'err')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div>
    <div class="card" style="max-width:520px">
      <h3>修改登录密码</h3>
      <div class="field">
        <label>原密码</label>
        <input v-model="oldPassword" type="password" autocomplete="off" />
      </div>
      <div class="field">
        <label>新密码（至少 8 位）</label>
        <input v-model="newPassword" type="password" autocomplete="off" />
      </div>
      <div class="field">
        <label>确认新密码</label>
        <input v-model="confirmPassword" type="password" autocomplete="off" @keyup.enter="submit" />
      </div>
      <button class="btn" :disabled="loading" @click="submit">{{ loading ? '提交中…' : '确认修改' }}</button>
    </div>
    <div class="card" style="max-width:520px">
      <h3>连接信息</h3>
      <p style="color:var(--text-sub);line-height:1.8">
        网关地址：<code style="background:#f4f2f9;padding:2px 6px;border-radius:4px">{{ getGatewayUrl() }}</code>
      </p>
      <p style="color:var(--text-sub);line-height:1.8;font-size:13px">
        如需修改网关地址，编辑静态托管目录中的 <code>config.js</code>，无需重新构建。
      </p>
    </div>
  </div>
</template>
