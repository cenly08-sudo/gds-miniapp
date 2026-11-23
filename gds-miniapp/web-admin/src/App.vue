<script setup>
import { computed, onMounted } from 'vue'
import { store, isLogin, navigate, showToast, syncFromStorage } from './store'
import { clearSession } from './api/client'
import { authApi } from './api'
import LoginView from './views/Login.vue'
import DashboardView from './views/Dashboard.vue'
import GoodsView from './views/Goods.vue'
import OrdersView from './views/Orders.vue'
import BookingsView from './views/Bookings.vue'
import YardsView from './views/Yards.vue'
import AuditView from './views/Audit.vue'
import ShopsView from './views/Shops.vue'
import SettingsView from './views/Settings.vue'
import AdminsView from './views/Admins.vue'
import UsersView from './views/Users.vue'

const pages = {
  dashboard: { title: '数据看板', comp: DashboardView, group: 'overview' },
  goods: { title: '商品管理', comp: GoodsView, group: 'biz' },
  orders: { title: '订单管理', comp: OrdersView, group: 'biz' },
  bookings: { title: '院子预定', comp: BookingsView, group: 'biz' },
  yards: { title: '院子管理', comp: YardsView, group: 'biz' },
  audit: { title: '内容审核', comp: AuditView, group: 'biz' },
  shops: { title: '店铺审核', comp: ShopsView, group: 'biz' },
  settings: { title: '账号设置', comp: SettingsView, group: 'sys' },
  admins: { title: '账号管理', comp: AdminsView, group: 'sys', superOnly: true },
  users: { title: '用户管理', comp: UsersView, group: 'sys', superOnly: true },
}

const isSuper = computed(() => !!(store.admin && store.admin.role === 'super_admin'))

const navGroups = computed(() => [
  { key: 'overview', label: '概览', items: [['dashboard', '▦', '数据看板']] },
  { key: 'biz', label: '业务管理', items: [
    ['goods', '◫', '商品管理'],
    ['orders', '▤', '订单管理'],
    ['bookings', '◇', '院子预定'],
    ['yards', '⌂', '院子管理'],
    ['audit', '◉', '内容审核'],
    ['shops', '▣', '店铺审核'],
  ] },
  { key: 'sys', label: '系统', items: [
    ['settings', '⚙', '账号设置'],
    ...(isSuper.value ? [['admins', '◈', '账号管理'], ['users', '♙', '用户管理']] : []),
  ] },
])

const current = computed(() => {
  const p = pages[store.page] || pages.dashboard
  // 运营者即使手改 hash 也进不了 super 专属页
  if (p.superOnly && !isSuper.value) return pages.dashboard
  return p
})
const currentComp = computed(() => current.value.comp)

function go(page) {
  const p = pages[page]
  if (p && p.superOnly && !isSuper.value) { showToast('仅超级管理员可访问', 'err'); return }
  navigate(page)
}

function onLogin() {
  // Login 组件已写入 session，这里同步状态并落地默认页
  syncFromStorage()
  const hash = (window.location.hash || '').replace('#', '')
  store.page = pages[hash] ? hash : 'dashboard'
}

async function logout() {
  clearSession()
  syncFromStorage()
  store.page = 'dashboard'
  window.location.hash = ''
}

async function changePwd() {
  go('settings')
}

onMounted(async () => {
  const hash = (window.location.hash || '').replace('#', '')
  const target = pages[hash]
  if (target && !(target.superOnly && !isSuper.value)) store.page = hash
  // 有 token 时校验一次，失效则清掉
  if (isLogin()) {
    try {
      const r = await authApi.whoami()
      if (r && r.admin) store.admin = r.admin
    } catch (e) {
      if (e && e.code === 401) {
        clearSession(); syncFromStorage()
      }
    }
  }
})
</script>

<template>
  <!-- 未登录：登录页 -->
  <LoginView v-if="!isLogin()" @login="onLogin" />

  <!-- 已登录：主布局 -->
  <div v-else class="layout">
    <aside class="sidebar">
      <div class="brand">
        <div class="mark">耕</div>
        <div>
          <b>运营管理后台</b>
          <small>共港食安耕读园</small>
        </div>
      </div>
      <nav class="nav">
        <template v-for="g in navGroups" :key="g.key">
          <div class="nav-section">{{ g.label }}</div>
          <div
            v-for="item in g.items" :key="item[0]"
            class="nav-item" :class="{ active: store.page === item[0] }"
            @click="go(item[0])"
          >
            <span class="ico">{{ item[1] }}</span>
            <span>{{ item[2] }}</span>
          </div>
        </template>
      </nav>
      <div class="foot">v1.0 · 一期运营版</div>
    </aside>

    <div class="main">
      <header class="topbar">
        <h2>{{ current.title }}</h2>
        <div class="user">
          <span>{{ store.admin && (store.admin.displayName || store.admin.username) }}</span>
          <span class="avatar">{{ ((store.admin && store.admin.username) || 'A').slice(0, 1).toUpperCase() }}</span>
          <button class="btn btn-ghost btn-sm" @click="changePwd">设置</button>
          <button class="btn btn-ghost btn-sm" @click="logout">退出</button>
        </div>
      </header>
      <main class="content">
        <component :is="currentComp" />
      </main>
    </div>
  </div>

  <!-- 全局提示 -->
  <div v-if="store.toast" class="toast" :class="store.toast.type">{{ store.toast.text }}</div>
</template>
