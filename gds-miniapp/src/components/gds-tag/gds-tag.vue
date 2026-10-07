<template>
  <text class="gds-tag" :class="[`is-${size}`, { 'is-plain': plain }]" :style="styleObj">{{ text }}</text>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  text: { type: String, default: '' },
  color: { type: String, default: '#2e6b4f' },
  bg: { type: String, default: '' },
  size: { type: String, default: 'md' }, // sm | md
  plain: { type: Boolean, default: false },
})

const styleObj = computed(() => {
  const c = props.color
  return props.plain
    ? { color: c, borderColor: c, backgroundColor: props.bg || 'transparent' }
    : { color: '#fff', backgroundColor: props.bg || c, borderColor: props.bg || c }
})
</script>

<style lang="scss" scoped>
.gds-tag {
  display: inline-block;
  padding: 4rpx 16rpx;
  border-radius: 999rpx;
  font-size: 22rpx;
  line-height: 1.5;
  border: 1rpx solid transparent;
  white-space: nowrap;

  &.is-sm {
    padding: 2rpx 12rpx;
    font-size: 20rpx;
  }
}
</style>
