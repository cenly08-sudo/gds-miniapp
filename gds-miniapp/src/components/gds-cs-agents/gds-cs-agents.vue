<template>
  <view v-if="showHumanAgents" class="agents-mask" @tap.self="closeHumanAgents">
    <view class="agents-card">
      <view class="agents-head">
        <text class="agents-title">转人工客服</text>
        <text class="agents-close" @tap="closeHumanAgents">✕</text>
      </view>

      <view class="agents-tip">
        真人客服按顺序为您服务，首选无回应时可联系备选。复制微信号或企微号 → 打开微信搜索添加即可咨询。
      </view>

      <scroll-view scroll-y class="agents-body">
        <view
          v-for="(a, i) in agents"
          :key="a.name + i"
          class="agent-item"
          :class="{ primary: i === 0 }"
        >
          <view class="ai-left">
            <view class="ai-name-row">
              <text class="ai-name">{{ a.name }}</text>
              <text v-if="i === 0" class="ai-tag">首选</text>
              <text v-else class="ai-tag alt">备选 {{ i }}</text>
            </view>
            <text class="ai-role">{{ a.role }}</text>
            <text class="ai-id">微信号：{{ a.weixin || '待填写' }}</text>
            <text class="ai-id">企微号：{{ a.wework || '待填写' }}</text>
          </view>
          <view class="ai-actions">
            <view
              class="ai-copy"
              :class="{ disabled: !a.weixin }"
              @tap="copyAgent(a, 'weixin')"
            >{{ a.weixin ? '复制微信' : '微信未配' }}</view>
            <view
              class="ai-copy"
              :class="{ disabled: !a.wework }"
              @tap="copyAgent(a, 'wework')"
            >{{ a.wework ? '复制企微' : '企微未配' }}</view>
          </view>
        </view>

        <view v-if="agents.length === 0" class="agents-empty">暂未配置真人客服</view>
      </scroll-view>
    </view>
  </view>
</template>

<script setup>
import { computed, onMounted, onUnmounted } from 'vue'
import { CS_CONFIG } from '@/config/customer-service'
import { showHumanAgents, closeHumanAgents, setAgentSheetMounted } from '@/store/cs'
import { copyText } from '@/utils/clipboard'

const agents = computed(() => CS_CONFIG.HUMAN_AGENTS || [])

// 告知上层弹层已挂载：transferToHuman 据此跳过原生 modal 保底，避免双弹
onMounted(() => setAgentSheetMounted(true))
onUnmounted(() => setAgentSheetMounted(false))

async function copyAgent(a, field) {
  const val = a[field]
  if (!val) {
    const label = field === 'weixin' ? '微信号' : '企微号'
    uni.showToast({ title: `${a.name} 的${label}待配置`, icon: 'none' })
    return
  }
  const label = field === 'weixin' ? '微信号' : '企微号'
  await copyText(val, `已复制 ${a.name} 的${label}`, 'success')
}
</script>

<style lang="scss" scoped>
.agents-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 160;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.agents-card {
  width: 100%;
  max-height: 76vh;
  background: #f6f4ef;
  border-radius: 28rpx 28rpx 0 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.agents-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 26rpx 30rpx;
  background: #fff;
  border-bottom: 1rpx solid #ececec;

  .agents-title {
    font-size: 32rpx;
    font-weight: 700;
    color: $gds-text;
  }
  .agents-close {
    font-size: 32rpx;
    color: #999;
    padding: 4rpx 12rpx;
  }
}

.agents-tip {
  font-size: 22rpx;
  color: #8a7a5e;
  line-height: 1.6;
  background: #fbf6ea;
  border-bottom: 1rpx solid #f0e4c8;
  padding: 18rpx 30rpx;
}

.agents-body {
  flex: 1;
  padding: 24rpx 24rpx 48rpx;
  box-sizing: border-box;
}

.agent-item {
  display: flex;
  align-items: center;
  background: #fff;
  border-radius: 18rpx;
  padding: 24rpx 26rpx;
  margin-bottom: 16rpx;
  border: 2rpx solid transparent;

  &.primary {
    border-color: $gds-primary;
    background: linear-gradient(120deg, #f2f8f4, #ffffff);
  }

  .ai-left {
    flex: 1;
    overflow: hidden;

    .ai-name-row {
      display: flex;
      align-items: center;
      gap: 12rpx;
      margin-bottom: 6rpx;

      .ai-name {
        font-size: 30rpx;
        font-weight: 700;
        color: $gds-text;
      }
      .ai-tag {
        font-size: 20rpx;
        color: #fff;
        background: $gds-primary;
        padding: 2rpx 14rpx;
        border-radius: 999rpx;

        &.alt {
          background: #b09a72;
        }
      }
    }
    .ai-role {
      display: block;
      font-size: 22rpx;
      color: $gds-text-light;
      margin-bottom: 4rpx;
    }
    .ai-id {
      display: block;
      font-size: 24rpx;
      color: #555;
    }
  }

  .ai-actions {
    flex-shrink: 0;
    margin-left: 16rpx;
    display: flex;
    flex-direction: column;
    gap: 10rpx;

    .ai-copy {
      font-size: 22rpx;
      color: #fff;
      background: $gds-primary;
      padding: 10rpx 20rpx;
      border-radius: 999rpx;
      font-weight: 600;
      text-align: center;

      &.disabled {
        background: #cfcfcf;
      }
      &:active {
        opacity: 0.85;
      }
    }
  }
}

.agents-empty {
  text-align: center;
  font-size: 24rpx;
  color: #b0a894;
  padding: 60rpx 0;
}
</style>
