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
        <text class="name gds-ellipsis">{{ currentAudio ? currentAudio.name : '未选择背景音乐' }}</text>
        <text class="artist gds-ellipsis">{{ artistText }}</text>
      </view>
    </view>

    <text v-if="closable" class="close" @tap="onClose">✕</text>
  </view>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { onHide } from '@dcloudio/uni-app'
import { cachedAudioUrl } from '@/api/upload'
import { resolveMusic } from '@/constants/music'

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
const currentAudio = computed(() => resolveMusic(props.audio))

const artistText = computed(() => {
  const a = currentAudio.value
  // source === 'none' 是「用户主动关闭」的显式状态，跟「还没选」要分开说
  if (props.audio && props.audio.source === 'none') return '已关闭 · 可随时重新开启'
  if (!a || !a.url) return '帖子发布后将自动播放'
  const srcMap = { library: '平台曲库', upload: '用户上传', original: '原创音乐', custom: '自选音乐' }
  return `${a.artist || '未知'} · ${srcMap[a.source] || '背景音乐'}`
})

let ctx = null
let generation = 0
let unmounted = false

function releaseAudio() {
  generation++
  const previous = ctx
  ctx = null
  if (previous) {
    previous.stop()
    previous.destroy()
  }
  playing.value = false
  preparing.value = false
}

async function ensureCtx() {
  if (ctx) return ctx
  const audio = currentAudio.value
  if (!audio || !audio.url) return null
  const expected = generation

  // 优先用本地缓存地址：背景音乐是循环播放的，在线播会持续吃 CDN 流量，
  // 一个用户听 10 分钟就能跑掉几十 MB。下到本地后重复播放零流量。
  // 缓存拿不到会自动降级为在线地址 —— 播不出来比费流量严重得多。
  const src = await cachedAudioUrl(audio.url)
  // 切歌、离页或关闭后到达的旧下载结果，不得重新启动播放器。
  if (unmounted || expected !== generation || (currentAudio.value || {}).url !== audio.url) return null
  if (ctx) return ctx

  const player = uni.createInnerAudioContext()
  ctx = player
  player.src = src || audio.url
  player.loop = true
  player.onPlay(() => { if (ctx === player) playing.value = true })
  const stopped = () => { if (ctx === player) playing.value = false }
  player.onPause(stopped)
  player.onStop(stopped)
  player.onEnded(stopped)
  player.onError((e) => {
    if (ctx !== player) return
    console.warn('[gds] 音频播放失败', e)
    playing.value = false
    uni.showToast({ title: '音乐暂时无法播放，请稍后重试', icon: 'none' })
  })
  return player
}

async function toggle() {
  // 已有实例：直接暂停/续播，不用再等
  if (ctx) {
    if (playing.value) ctx.pause()
    else ctx.play()
    return
  }
  if (!currentAudio.value || !currentAudio.value.url) {
    uni.showToast({ title: '暂无可用背景音乐', icon: 'none' })
    return
  }
  if (preparing.value) return

  preparing.value = true
  const expected = generation
  try {
    const player = await ensureCtx()
    if (player && expected === generation) player.play()
  } catch (e) {
    if (expected === generation) uni.showToast({ title: '音乐暂时无法播放，请稍后重试', icon: 'none' })
  } finally {
    if (expected === generation) preparing.value = false
  }
}

function onClose() {
  releaseAudio()
  emit('close')
}

onMounted(() => {
  if (props.autoplay && currentAudio.value) toggle()
})

watch(
  () => (currentAudio.value || {}).url,
  () => {
    releaseAudio()
    if (props.autoplay) toggle()
  }
)

onHide(releaseAudio)
onUnmounted(() => {
  unmounted = true
  releaseAudio()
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
