<template>
  <view class="gds-page mine">
    <!-- 顶部资料卡 -->
    <view class="top">
      <view class="top-bg" />
      <view class="card">
        <image class="avatar" :src="user.avatar" mode="aspectFill" />
        <view class="info">
          <view class="name-row">
            <text class="name">{{ user.nickname }}</text>
            <gds-tag :text="user.levelName || '普通用户'" color="#c8a15a" size="sm" />
            <text class="role-badge" :style="{ color: roleBadge.text, backgroundColor: roleBadge.bg }">{{ roleLabel }}</text>
          </view>
          <text class="sub">{{ user.city || '未设置地区' }} · 加入于 {{ $fmt.formatDate(user.createdAt) }}</text>
        </view>
      </view>
    </view>

    <view class="content">
      <!-- 我的钱包（分享奖励） -->
      <view class="card wallet">
        <view class="card-head">
          <text class="card-title">我的钱包</text>
          <text class="card-more" @tap="copyInvite">邀请码 {{ inviteInfo && inviteInfo.inviteCode || '—' }} · 复制</text>
        </view>
        <view class="balance">
          <text class="bal-num">¥{{ formatYuan(wallet.pending) }}</text>
          <text class="bal-tip">可提现余额（满 50 元可提现）</text>
        </view>
        <view class="wallet-stats">
          <view class="ws">
            <text class="ws-num">¥{{ formatYuan(wallet.total) }}</text>
            <text class="ws-lab">累计收入</text>
          </view>
          <view class="ws">
            <text class="ws-num">¥{{ formatYuan(wallet.withdrawn) }}</text>
            <text class="ws-lab">累计提现</text>
          </view>
          <view class="ws">
            <text class="ws-num">{{ inviteInfo && inviteInfo.invitedCount || 0 }}</text>
            <text class="ws-lab">已邀请</text>
          </view>
        </view>
        <view class="wallet-actions">
          <view class="wa wa-primary" @tap="openWithdraw">申请提现</view>
          <view class="wa" @tap="copyInvite">邀请好友</view>
        </view>
        <text class="wallet-tip">好友通过你的分享下单消费，商家让利的 30% 自动入账</text>
      </view>

      <!-- 我的工分（只累积不兑换） -->
      <view class="card points-card" @tap="goPoints">
        <view class="pc-left">
          <text class="pc-ico">🌾</text>
          <view class="pc-info">
            <text class="pc-title">我的工分</text>
            <text class="pc-sub">成长记录 · 仅累积展示</text>
          </view>
        </view>
        <view class="pc-right">
          <text class="pc-bal">{{ pointsStore.balance }}</text>
          <text class="pc-arrow">›</text>
        </view>
      </view>

      <!-- 交易与预定 -->
      <view class="card">
        <view class="card-head">
          <text class="card-title">我的交易</text>
        </view>
        <view class="grid">
          <view v-for="it in tradeItems" :key="it.key" class="grid-item" @tap="open(it)">
            <text class="g-ico">{{ it.icon }}</text>
            <text class="g-name">{{ it.name }}</text>
          </view>
        </view>
      </view>

      <!-- 我的内容 -->
      <view class="card">
        <view class="card-head">
          <text class="card-title">我的内容</text>
        </view>
        <view class="cell" @tap="goProfile">
          <text class="c-ico">👤</text>
          <text class="c-name">个人信息编辑</text>
          <text class="c-arrow">›</text>
        </view>
        <view class="cell" @tap="goTab('/pages/space/space')">
          <text class="c-ico">🌱</text>
          <text class="c-name">我的空间</text>
          <text class="c-arrow">›</text>
        </view>
        <view class="cell" @tap="goWalletDetail">
          <text class="c-ico">📊</text>
          <text class="c-name">钱包流水</text>
          <text class="c-arrow">›</text>
        </view>
        <view class="cell" @tap="open({ name: '我的收藏' })">
          <text class="c-ico">⭐️</text>
          <text class="c-name">我的收藏</text>
          <text class="c-arrow">›</text>
        </view>
        <view class="cell" @tap="open({ name: '我的点赞' })">
          <text class="c-ico">♥</text>
          <text class="c-name">我的点赞</text>
          <text class="c-arrow">›</text>
        </view>
        <view class="cell" @tap="goMessage">
          <text class="c-ico">🔔</text>
          <text class="c-name">消息中心</text>
          <text v-if="msgUnread" class="c-badge">{{ msgUnread > 99 ? '99+' : msgUnread }}</text>
          <text class="c-arrow">›</text>
        </view>
        <view class="cell" @tap="goTab('/pages/ai/chat/ai-chat')">
          <text class="c-ico">🤖</text>
          <text class="c-name">AI 助手 · 耕读小知</text>
          <text class="c-arrow">›</text>
        </view>
      </view>

      <!-- 设置 -->
      <view class="card">
        <view class="card-head">
          <text class="card-title">设置与帮助</text>
        </view>
        <view class="cell" @tap="open({ name: '收货地址' })">
          <text class="c-ico">📍</text>
          <text class="c-name">收货地址</text>
          <text class="c-arrow">›</text>
        </view>
        <view class="cell" @tap="open({ name: '隐私与协议' })">
          <text class="c-ico">🔒</text>
          <text class="c-name">隐私政策与用户协议</text>
          <text class="c-arrow">›</text>
        </view>
        <view class="cell" @tap="open({ name: 'AI 客服', url: '/pages/cs/chat/cs-chat' })">
          <text class="c-ico">💬</text>
          <text class="c-name">AI 客服 · 在线咨询</text>
          <text class="c-arrow">›</text>
        </view>
        <view class="cell" @tap="open({ name: '关于耕读社', url: '/pages/about/about' })">
          <text class="c-ico">ℹ️</text>
          <text class="c-name">关于耕读社</text>
          <text class="c-arrow">›</text>
        </view>
      </view>

      <!-- 管理后台：真实环境仅登录用户可见；mock 演示允许先进入，再切换角色测试权限 -->
      <view v-if="USE_MOCK || userStore.role !== 'guest'" class="card">
        <view class="card-head">
          <text class="card-title">管理后台</text>
          <text class="card-more">{{ userStore.role === 'guest' ? '演示入口' : roleLabel }}</text>
        </view>
        <view class="mgmt-enter" @tap="goMgmt">
          <text>{{ userStore.role === 'guest' ? '进入演示管理后台（先切换角色）' : '进入分角色管理后台' }}</text>
          <text class="arr">›</text>
        </view>
      </view>

      <!-- 演示 · 身份切换（仅骨架/mock 阶段可见） -->
      <view v-if="USE_MOCK" class="card demo">
        <view class="card-head">
          <text class="card-title">演示 · 身份切换</text>
        </view>
        <text class="demo-tip">一键切换角色，检查各角色视图与权限门禁</text>
        <view class="demo-btns">
          <view
            v-for="r in demoRoles"
            :key="r.key"
            class="demo-btn"
            :class="{ on: r.key === userStore.role }"
            @tap="switchRole(r.key)"
          >{{ r.label }}</view>
        </view>
        <view class="demo-logout" @tap="logoutDemo">退出登录（演示）</view>
      </view>

      <!-- 视角预览提示：当前正以非真实身份查看后台 -->
      <view v-if="userStore.isViewAs" class="viewas-tip" @tap="restoreView">
        <text class="vt-txt">
          ⚠️ 正以「{{ roleLabel }}」视角查看，账号身份仍为「{{ realRoleLabel }}」
        </text>
        <text class="vt-btn">恢复</text>
      </view>

      <view class="version">耕读社 v{{ APP_VERSION }}({{ BUILD_CHANNEL }})</view>
    </view>

    <!-- 提现弹层 -->
    <view v-if="showWithdraw" class="modal-mask" @tap="showWithdraw = false">
      <view class="modal-card" @tap.stop>
        <view class="modal-head">
          <text class="modal-title">申请提现</text>
          <text class="modal-close" @tap="showWithdraw = false">✕</text>
        </view>
        <view class="modal-body">
          <view class="wd-row">
            <text class="wd-k">可提现余额</text>
            <text class="wd-v">¥{{ formatYuan(wallet.pending) }}</text>
          </view>
          <view class="wd-row">
            <text class="wd-k">提现金额（元）</text>
            <input v-model.number="withdrawAmount" type="digit" class="wd-input" placeholder="输入提现金额" />
          </view>
          <view class="wd-tip">满 50 元可提现，提现申请预计 1-3 个工作日到账</view>
          <view
            class="wd-submit"
            :class="{ disabled: wallet.pending < 50 || withdrawAmount < 50 }"
            @tap="submitWithdraw"
          >确认提现</view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/user'
