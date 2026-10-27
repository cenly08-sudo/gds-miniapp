<template>
  <view v-if="modelValue" class="report-mask" @tap="close">
    <view class="report-sheet gds-safe-bottom" @tap.stop>
      <view class="rs-head">
        <text class="rs-title">举报{{ typeLabel }}</text>
        <text class="rs-close" @tap="close">✕</text>
      </view>
      <text class="rs-tip">请选择举报原因，平台将严格保密并及时核实</text>

      <view class="rs-reasons">
        <view
          v-for="r in reasons"
          :key="r"
          class="rs-reason"
          :class="{ on: reason === r }"
          @tap="reason = r"
        >
          <text>{{ r }}</text>
          <text class="rs-radio">{{ reason === r ? '●' : '○' }}</text>
        </view>
      </view>

      <textarea
        v-model="detail"
        class="rs-detail"
        maxlength="200"
        placeholder="补充说明（选填，最多 200 字）"
      />

      <view class="rs-actions">
        <view class="rs-btn cancel" @tap="close">取消</view>
        <view class="rs-btn submit" :class="{ disabled: !reason }" @tap="onSubmit">
          提交举报
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { REPORT_REASONS, REPORT_TARGET_TYPES } from '@/constants'
import { checkText } from '@/utils/security'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  targetType: { type: String, default: REPORT_TARGET_TYPES.POST },
  targetId: { type: String, default: '' },
  targetUserId: { type: String, default: '' },
})

const emit = defineEmits(['update:modelValue', 'submit', 'cancel'])

const reasons = REPORT_REASONS
const reason = ref('')
const detail = ref('')
const submitting = ref(false)

const typeLabel = computed(() => {
  if (props.targetType === REPORT_TARGET_TYPES.POST) return '帖子'
  if (props.targetType === REPORT_TARGET_TYPES.COMMENT) return '评论'
  if (props.targetType === REPORT_TARGET_TYPES.USER) return '用户'
  return ''
})

// 每次打开重置选择
watch(
  () => props.modelValue,
  (v) => {
    if (v) {
      reason.value = ''
      detail.value = ''
    }
  }
)

function close() {
  emit('update:modelValue', false)
  emit('cancel')
}

async function onSubmit() {
  if (!reason.value || submitting.value) return
  submitting.value = true
  try {
    // 举报补充说明同样过一道文本审核（防滥用刷接口）
    if (detail.value.trim()) {
      const sec = await checkText(detail.value)
      if (!sec.pass) {
        uni.showToast({ title: sec.reason || '内容不合规', icon: 'none' })
        return
      }
    }
  } finally {
    submitting.value = false
  }
  emit('submit', {
    targetType: props.targetType,
    targetId: props.targetId,
    targetUserId: props.targetUserId,
    reason: reason.value,
    detail: detail.value,
  })
  emit('update:modelValue', false)
}
</script>

<style lang="scss" scoped>
.report-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 999;
  display: flex;
  align-items: flex-end;
}

.report-sheet {
  width: 100%;
  background: #fff;
  border-radius: 28rpx 28rpx 0 0;
  padding: 30rpx 32rpx calc(30rpx + env(safe-area-inset-bottom));
  animation: rise 0.22s ease;
}

@keyframes rise {
  from { transform: translateY(100%); }
  to { transform: translateY(0); }
}

.rs-head {
  display: flex;
  align-items: center;
  justify-content: space-between;

  .rs-title {
    font-size: 32rpx;
    font-weight: 700;
    color: $gds-text;
  }

  .rs-close {
    font-size: 30rpx;
    color: $gds-text-light;
    padding: 6rpx 12rpx;
  }
}

.rs-tip {
  display: block;
  font-size: 23rpx;
  color: $gds-text-light;
  margin: 14rpx 0 22rpx;
  line-height: 1.5;
}

.rs-reasons {
  display: flex;
  flex-wrap: wrap;
  gap: 18rpx;
}

.rs-reason {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-width: 200rpx;
  padding: 18rpx 22rpx;
  border-radius: 16rpx;
  background: #f6f4ee;
  font-size: 26rpx;
  color: $gds-text;

  &.on {
    background: rgba(46, 107, 79, 0.12);
    color: $gds-primary;
    font-weight: 600;
  }

  .rs-radio {
    margin-left: 14rpx;
    font-size: 24rpx;
    color: $gds-primary;
  }
}

.rs-detail {
  width: 100%;
  box-sizing: border-box;
  margin-top: 22rpx;
  padding: 18rpx 20rpx;
  min-height: 140rpx;
  background: #f6f4ee;
  border-radius: 16rpx;
  font-size: 26rpx;
  color: $gds-text;
}

.rs-actions {
  display: flex;
  gap: 20rpx;
  margin-top: 28rpx;
}

.rs-btn {
  flex: 1;
  text-align: center;
  padding: 24rpx 0;
  border-radius: 999rpx;
  font-size: 29rpx;
  font-weight: 600;

  &.cancel {
    background: #f0eee8;
    color: $gds-text-light;
  }

  &.submit {
    background: $gds-primary;
    color: #fff;

    &.disabled {
      opacity: 0.45;
    }
  }
}
</style>
