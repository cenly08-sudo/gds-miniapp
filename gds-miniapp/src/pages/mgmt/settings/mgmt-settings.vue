<template>
  <view class="gds-page">
    <view class="card">
      <text class="ct">角色权限矩阵</text>
      <view class="matrix">
        <view class="mh">
          <text class="mc name">权限 \ 角色</text>
          <text class="mc" v-for="r in ROLES" :key="r">{{ ROLE_LABELS[r] }}</text>
        </view>
        <view class="mr" v-for="perm in permList" :key="perm.key">
          <text class="mc name">{{ perm.name }}</text>
          <text class="mc" v-for="r in ROLES" :key="r" :class="{ yes: hasPerm(r, perm.key) }">
            {{ hasPerm(r, perm.key) ? '✓' : '—' }}
          </text>
        </view>
      </view>
    </view>

    <view class="card note">
      <text class="ct">说明</text>
      <text class="nt">· 当前为骨架期，角色由「我的」页演示面板一键切换\n· 后端就绪后，GET /users/me 下发 role，自动移除演示面板\n· 游客无后台入口；社员仅自管理内容 / 订单\n· 内容审核、院子与商品上下架、成员角色调整均为演示操作，接后端后写入真实接口</text>
    </view>
  </view>
</template>

<script setup>
import { ROLES, ROLE_LABELS, ROLE_PERMISSIONS } from '@/constants'

const permList = [
  { key: 'post', name: '发帖' },
  { key: 'review', name: '内容审核' },
  { key: 'manageYard', name: '院子管理' },
  { key: 'manageMember', name: '成员管理' },
  { key: 'dashboard', name: '数据看板' },
  { key: 'order', name: '订单管理' },
  { key: 'book', name: '预定' },
  { key: 'interact', name: '点赞评论' },
]

const hasPerm = (role, key) => (ROLE_PERMISSIONS[role] || []).includes(key)
</script>

<style lang="scss" scoped>
.gds-page {
  padding: 28rpx;
}
.card {
  background: $gds-card;
  border-radius: $gds-radius;
  padding: 28rpx;
  margin-bottom: 24rpx;
  box-shadow: $gds-shadow;

  .ct {
    display: block;
    font-size: 28rpx;
    font-weight: 600;
    color: $gds-text;
    margin-bottom: 18rpx;
  }
}
.matrix {
  .mh,
  .mr {
    display: flex;
    align-items: center;
    padding: 14rpx 0;
    border-bottom: 1rpx solid $gds-border;
  }
  .mh {
    font-weight: 600;
  }
  .mc {
    flex: 1;
    text-align: center;
    font-size: 24rpx;
    color: $gds-text-light;

    &.name {
      flex: 1.6;
      text-align: left;
      color: $gds-text;
    }
    &.yes {
      color: $gds-primary;
      font-weight: 700;
    }
  }
}
.note {
  .nt {
    display: block;
    font-size: 22rpx;
    color: $gds-text-light;
    line-height: 1.9;
    white-space: pre-wrap;
  }
}
</style>