import { useMessageStore } from '@/store/message'
import { usePointsStore } from '@/store/points'
import { USE_MOCK } from '@/env'
import { ROLES, ROLE_LABELS } from '@/constants'
import { APP_VERSION, BUILD_CHANNEL } from '@/constants/app'
import { getInviteInfo, withdraw as apiWithdraw } from '@/api/user'
import { openTab } from '@/utils/tab'
import { copyText } from '@/utils/clipboard'

const userStore = useUserStore()
const user = computed(() => userStore.userInfo || {})
const messageStore = useMessageStore()
const pointsStore = usePointsStore()
const msgUnread = computed(() => messageStore.unread)
const roleLabel = computed(() => userStore.roleLabel)
const roleBadge = computed(() => userStore.roleBadge)
const realRoleLabel = computed(() => userStore.realRoleLabel)
const demoRoles = ROLES.map((r) => ({ key: r, label: ROLE_LABELS[r] }))

/** 恢复真实身份视角 */
function restoreView() {
  userStore.setViewAsRole(null)
  uni.showToast({ title: '已恢复「' + userStore.realRoleLabel + '」', icon: 'none' })
}

/* 钱包 + 邀请信息 */
const wallet = ref({ pending: 0, total: 0, withdrawn: 0 })
const inviteInfo = ref(null)
const showWithdraw = ref(false)
const withdrawAmount = ref(50)

