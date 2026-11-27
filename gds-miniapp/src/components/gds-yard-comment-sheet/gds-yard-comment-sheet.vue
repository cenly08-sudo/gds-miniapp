<template>
  <view v-if="show" class="cm-mask" @tap="$emit('close')">
    <view class="cm-sheet" @tap.stop>
      <view class="cm-head">
        <text class="cm-title">评论 {{ $fmt.formatCount(comments.length) }}</text>
        <view class="cm-close" @tap="$emit('close')">✕</view>
      </view>

      <scroll-view scroll-y class="cm-list" :show-scrollbar="false">
        <view v-if="comments.length" class="cm-items">
          <view v-for="it in comments" :key="it.id" class="cm-item">
            <image class="cm-avatar" :src="it.avatar || it.authorAvatar" mode="aspectFill" />
            <view class="cm-main">
              <text class="cm-name">{{ it.userName || it.authorName || '耕读者' }}</text>
              <text class="cm-content">{{ it.content }}</text>
              <text class="cm-time">{{ $fmt.fromNow(it.createdAt) }}</text>
            </view>
          </view>
        </view>
        <gds-empty v-else icon="💬" text="还没有评论，来抢沙发" />
      </scroll-view>

      <view class="cm-input">
        <input
          v-model="text"
          class="cm-field"
          type="text"
          confirm-type="send"
          placeholder="说点什么…"
          @confirm="submit"
        />
        <view class="cm-send" :class="{ active: canSend }" @tap="submit">发送</view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { checkText } from '@/utils/security'

const props = defineProps({
  show: { type: Boolean, default: false },
  comments: { type: Array, default: () => [] },
})
const emit = defineEmits(['close', 'submit'])

const text = ref('')
const submitting = ref(false)
const canSend = computed(() => text.value.trim().length > 0 && !submitting.value)

// 打开时清空输入
watch(
  () => props.show,
  (v) => {
    if (v) text.value = ''
  }
)

async function submit() {
  const content = text.value.trim()
  if (!content) return
  if (submitting.value) return
  submitting.value = true
  try {
    // 内容安全校验（提审前必接：UGC 公开文本一律先审后发）
    const sec = await checkText(content)
    if (!sec.pass) {
      uni.showToast({ title: sec.reason || '内容不合规', icon: 'none' })
      return
    }
    emit('submit', content)
    text.value = ''
  } finally {
    submitting.value = false
  }
}
</script>

<style lang="scss" scoped>
.cm-mask {
  position: fixed;
  inset: 0;
  background-color: rgba(0, 0, 0, 0.45);
  z-index: 999;
  display: flex;
  align-items: flex-end;
}

.cm-sheet {
  width: 100%;
  height: 72vh;
  background-color: #fff;
  border-radius: 28rpx 28rpx 0 0;
  display: flex;
  flex-direction: column;
  padding-bottom: calc(20rpx + env(safe-area-inset-bottom));
}

.cm-head {
  position: relative;
  height: 92rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-bottom: 1rpx solid $gds-border;

  .cm-title {
    font-size: 28rpx;
    font-weight: 600;
    color: $gds-text;
  }

  .cm-close {
    position: absolute;
    right: 24rpx;
    top: 0;
    height: 92rpx;
    line-height: 92rpx;
    color: $gds-text-light;
    font-size: 30rpx;
  }
}

.cm-list {
  flex: 1;
  padding: 12rpx 28rpx;

  .cm-items {
    padding-top: 12rpx;
  }

  .cm-item {
    display: flex;
    padding: 18rpx 0;

    .cm-avatar {
      width: 64rpx;
      height: 64rpx;
      border-radius: 50%;
      background-color: #efece5;
      flex-shrink: 0;
    }

    .cm-main {
      flex: 1;
      margin-left: 18rpx;
      display: flex;
      flex-direction: column;

      .cm-name {
        font-size: 24rpx;
        color: $gds-text-sub;
      }

      .cm-content {
        font-size: 28rpx;
        color: $gds-text;
        line-height: 1.5;
        margin: 6rpx 0;
      }

      .cm-time {
        font-size: 20rpx;
        color: $gds-text-light;
      }
    }
  }
}

.cm-input {
  display: flex;
  align-items: center;
  padding: 16rpx 24rpx 0;
  border-top: 1rpx solid $gds-border;

  .cm-field {
    flex: 1;
    height: 72rpx;
    background-color: $gds-bg;
    border-radius: 999rpx;
    padding: 0 26rpx;
    font-size: 26rpx;
    color: $gds-text;
  }

  .cm-send {
    margin-left: 18rpx;
    padding: 0 30rpx;
    height: 72rpx;
    line-height: 72rpx;
    border-radius: 999rpx;
    background-color: $gds-border;
    color: #fff;
    font-size: 26rpx;

    &.active {
      background-color: $gds-primary;
    }
  }
}
</style>
