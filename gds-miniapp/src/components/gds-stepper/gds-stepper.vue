<template>
  <view class="gds-stepper">
    <view
      class="btn minus"
      :class="{ disabled: modelValue <= min }"
      @tap="onMinus"
    >−</view>
    <input
      class="num"
      type="number"
      :value="modelValue"
      @input="onInput"
    />
    <view
      class="btn plus"
      :class="{ disabled: modelValue >= max }"
      @tap="onPlus"
    >+</view>
  </view>
</template>

<script setup>
const props = defineProps({
  modelValue: { type: Number, default: 1 },
  min: { type: Number, default: 1 },
  max: { type: Number, default: 99 },
  step: { type: Number, default: 1 },
})

const emit = defineEmits(['update:modelValue', 'change'])

function clamp(v) {
  return Math.max(props.min, Math.min(v, props.max))
}

function emitVal(v) {
  const n = clamp(v)
  emit('update:modelValue', n)
  emit('change', n)
}

function onMinus() {
  if (props.modelValue <= props.min) return
  emitVal(props.modelValue - props.step)
}

function onPlus() {
  if (props.modelValue >= props.max) return
  emitVal(props.modelValue + props.step)
}

function onInput(e) {
  const raw = parseInt(e.detail.value, 10)
  if (isNaN(raw)) return
  // 输入时先 clamp 再回传（受控）
  emitVal(raw)
}
</script>

<style lang="scss" scoped>
.gds-stepper {
  display: inline-flex;
  align-items: center;

  .btn {
    width: 56rpx;
    height: 56rpx;
    border-radius: 12rpx;
    background-color: #f3f1ea;
    color: $gds-text;
    font-size: 36rpx;
    line-height: 56rpx;
    text-align: center;

    &.disabled {
      color: #c8c8c8;
    }
  }

  .num {
    width: 80rpx;
    height: 56rpx;
    text-align: center;
    font-size: 28rpx;
    color: $gds-text;
    background-color: #faf8f3;
  }
}
</style>
