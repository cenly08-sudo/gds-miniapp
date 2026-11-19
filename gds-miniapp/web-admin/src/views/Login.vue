<script setup>
import { ref } from 'vue'
import { authApi } from '../api'
import { setSession } from '../api/client'
import { showToast } from '../store'

const emit = defineEmits(['login'])
const username = ref('')
const password = ref('')
const loading = ref(false)
const err = ref('')

async function doLogin() {
  err.value = ''
  if (!username.value || !password.value) {
    err.value = '请输入账号和密码'
    return
  }
  loading.value = true
  try {
    const r = await authApi.login(username.value.trim(), password.value)
    setSession(r.token, r.admin)
    showToast('登录成功')
    emit('login')
  } catch (e) {
    err.value = e && e.message ? e.message : '登录失败'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="login-page">
    <div class="login-box">
      <div class="login-brand">
        <div class="logo">耕</div>
        <h1>运营管理后台</h1>
        <p>共港食安耕读园 · 一期运营版</p>
      </div>
      <form @submit.prevent="doLogin">
        <div class="err-msg">{{ err }}</div>
        <div class="field">
          <label>账号</label>
          <input v-model="username" autocomplete="username" placeholder="运营人员账号" />
        </div>
        <div class="field">
          <label>密码</label>
          <input v-model="password" type="password" autocomplete="current-password" placeholder="密码" @keyup.enter="doLogin" />
        </div>
        <button class="btn btn-gold btn-block" :disabled="loading" type="submit">
          {{ loading ? '登录中…' : '登 录' }}
        </button>
      </form>
      <p style="text-align:center;color:#9a96ab;font-size:12px;margin-top:20px">
        仅限已授权运营人员登录 · 账号由管理员在云端分配
      </p>
    </div>
  </div>
</template>