/** 分 → 元 格式化（保留 2 位小数） */
const formatYuan = (fen) => {
  const n = (Number(fen) || 0) / 100
  return n.toFixed(2)
}

async function loadWallet() {
  try {
    const info = await getInviteInfo()
    inviteInfo.value = info
    if (info && info.wallet) wallet.value = info.wallet
  } catch (e) {
    /* ignore */
  }
}

const tradeItems = [
  { key: 'orders', name: '我的订单', icon: '📦', url: '/pages/order/list/order-list' },
  { key: 'bookings', name: '小院预定', icon: '🏡', url: '/pages/yard/book-list/yard-book-list' },
  { key: 'favorites', name: '我的收藏', icon: '⭐', url: '/pages/favorite/favorite' },
  { key: 'drafts', name: '草稿箱', icon: '📝', url: '/pages/draft/draft' },
  { key: 'groupon', name: '我的团购', icon: '👥', url: '/pages/group/group-mine' },
  { key: 'reports', name: '检测报告', icon: '🧪', url: '/pages/report/report-list' },
  { key: 'history', name: '浏览记录', icon: '🕘', url: '/pages/history/history' },
  { key: 'service', name: '联系客服', icon: '💬', url: '/pages/cs/chat/cs-chat' },
]

onShow(() => {
  if (!userStore.userInfo) userStore.silentLogin()
  loadWallet()
  messageStore.load()
  pointsStore.refresh(5).catch(() => {}) // 工分余额轻量刷新（失败不影响「我的」页）
})

function goPoints() {
  uni.navigateTo({ url: '/pages/points/points' })
}

