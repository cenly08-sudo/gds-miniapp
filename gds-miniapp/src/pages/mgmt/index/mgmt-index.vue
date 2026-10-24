<template>
  <view class="gds-page mgmt-index">
    <view class="hero">
      <view class="h-row">
        <text class="h-title">管理后台</text>
        <text class="h-real">账号身份：{{ realRoleLabel }}</text>
      </view>
      <text class="h-role">当前视角：{{ roleLabel }}</text>

      <!-- 身份视角切换：社长可看社员/社长，管理员可看全局与社员 -->
      <view v-if="viewAsOptions.length > 1" class="switcher">
        <view
          v-for="r in viewAsOptions"
          :key="r"
          class="sw-item"
          :class="{ on: r === userStore.role }"
          @tap="pickView(r)"
        >{{ ROLE_LABELS[r] }}视角</view>
      </view>
      <view v-if="userStore.isViewAs" class="restore" @tap="pickView('')">
        ⤺ 退出视角预览，恢复「{{ realRoleLabel }}」
      </view>
    </view>

    <view class="modules">
      <view v-for="m in modules" :key="m.key" class="m-card" @tap="enter(m)">
        <text class="m-ico">{{ m.icon }}</text>
        <view class="m-body">
          <text class="m-name">{{ m.name }}</text>
          <text class="m-desc">{{ m.desc }}</text>
        </view>
        <text class="m-arrow">›</text>
      </view>
    </view>
    <view class="tip">
      模块与数据范围随当前视角变化。社员视角下「内容管理」只看自己的投稿，
      院子管理显示「我的院子」；管理员视角为全平台数据。
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue'
import { useUserStore } from '@/store/user'
import { MGMT_MODULES, ROLE_LABELS } from '@/constants'

const userStore = useUserStore()
const roleLabel = computed(() => userStore.roleLabel)
const realRoleLabel = computed(() => userStore.realRoleLabel)
const viewAsOptions = computed(() => userStore.viewAsOptions)
const modules = computed(() => MGMT_MODULES.filter((m) => m.roles.includes(userStore.role)))

/** 切换身份视角（传空串恢复真实身份） */
function pickView(role) {
  if (!role) {
    userStore.setViewAsRole(null)
    uni.showToast({ title: '已恢复「' + userStore.realRoleLabel + '」', icon: 'none' })
    return
  }
  if (role === userStore.role) return
  userStore.setViewAsRole(role)
  uni.showToast({ title: '已切换为「' + ROLE_LABELS[role] + '」视角', icon: 'none' })
}

function enter(m) {
  if (!m.page) {
    // MGMT_MODULES 里出现没配 page 的项 = 漏挂页面。打日志比单纯提示「开发中」好定位。
    console.warn('[gds] 后台模块未配置页面', m.key)
    uni.showToast({ title: `${m.name} · 入口未配置`, icon: 'none' })
    return
  }
  // 社员进入内容管理仅看自己的（scope=self）
  const q = m.key === 'content' && userStore.role === 'member' ? '?scope=self' : ''
  uni.navigateTo({ url: m.page + q })
}
</script>

<style lang="scss" scoped>
.mgmt-index {
  padding: 28rpx;
}
.hero {
  background: linear-gradient(160deg, #2e6b4f, #3f7d5d);
  border-radius: 24rpx;
  padding: 40rpx 32rpx;
  color: #fff;
  margin-bottom: 28rpx;

  .h-row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
  }

  .h-title {
    font-size: 40rpx;
    font-weight: 700;
  }

  .h-real {
    font-size: 22rpx;
    opacity: 0.72;
  }

  .h-role {
    display: block;
    font-size: 24rpx;
    opacity: 0.9;
    margin-top: 10rpx;
  }

  .switcher {
    display: flex;
    gap: 12rpx;
    margin-top: 20rpx;
    flex-wrap: wrap;

    .sw-item {
      padding: 10rpx 22rpx;
      border-radius: 999rpx;
      font-size: 22rpx;
      border: 1rpx solid rgba(255, 255, 255, 0.45);
      color: rgba(255, 255, 255, 0.85);

      &.on {
        background: #fff;
        color: #2e6b4f;
        font-weight: 600;
        border-color: #fff;
      }
    }
  }

  .restore {
    margin-top: 16rpx;
    font-size: 22rpx;
    color: #ffe9b8;
    text-decoration: underline;
  }
}
.modules {
  display: flex;
  flex-direction: column;
  gap: 18rpx;
}
.m-card {
  display: flex;
  align-items: center;
  background: $gds-card;
  border-radius: $gds-radius;
  padding: 28rpx;
  box-shadow: $gds-shadow;

  .m-ico {
    font-size: 48rpx;
    margin-right: 24rpx;
  }

  .m-body {
    flex: 1;
    display: flex;
    flex-direction: column;
  }

  .m-name {
    font-size: 30rpx;
    font-weight: 600;
    color: $gds-text;
  }

  .m-desc {
    font-size: 22rpx;
    color: $gds-text-light;
    margin-top: 6rpx;
  }

  .m-arrow {
    font-size: 36rpx;
    color: $gds-text-light;
  }

  &:active {
    opacity: 0.9;
  }
}
.tip {
  margin-top: 30rpx;
  font-size: 22rpx;
  color: $gds-text-light;
  text-align: center;
  line-height: 1.6;
}
</style>
