<template>
  <view class="gds-page">
    <view v-if="loading" class="loading">加载中…</view>
    <view v-for="u in list" :key="u.id" class="row">
      <view class="avatar">{{ (u.name || '?').slice(0, 1) }}</view>
      <view class="info">
        <text class="title">
          {{ u.name }}
          <text class="role" :class="u.role">{{ roleName(u.role) }}</text>
          <text v-if="u.banned" class="banned">已封禁</text>
        </text>
        <text class="meta">{{ u.phone }} · 帖子 {{ u.posts }}</text>
      </view>
      <view class="ops">
        <text class="op" :class="{ danger: !u.banned }" @tap="toggleBan(u)">
          {{ u.banned ? '解封' : '禁言' }}
        </text>
      </view>
    </view>
    <gds-empty v-if="!loading && !list.length" icon="👤" text="暂无用户" />
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import request from '@/utils/request'
import { ROLE_LABELS } from '@/constants'

const list = ref([])
const loading = ref(false)
const roleName = (r) => ROLE_LABELS[r] || r

async function load() {
  loading.value = true
  try {
    list.value = await request({ url: '/mgmt/users' })
  } catch (e) {
    uni.showToast({ title: '加载失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

async function toggleBan(u) {
  await request({ url: `/mgmt/users/${u.id}/ban`, method: 'POST' })
  u.banned = !u.banned
  uni.showToast({ title: u.banned ? '已禁言' : '已解封', icon: 'none' })
}

onShow(() => load())
</script>

<style lang="scss" scoped>
.loading {
  text-align: center;
  padding: 40rpx 0;
  font-size: 24rpx;
  color: $gds-text-light;
}
.row {
  display: flex;
  align-items: center;
  padding: 24rpx 28rpx;
  background: $gds-card;
  border-bottom: 1rpx solid $gds-border;

  .avatar {
    width: 88rpx;
    height: 88rpx;
    border-radius: 50%;
    background: $gds-primary-light;
    color: $gds-primary;
    font-size: 36rpx;
    font-weight: 600;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .info {
    flex: 1;
    margin-left: 20rpx;
    overflow: hidden;
  }

  .title {
    display: block;
    font-size: 28rpx;
    color: $gds-text;
    font-weight: 600;
  }

  .role {
    font-size: 20rpx;
    padding: 2rpx 12rpx;
    border-radius: 999rpx;
    margin-left: 10rpx;

    &.admin {
      color: #c0392b;
      background: rgba(192, 57, 43, 0.12);
    }
    &.owner {
      color: #2e6b4f;
      background: rgba(46, 107, 79, 0.12);
    }
    &.member {
      color: #c8a15a;
      background: rgba(200, 161, 90, 0.12);
    }
  }

  .banned {
    font-size: 20rpx;
    padding: 2rpx 12rpx;
    border-radius: 999rpx;
    margin-left: 10rpx;
    color: #d9534f;
    background: rgba(217, 83, 79, 0.12);
  }

  .meta {
    display: block;
    font-size: 22rpx;
    color: $gds-text-light;
    margin-top: 8rpx;
  }

  .ops {
    flex-shrink: 0;
  }

  .op {
    font-size: 22rpx;
    padding: 8rpx 18rpx;
    border-radius: 999rpx;
    background: $gds-primary-light;
    color: $gds-primary;

    &.danger {
      background: rgba(217, 83, 79, 0.1);
      color: #d9534f;
    }
  }
}
</style>