async function copyInvite() {
  const code = (inviteInfo.value && inviteInfo.value.inviteCode) || (user.value && user.value.inviteCode)
  if (!code) {
    uni.showToast({ title: '邀请码加载中', icon: 'none' })
    return
  }
  await copyText(code, '邀请码已复制', 'success')
}

function openWithdraw() {
  if (wallet.value.pending < 50) {
    uni.showToast({ title: '可提现余额不足 50 元', icon: 'none' })
    return
  }
  withdrawAmount.value = Math.max(50, Math.floor(wallet.value.pending / 100))
  showWithdraw.value = true
}

async function submitWithdraw() {
  const amount = Math.floor(Number(withdrawAmount.value) * 100) // 元 → 分
  if (amount < 5000) {
    uni.showToast({ title: '提现金额需满 50 元', icon: 'none' })
    return
  }
  if (amount > wallet.value.pending) {
    uni.showToast({ title: '可提现余额不足', icon: 'none' })
    return
  }
  try {
    const res = await apiWithdraw(amount)
    uni.showToast({ title: res.message || '已提交提现', icon: 'success' })
    showWithdraw.value = false
    loadWallet()
  } catch (e) {
    uni.showToast({ title: e.message || '提现失败', icon: 'none' })
  }
}

function open(it) {
  if (it.url) {
    uni.navigateTo({ url: it.url })
    return
  }
  // MGMT 清单里若出现没配 url 的项，说明漏了路由 —— 带上 key 便于一眼定位，别只说「开发中」
  console.warn('[gds] 入口未配置跳转地址', it.key)
  uni.showToast({ title: `${it.name} · 入口未配置`, icon: 'none' })
}

function goMgmt() {
  uni.navigateTo({ url: '/pages/mgmt/index/mgmt-index' })
}

function goProfile() {
  uni.navigateTo({ url: '/pages/mgmt/profile/mgmt-profile' })
}

function goWalletDetail() {
  uni.navigateTo({ url: '/pages/mgmt/wallet-detail/mgmt-wallet-detail' })
}

function goMessage() {
  uni.navigateTo({ url: '/pages/message/message' })
}

/** 演示：切换当前角色（仅改本地态，后端就绪后由 GET /users/me 下发） */
function switchRole(role) {
  // 换真实身份时清掉视角，避免两者叠加造成权限视图错乱
  userStore.setViewAsRole(null)
  userStore.patchUser({ role })
  uni.showToast({ title: '已切换为「' + ROLE_LABELS[role] + '」', icon: 'none' })
}

function logoutDemo() {
  switchRole('guest')
}

const goTab = (url) => openTab(url)
</script>

<style lang="scss" scoped>
.mine {
  padding-bottom: 60rpx;
}

.top {
  position: relative;
  padding: 0 28rpx;

  .top-bg {
    position: absolute;
    left: 0;
    top: 0;
    right: 0;
    height: 240rpx;
    background: linear-gradient(160deg, #2e6b4f, #3f7d5d);
  }

  .card {
    position: relative;
    z-index: 2;
    margin-top: 40rpx;
    display: flex;
    align-items: center;
    background-color: $gds-card;
    border-radius: $gds-radius;
    padding: 32rpx 28rpx;
    box-shadow: 0 8rpx 30rpx rgba(0, 0, 0, 0.08);

    .avatar {
      width: 120rpx;
      height: 120rpx;
      border-radius: 50%;
      flex-shrink: 0;
    }

    .info {
      flex: 1;
      margin-left: 24rpx;
      overflow: hidden;

      .name-row {
        display: flex;
        align-items: center;
        gap: 14rpx;
      }

      .name {
        font-size: 36rpx;
        font-weight: 700;
        color: $gds-text;
      }

      .sub {
        display: block;
        font-size: 22rpx;
        color: $gds-text-light;
        margin-top: 8rpx;
      }
    }
  }
}

.content {
  padding: 28rpx;
}

.card {
  background-color: $gds-card;
  border-radius: $gds-radius;
  padding: 28rpx;
  margin-bottom: 24rpx;
  box-shadow: $gds-shadow;

  .card-head {
    margin-bottom: 20rpx;

    .card-title {
      font-size: 30rpx;
      font-weight: 600;
      color: $gds-text;
    }
  }
}

.grid {
  display: flex;

  .grid-item {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;

    .g-ico {
      font-size: 44rpx;
      margin-bottom: 12rpx;
    }

    .g-name {
      font-size: 22rpx;
      color: $gds-text-light;
    }
  }
}

.cell {
  display: flex;
  align-items: center;
  padding: 24rpx 0;
  border-bottom: 1rpx solid $gds-border;

  &:last-child {
    border-bottom: none;
    padding-bottom: 0;
  }

  .c-ico {
    font-size: 32rpx;
    margin-right: 20rpx;
  }

  .c-name {
    flex: 1;
    font-size: 28rpx;
    color: $gds-text;
  }

  .c-arrow {
    font-size: 34rpx;
    color: $gds-text-light;
  }

  .c-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 30rpx;
    height: 30rpx;
    padding: 0 8rpx;
    border-radius: 15rpx;
    background-color: $gds-danger;
    color: #fff;
    font-size: 18rpx;
    font-weight: 700;
    margin-left: 4rpx;
  }
}

