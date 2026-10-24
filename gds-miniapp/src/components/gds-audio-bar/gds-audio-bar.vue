<template>
  <view class="gds-audio-bar" :class="{ 'is-compact': compact }">
    <view class="play" :class="{ playing }" @tap="toggle">
      <text>{{ preparing ? '···' : playing ? '❚❚' : '▶' }}</text>
    </view>

    <view class="meta">
      <view class="wave" :class="{ playing }">
        <view v-for="(h, i) in waves" :key="i" class="bar" :style="{ height: h + 'rpx', animationDelay: i * 0.1 + 's' }" />
      </view>
      <view class="txt">
        <text class="name gds-ellipsis">{{ audio && audio.name ? audio.name : '未选择背景音乐' }}</text>
        <text class="artist gds-ellipsis">{{ artistText }}</text>
      </view>
    </view>

    <text v-if="closable" class="close" @tap="onClose">✕</text>
  </view>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { cachedAudioUrl } from '@/api/upload'

const props = defineProps({
  audio: { type: Object, default: null },
  closable: { type: Boolean, default: false },
  compact: { type: Boolean, default: false },
  autoplay: { type: Boolean, default: false },
})
const emit = defineEmits(['close', 'change'])

const playing = ref(false)
/** 首次播放需把音乐落到本地缓存，期间给按钮一个「…」态，让用户知道在加载 */
const preparing = ref(false)
const waves = [10, 20, 32, 18, 26, 12, 22]

const artistText = computed(() => {
  const a = props.audio
  // source === 'none' 是「用户主动关闭」的显式状态，跟「还没选」要分开说
  if (a && a.source === 'none') return '已关闭 · 可随时重新开启'
  if (!a || !a.url) return '帖子发布后将自动播放'
  const srcMap = { library: '平台曲库', upload: '用户上传', original: '原创音乐' }
  return `${a.artist || '未知'} · ${srcMap[a.source] || '背景音乐'}`
})

let ctx = null

async function ensureCtx() {
  if (ctx || !props.audio || !props.audio.url) return

  // 优先用本地缓存地址：背景音乐是循环播放的，在线播会持续吃 CDN 流量，
  // 一个用户听 10 分钟就能跑掉几十 MB。下到本地后重复播放零流量。
  // 缓存拿不到会自动降级为在线地址 —— 播不出来比费流量严重得多。
  const src = await cachedAudioUrl(props.audio.url)
  if (ctx) return // 等待下载期间状态已变化，别重复建 context

  ctx = uni.createInnerAudioContext()
  ctx.src = src || props.audio.url
  ctx.loop = true
  ctx.onPlay(() => (playing.value = true))
  ctx.onPause(() => (playing.value = false))
  ctx.onStop(() => (playing.value = false))
  ctx.onEnded(() => (playing.value = false))
  ctx.onError((e) => {
    console.warn('[gds] 音频播放失败（mock 链接可能不可用）', e)
    playing.value = false
  })
}

async function toggle() {
  // 已有实例：直接暂停/续播，不用再等
  if (ctx) {
    if (playing.value) ctx.pause()
    else ctx.play()
    return
  }
  if (!props.audio || !props.audio.url) {
    uni.showToast({ title: '暂无可用背景音乐', icon: 'none' })
    return
  }
  if (preparing.value) return

  preparing.value = true
  try {
    await ensureCtx()
    if (ctx) ctx.play()
  } finally {
    preparing.value = false
  }
}

function onClose() {
  if (ctx) {
    ctx.stop()
    ctx.destroy()
    ctx = null
  }
  playing.value = false
  emit('close')
}

onMounted(() => {
  if (props.autoplay && props.audio && props.audio.url) toggle()
})

watch(
  () => props.audio && props.audio.url,
  () => {
    if (ctx) {
      ctx.stop()
      ctx.destroy()
      ctx = null
      playing.value = false
    }
    if (props.autoplay) toggle()
  }
)

onUnmounted(() => {
  if (ctx) {
    ctx.destroy()
    ctx = null
  }
})
</script>

<style lang="scss" scoped>
.gds-audio-bar {
  display: flex;
  align-items: center;
  padding: 16rpx 20rpx;
  border-radius: 999rpx;
  background: linear-gradient(90deg, rgba(46, 107, 79, 0.08), rgba(200, 161, 90, 0.1));
  border: 1rpx solid rgba(46, 107, 79, 0.12);

  &.is-compact {
    padding: 10rpx 16rpx;
  }

  .play {
    width: 56rpx;
    height: 56rpx;
    border-radius: 50%;
    background-color: $gds-primary;
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 22rpx;
    flex-shrink: 0;

    &.playing {
      background-color: $gds-accent;
    }
  }

  .meta {
    flex: 1;
    display: flex;
    align-items: center;
    margin-left: 16rpx;
    overflow: hidden;
  }

  .wave {
    display: flex;
    align-items: flex-end;
    height: 32rpx;
    margin-right: 16rpx;
    flex-shrink: 0;

    .bar {
      width: 4rpx;
      margin-right: 4rpx;
      border-radius: 2rpx;
      background-color: $gds-primary;
      opacity: 0.35;
      height: 6rpx !important;
      transition: height 0.3s;
    }

    &.playing .bar {
      opacity: 0.85;
      animation: wave 0.9s ease-in-out infinite alternate;
    }
  }

  .txt {
    flex: 1;
    overflow: hidden;

    .name {
      display: block;
      font-size: 26rpx;
      color: $gds-text;
      font-weight: 500;
    }

    .artist {
      display: block;
      font-size: 20rpx;
      color: $gds-text-light;
    }
  }

  .close {
    font-size: 26rpx;
    color: $gds-text-light;
    padding: 0 8rpx;
    flex-shrink: 0;
  }
}

@keyframes wave {
  from {
    transform: scaleY(0.4);
  }
  to {
    transform: scaleY(1.4);
  }
}
</style>
