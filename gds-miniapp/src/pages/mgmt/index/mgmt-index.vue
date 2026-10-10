<template>
  <view class="gds-page mgmt-index">
    <view class="hero">
      <text class="h-title">管理后台</text>
      <text class="h-role">当前角色：{{ roleLabel }}</text>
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
    <view class="tip">不同角色看到的模块不同；在「我的」页演示面板可一键切换角色，核对各角色权限视图。</view>
  </view>
</template>

<script setup>
import { computed } from 'vue'
import { useUserStore } from '@/store/user'
import { MGMT_MODULES } from '@/constants'

const userStore = useUserStore()
const roleLabel = computed(() => userStore.roleLabel)
const modules = computed(() => MGMT_MODULES.filter((m) => m.roles.includes(userStore.role)))

function enter(m) {
  if (!m.page) {
    uni.showToast({ title: '开发中', icon: 'none' })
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

  .h-title {
    display: block;
    font-size: 40rpx;
    font-weight: 700;
  }

  .h-role {
    display: block;
    font-size: 24rpx;
    opacity: 0.9;
    margin-top: 10rpx;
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