.role-badge {
  font-size: 20rpx;
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  font-weight: 600;
  line-height: 1.4;
}

.mgmt-enter {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 24rpx 28rpx;
  background: linear-gradient(90deg, $gds-primary-light, #eef4ee);
  border-radius: 16rpx;
  font-size: 28rpx;
  color: $gds-primary;
  font-weight: 600;

  .arr {
    font-size: 34rpx;
  }

  &:active {
    opacity: 0.85;
  }
}

.demo {
  .card-more {
    font-size: 22rpx;
    color: $gds-text-light;
  }

  .demo-tip {
    display: block;
    font-size: 22rpx;
    color: $gds-text-light;
    margin-bottom: 18rpx;
  }

  .demo-btns {
    display: flex;
    flex-wrap: wrap;
    gap: 14rpx;
  }

  .demo-btn {
    padding: 12rpx 26rpx;
    border-radius: 999rpx;
    background-color: #f4f2ed;
    color: $gds-text-light;
    font-size: 24rpx;
    border: 2rpx solid transparent;

    &.on {
      background-color: $gds-primary-light;
      color: $gds-primary;
      border-color: $gds-primary;
      font-weight: 600;
    }
  }

  .demo-logout {
    margin-top: 22rpx;
    text-align: center;
    font-size: 24rpx;
    color: $gds-danger;
    padding: 14rpx 0;
  }
}

.viewas-tip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  margin: 0 0 20rpx;
  padding: 20rpx 24rpx;
  border-radius: $gds-radius;
  background: rgba(200, 161, 90, 0.12);

  .vt-txt {
    flex: 1;
    font-size: 22rpx;
    color: #8a6d3b;
    line-height: 1.5;
  }

  .vt-btn {
    flex-shrink: 0;
    padding: 10rpx 26rpx;
    border-radius: 999rpx;
    background: #c8a15a;
    color: #fff;
    font-size: 22rpx;
  }
}

.version {
  text-align: center;
  font-size: 22rpx;
  color: $gds-text-light;
  padding: 20rpx 0 40rpx;
}

/* ---- 我的工分（只累积不兑换） ---- */
.points-card {
  display: flex;
  align-items: center;
  justify-content: space-between;

  .pc-left { display: flex; align-items: center; }
  .pc-ico { font-size: 48rpx; margin-right: 20rpx; }
  .pc-info { display: flex; flex-direction: column; }
  .pc-title { font-size: 29rpx; font-weight: 600; color: $gds-text; }
  .pc-sub { font-size: 22rpx; color: $gds-text-light; margin-top: 6rpx; }
  .pc-right { display: flex; align-items: center; }
  .pc-bal { font-size: 40rpx; font-weight: 700; color: $gds-primary; }
  .pc-arrow { font-size: 40rpx; color: $gds-text-light; margin-left: 12rpx; }
}

