<template>
  <view class="gds-page">
    <view v-if="loading" class="loading">加载中…</view>
    <view v-for="m in list" :key="m.id" class="row">
      <view class="avatar">{{ (m.name || '?').slice(0, 1) }}</view>
      <view class="info">
        <text class="title">
          {{ m.name }}
          <text class="role" :class="m.role">{{ roleName(m.role) }}</text>
        </text>
        <text class="meta">{{ m.community }} · 帖子 {{ m.posts }} · {{ m.status }}</text>
        <text class="meta">加入 {{ $fmt.formatDate(m.joinedAt) }}</text>
      </view>
      <view class="ops">
        <text v-if="m.status === '待审核'" class="op" @tap="approve(m)">通过</text>
        <text class="op" @tap="changeRole(m)">改角色</text>
      </view>
    </view>
    <gds-empty v-if="!loading && !list.length" icon="👥" text="暂无成员" />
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
    list.value = await request({ url: '/mgmt/members' })
  } catch (e) {
    uni.showToast({ title: '加载失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

function approve(m) {
  m.status = '正常'
  uni.showToast({ title: '已通过', icon: 'none' })
}

function changeRole(m) {
  uni.showActionSheet({
    itemList: ['设为社长', '设为社员'],
    success: async (r) => {
      const role = r.tapIndex === 0 ? 'owner' : 'member'
      await request({ url: `/mgmt/members/${m.id}/role`, method: 'POST', data: { role } })
      uni.showToast({ title: '已设为' + ROLE_LABELS[role], icon: 'none' })
      load()
    },
  })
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

    &.owner {
      color: #2e6b4f;
      background: rgba(46, 107, 79, 0.12);
    }
    &.member {
      color: #c8a15a;
      background: rgba(200, 161, 90, 0.12);
    }
  }

  .meta {
    display: block;
    font-size: 22rpx;
    color: $gds-text-light;
    margin-top: 8rpx;
  }

  .ops {
    display: flex;
    flex-direction: column;
    gap: 10rpx;
    flex-shrink: 0;
  }

  .op {
    font-size: 22rpx;
    padding: 8rpx 18rpx;
    border-radius: 999rpx;
    background: $gds-primary-light;
    color: $gds-primary;
  }
}
</style>
