<template>
  <view class="gds-page">
    <!-- 品牌头 -->
    <view class="brand">
      <view class="logo">耕</view>
      <text class="name">{{ APP_INFO.name }}</text>
      <text class="slogan">{{ APP_INFO.slogan }}</text>
      <view class="ver-row" @tap="copyVersion">
        <text class="ver">版本 {{ APP_VERSION }}</text>
        <text class="chan">{{ BUILD_CHANNEL }}</text>
        <text class="copy">复制</text>
      </view>
    </view>

    <!-- 简介 -->
    <view class="block">
      <text class="b-title">关于我们</text>
      <text v-for="(p, i) in APP_INFO.intro" :key="i" class="para">{{ p }}</text>
    </view>

    <!-- 四大板块 -->
    <view class="block">
      <text class="b-title">我们在做什么</text>
      <view v-for="b in APP_INFO.blocks" :key="b.title" class="feat">
        <text class="f-ico">{{ b.icon }}</text>
        <view class="f-main">
          <text class="f-title">{{ b.title }}</text>
          <text class="f-desc">{{ b.desc }}</text>
        </view>
      </view>
    </view>

    <!-- 更新日志 -->
    <view class="block">
      <text class="b-title">更新日志</text>
      <view v-for="log in CHANGELOG" :key="log.version" class="log">
        <view class="log-head">
          <text class="log-ver">v{{ log.version }}</text>
          <text class="log-date">{{ log.date }}</text>
        </view>
        <text v-for="(it, i) in log.items" :key="i" class="log-item">· {{ it }}</text>
      </view>
    </view>

    <!-- 主体信息 -->
    <view class="block">
      <text class="b-title">运营主体</text>
      <text class="kv">{{ APP_INFO.contact.company }}</text>
      <text class="kv light">服务时间：{{ APP_INFO.contact.serviceHours }}</text>
    </view>

    <!-- 隐私与协议 -->
    <view class="block">
      <view class="row" @tap="openDoc('privacy')">
        <text class="r-name">隐私政策</text>
        <text class="r-arrow">›</text>
      </view>
      <view class="row" @tap="openDoc('terms')">
        <text class="r-name">用户服务协议</text>
        <text class="r-arrow">›</text>
      </view>
    </view>

    <text class="foot">本小程序正在办理备案，支付功能备案完成后开放</text>
  </view>
</template>

<script setup>
import { APP_VERSION, BUILD_CHANNEL, APP_INFO, CHANGELOG } from '@/constants/app'

function copyVersion() {
  uni.setClipboardData({
    data: `耕读社 v${APP_VERSION}（${BUILD_CHANNEL}）`,
    success: () => uni.showToast({ title: '版本号已复制', icon: 'none' }),
  })
}

function openDoc(type) {
  const map = {
    privacy: '隐私政策',
    terms: '用户服务协议',
  }
  uni.showToast({ title: `${map[type]} · 整理中`, icon: 'none' })
}
</script>

<style lang="scss" scoped>
.gds-page {
  min-height: 100vh;
  padding: 40rpx 28rpx 60rpx;
  background: $gds-bg;
}

.brand {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 40rpx 0 50rpx;

  .logo {
    width: 128rpx;
    height: 128rpx;
    border-radius: 28rpx;
    background: linear-gradient(160deg, #2e6b4f 0%, #3f7d5d 60%, #5c8f73 100%);
    color: #fff;
    font-size: 56rpx;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 20rpx;
  }
  .name {
    font-size: 40rpx;
    font-weight: 700;
    color: $gds-text;
  }
  .slogan {
    font-size: 24rpx;
    color: $gds-text-light;
    margin-top: 10rpx;
  }
  .ver-row {
    margin-top: 24rpx;
    display: flex;
    align-items: center;
    gap: 14rpx;
  }
  .ver {
    font-size: 24rpx;
    color: $gds-text;
    background: #fff;
    padding: 8rpx 20rpx;
    border-radius: 999rpx;
  }
  .chan {
    font-size: 22rpx;
    color: $gds-text-light;
  }
  .copy {
    font-size: 22rpx;
    color: #2e6b4f;
  }
}

.block {
  background: #fff;
  border-radius: 20rpx;
  padding: 28rpx 26rpx;
  margin-bottom: 24rpx;
}
.b-title {
  font-size: 30rpx;
  font-weight: 600;
  color: $gds-text;
  display: block;
  margin-bottom: 18rpx;
}
.para {
  display: block;
  font-size: 26rpx;
  line-height: 1.75;
  color: $gds-text;
  margin-bottom: 14rpx;
}

.feat {
  display: flex;
  align-items: flex-start;
  padding: 16rpx 0;
  border-bottom: 1rpx solid #f2f2f2;
  &:last-child {
    border-bottom: none;
  }
  .f-ico {
    font-size: 40rpx;
    margin-right: 20rpx;
    line-height: 1.2;
  }
  .f-main {
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  .f-title {
    font-size: 27rpx;
    font-weight: 600;
    color: $gds-text;
  }
  .f-desc {
    font-size: 23rpx;
    color: $gds-text-light;
    margin-top: 6rpx;
    line-height: 1.6;
  }
}

.log {
  padding: 16rpx 0;
  border-bottom: 1rpx solid #f2f2f2;
  &:last-child {
    border-bottom: none;
  }
  .log-head {
    display: flex;
    align-items: center;
    gap: 16rpx;
    margin-bottom: 10rpx;
  }
  .log-ver {
    font-size: 26rpx;
    font-weight: 600;
    color: #2e6b4f;
  }
  .log-date {
    font-size: 22rpx;
    color: $gds-text-light;
  }
  .log-item {
    display: block;
    font-size: 24rpx;
    color: $gds-text;
    line-height: 1.7;
  }
}

.kv {
  display: block;
  font-size: 25rpx;
  color: $gds-text;
  line-height: 1.7;
  &.light {
    color: $gds-text-light;
    margin-top: 6rpx;
  }
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20rpx 0;
  border-bottom: 1rpx solid #f2f2f2;
  &:last-child {
    border-bottom: none;
  }
  .r-name {
    font-size: 27rpx;
    color: $gds-text;
  }
  .r-arrow {
    font-size: 34rpx;
    color: $gds-text-light;
  }
}

.foot {
  display: block;
  text-align: center;
  font-size: 22rpx;
  color: $gds-text-light;
  margin-top: 40rpx;
}
</style>