/* ---- 我的钱包 ---- */
.wallet {
  background: linear-gradient(160deg, #2e6b4f 0%, #3f7d5d 100%);
  color: #fff;
  box-shadow: 0 6rpx 20rpx rgba(46, 107, 79, 0.18);

  .card-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 20rpx;

    .card-title {
      font-size: 30rpx;
      font-weight: 700;
      color: #fff;
    }

    .card-more {
      font-size: 22rpx;
      color: rgba(255, 255, 255, 0.85);
    }
  }

  .balance {
    padding: 6rpx 0 18rpx;

    .bal-num {
      display: block;
      font-size: 56rpx;
      font-weight: 800;
      color: #fff;
      line-height: 1.1;
    }

    .bal-tip {
      display: block;
      font-size: 22rpx;
      color: rgba(255, 255, 255, 0.78);
      margin-top: 6rpx;
    }
  }

  .wallet-stats {
    display: flex;
    padding: 18rpx 0;
    border-top: 1rpx solid rgba(255, 255, 255, 0.18);
    border-bottom: 1rpx solid rgba(255, 255, 255, 0.18);

    .ws {
      flex: 1;
      text-align: center;

      .ws-num {
        display: block;
        font-size: 28rpx;
        font-weight: 700;
        color: #fff;
      }

      .ws-lab {
        display: block;
        font-size: 20rpx;
        color: rgba(255, 255, 255, 0.78);
        margin-top: 4rpx;
      }
    }
  }

  .wallet-actions {
    display: flex;
    gap: 16rpx;
    margin-top: 22rpx;

    .wa {
      flex: 1;
      height: 80rpx;
      line-height: 80rpx;
      text-align: center;
      border-radius: 999rpx;
      font-size: 28rpx;
      font-weight: 600;
      background: rgba(255, 255, 255, 0.18);
      color: #fff;
      border: 2rpx solid rgba(255, 255, 255, 0.3);

      &.wa-primary {
        background: #fff;
        color: $gds-primary;
        border-color: #fff;
      }

      &:active {
        opacity: 0.85;
      }
    }
  }

  .wallet-tip {
    display: block;
    margin-top: 16rpx;
    font-size: 20rpx;
    color: rgba(255, 255, 255, 0.7);
    line-height: 1.5;
  }
}

/* ---- 提现弹层 ---- */
.modal-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40rpx;
}

.modal-card {
  width: 100%;
  max-width: 600rpx;
  background: #fff;
  border-radius: 20rpx;
  overflow: hidden;

  .modal-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 24rpx 28rpx;
    border-bottom: 1rpx solid $gds-border;

    .modal-title {
      font-size: 30rpx;
      font-weight: 700;
      color: $gds-text;
    }

    .modal-close {
      font-size: 32rpx;
      color: $gds-text-light;
      padding: 4rpx 10rpx;
    }
  }

  .modal-body {
    padding: 24rpx 28rpx 28rpx;
  }
}

.wd-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 22rpx 0;
  border-bottom: 1rpx solid $gds-border;

  .wd-k {
    font-size: 26rpx;
    color: $gds-text-light;
  }

  .wd-v {
    font-size: 30rpx;
    font-weight: 700;
    color: $gds-primary;
  }

  .wd-input {
    flex: 1;
    text-align: right;
    font-size: 28rpx;
    color: $gds-text;
    padding: 6rpx 0;
  }
}

.wd-tip {
  font-size: 22rpx;
  color: $gds-text-light;
  line-height: 1.6;
  padding: 16rpx 0 24rpx;
}

.wd-submit {
  height: 88rpx;
  line-height: 88rpx;
  text-align: center;
  border-radius: 999rpx;
  background: $gds-primary;
  color: #fff;
  font-size: 30rpx;
  font-weight: 600;

  &.disabled {
    background: #cfcfcf;
  }

  &:not(.disabled):active {
    opacity: 0.85;
  }
}
</style>
