<template>
  <view class="immersive">
    <!-- 顶部返回 + 进度 -->
    <view class="topbar" :style="{ paddingTop: safeTop + 'px' }">
      <view class="back" @tap="goBack">‹</view>
      <text class="counter">{{ currentIndex + 1 }} / {{ yards.length }}</text>
      <view class="spacer" />
    </view>

    <!-- 外层：竖向 swiper 切换院子 -->
    <swiper
      class="vswipe"
      vertical
      :current="currentIndex"
      :duration="280"
      @change="onYardChange"
    >
      <swiper-item v-for="(y, i) in yards" :key="y.id">
        <view class="slide">
          <!-- 内层：横向 swiper 看 9 图 -->
          <swiper
            class="hswipe"
            :current="imgIndex[i] || 0"
            :duration="260"
            @change="(e) => onImgChange(i, e)"
          >
            <swiper-item v-for="(img, j) in y.images" :key="j">
              <image class="big" :src="img" mode="aspectFill" lazy-load />
            </swiper-item>
          </swiper>

          <!-- 图片指示点 -->
          <view class="dots">
            <text
              v-for="(img, j) in y.images"
              :key="j"
              class="dot"
              :class="{ on: (imgIndex[i] || 0) === j }"
            />
          </view>

          <!-- 背景音乐控制（仅该院有 bgm 时显示） -->
          <view v-if="y.bgm && y.bgm.url" class="bgm" @tap="toggleBgm(y)">
            <text class="bgm-ico" :class="{ playing: bgmPlaying && currentIndex === i }">{{ bgmPreparing && currentIndex === i ? '…' : '♪' }}</text>
          </view>

          <!-- 底部信息层 -->
          <view class="panel">
            <!-- 房主/园主 头 -->
            <view class="owner">
              <image class="o-avatar" :src="y.ownerAvatar || y.cover" mode="aspectFill" />
              <view class="o-meta">
                <view class="o-name-row">
                  <text class="o-name">{{ y.ownerName }}</text>
                  <text class="o-badge" :style="{ backgroundColor: ownerColor(y.ownerType) }">{{ y.ownerType }}</text>
                </view>
                <text class="o-sub">{{ y.name }} · {{ y.city }} · {{ y.area }}㎡</text>
              </view>
            </view>

            <!-- 房主文案 -->
            <view class="copy" :class="{ fold: !expanded[i] }">
              <text class="copy-txt">{{ y.copy || y.desc }}</text>
            </view>
            <text v-if="needFold(y.copy || y.desc)" class="copy-more" @tap="toggleFold(i)">
              {{ expanded[i] ? '收起' : '展开全文' }}
            </text>

            <!-- 标签 -->
            <view v-if="y.tags && y.tags.length" class="tags">
              <text v-for="t in y.tags" :key="t" class="tag">#{{ t }}</text>
            </view>

            <!-- 操作栏：点赞 / 分享 / 评论 / 预定 -->
            <view class="action-bar">
              <view class="act" @tap="onLike(y)">
                <text class="ico" :class="{ on: y.liked }">{{ y.liked ? '♥' : '♡' }}</text>
                <text class="n">{{ $fmt.formatCount(y.likeCount || 0) }}</text>
              </view>
              <view class="act" @tap="onComment(y)">
                <text class="ico">💬</text>
                <text class="n">{{ $fmt.formatCount(y.commentCount || 0) }}</text>
              </view>
              <view class="act" @tap="onFavorite(y)">
                <text class="ico star" :class="{ on: y.favorited }">{{ y.favorited ? '★' : '☆' }}</text>
                <text class="n">{{ y.favorited ? '已藏' : '收藏' }}</text>
              </view>
              <view class="act" @tap="onShare(y)">
                <text class="ico">↗</text>
                <text class="n">{{ $fmt.formatCount(y.shareCount || 0) }}</text>
              </view>
              <view class="act" @tap="openPoster(i)">
                <text class="ico">🎨</text>
                <text class="n">海报</text>
              </view>
              <view
                class="book"
                :class="{ disabled: y.available === false }"
                @tap="onBook(y)"
              >
                {{ y.available === false ? '已订满' : '预定' }}
              </view>
            </view>
          </view>
        </view>
      </swiper-item>
    </swiper>

    <!-- 评论弹层 -->
    <gds-yard-comment-sheet
      :show="commentShow"
      :comments="commentList"
      @close="commentShow = false"
      @submit="onSubmitComment"
    />

    <!-- 分享海报 -->
    <gds-share-poster v-model:show="posterShow" :data="posterData" />
  </view>
</template>

<script setup>
import { ref, computed, onUnmounted } from 'vue'
import { onLoad, onHide, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app'
import { getYards, toggleLike, shareYard, getYardComments, addYardComment } from '@/api/yard'
import { toggleFavorite } from '@/api/favorite'
import { getStorage } from '@/utils/storage'
import { formatPrice, formatCount } from '@/utils/format'
import { track } from '@/utils/track'
import { pushHistory } from '@/utils/history'
import { requireRole } from '@/utils/auth'
import { cachedAudioUrl } from '@/api/upload'
import { resolveMusic } from '@/constants/music'
import gdsYardCommentSheet from '@/components/gds-yard-comment-sheet/gds-yard-comment-sheet.vue'
import gdsSharePoster from '@/components/gds-share-poster/gds-share-poster.vue'

const yards = ref([])
const currentIndex = ref(0)
const imgIndex = ref([])
const expanded = ref({})
const safeTop = ref(20)

// 评论
const commentShow = ref(false)
const commentList = ref([])
const commentYardId = ref('')

// 背景音乐
let audioCtx = null
let audioUrl = ''
let audioGeneration = 0
const bgmPlaying = ref(false)
const bgmPreparing = ref(false)

// 分享海报
const posterShow = ref(false)

const currentYard = computed(() => yards.value[currentIndex.value] || {})

/** 海报数据：取当前正在浏览的院子 */
const posterData = computed(() => {
  const y = currentYard.value || {}
  return {
    type: 'yard',
    title: y.name || '',
    sub: `${y.location || ''} · ${y.type || '耕读小院'}`,
    price: y.price,
    cover: (y.images && y.images[0]) || y.cover || '',
    tags: (y.facilities || []).slice(0, 3),
    qrText: '微信扫一扫 · 查看小院',
  }
})

const OWNER_COLORS = {
  博主: '#c8a15a',
  房主: '#2e6b4f',
  园主: '#4caf7d',
  书院: '#8a6d4b',
  院主: '#2e6b4f',
}
function ownerColor(t) {
  return OWNER_COLORS[t] || '#2e6b4f'
}

function needFold(text) {
  return text && text.length > 56
}

async function load(id) {
  try {
    const res = await getYards({ pageSize: 50 })
    const list = ((res && res.list) || []).map((yard) => ({ ...yard, bgm: resolveMusic(yard.bgm) }))
    yards.value = list
    imgIndex.value = list.map(() => 0)
    if (id) {
      const idx = list.findIndex((y) => y.id === id)
      if (idx >= 0) currentIndex.value = idx
    }
    // 记首屏这个院子的浏览（recordView 是函数声明，可提前调用）
    recordView(list[currentIndex.value])
  } catch (e) {
    uni.showToast({ title: '加载失败', icon: 'none' })
  }
}

onLoad((options) => {
  safeTop.value = getStorage('statusBarHeight', 20)
  load(options && options.id)
  if (options && options.id) track('yard_view', { id: options.id })
})

function goBack() {
  uni.navigateBack({ delta: 1, fail: () => uni.switchTab({ url: '/pages/index/index' }) })
}

/** 记一条浏览记录（滑到哪个院子记哪个，和「看过」的实际体感对齐） */
function recordView(y) {
  if (!y || !y.id) return
  pushHistory({
    id: y.id,
    type: 'yard',
    title: y.name,
    cover: (y.images && y.images[0]) || y.cover || '',
    sub: `${y.location || y.city || '乡村院子'} · ¥${formatPrice(y.priceMonth || 0)}/月起`,
  })
}

function onYardChange(e) {
  currentIndex.value = e.detail.current
  // 切换院子：停掉背景音乐，避免串台
  recordView(currentYard.value)
  stopBgm()
}

function onImgChange(i, e) {
  const arr = imgIndex.value.slice()
  arr[i] = e.detail.current
  imgIndex.value = arr
}

function toggleFold(i) {
  expanded.value = { ...expanded.value, [i]: !expanded.value[i] }
}

/* ---------------- 互动 ---------------- */
async function onLike(y) {
  try {
    const res = await toggleLike(y.id)
    y.liked = res.liked
    y.likeCount = res.likes
  } catch (e) {
    uni.showToast({ title: '操作失败', icon: 'none' })
  }
}

async function onFavorite(y) {
  if (!requireRole('interact')) return
  const prev = y.favorited
  y.favorited = !prev
  try {
    const res = await toggleFavorite('yard', y.id)
    y.favorited = res.favorited
    uni.showToast({ title: res.favorited ? '已收藏' : '已取消收藏', icon: 'none' })
    track('yard_favorite', { id: y.id, favorited: res.favorited })
  } catch (e) {
    y.favorited = prev
    uni.showToast({ title: '操作失败', icon: 'none' })
  }
}

async function onShare(y) {
  try {
    await shareYard(y.id)
    y.shareCount = (y.shareCount || 0) + 1
  } catch (e) {
    /* 忽略 */
  }
  uni.showToast({ title: '点右上角 ··· 分享给好友', icon: 'none' })
}

function openPoster(i) {
  if (typeof i === 'number') currentIndex.value = i
  posterShow.value = true
  const y = currentYard.value
  if (y && y.id) track('yard_poster', { id: y.id })
}

async function onComment(y) {
  commentYardId.value = y.id
  try {
    const list = await getYardComments(y.id)
    commentList.value = list || []
  } catch (e) {
    commentList.value = []
  }
  commentShow.value = true
}

async function onSubmitComment(content) {
  try {
    const item = await addYardComment(commentYardId.value, content)
    commentList.value = [item, ...commentList.value]
    const y = yards.value.find((x) => x.id === commentYardId.value)
    if (y) y.commentCount = (y.commentCount || 0) + 1
  } catch (e) {
    uni.showToast({ title: '发送失败', icon: 'none' })
  }
}

function onBook(y) {
  if (y.available === false) {
    uni.showToast({ title: '该院子已订满', icon: 'none' })
    return
  }
  uni.navigateTo({ url: `/pages/yard/book/yard-book?id=${y.id}` })
}

/* ---------------- 背景音乐 ---------------- */
async function ensureBgm(y, expected) {
  if (audioCtx && audioUrl === y.bgm.url) return audioCtx
  const src = await cachedAudioUrl(y.bgm.url)
  if (expected !== audioGeneration || currentYard.value.id !== y.id) return null
  const player = uni.createInnerAudioContext()
  audioCtx = player
  audioUrl = y.bgm.url
  player.loop = true
  player.src = src || audioUrl
  player.onError(() => {
    if (audioCtx !== player) return
    bgmPlaying.value = false
    uni.showToast({ title: '背景音乐暂不可用', icon: 'none' })
  })
  player.onPlay(() => { if (audioCtx === player) bgmPlaying.value = true })
  const stopped = () => { if (audioCtx === player) bgmPlaying.value = false }
  player.onPause(stopped)
  player.onStop(stopped)
  player.onEnded(stopped)
  return player
}

async function toggleBgm(y) {
  if (!y.bgm || !y.bgm.url) {
    uni.showToast({ title: '该院子暂无背景音乐', icon: 'none' })
    return
  }
  if (bgmPreparing.value) return
  if (audioCtx && audioUrl !== y.bgm.url) stopBgm()
  const expected = audioGeneration
  bgmPreparing.value = true
  try {
    const player = await ensureBgm(y, expected)
    if (!player || expected !== audioGeneration) return
    if (bgmPlaying.value) player.pause()
    else player.play()
  } catch (e) {
    if (expected === audioGeneration) uni.showToast({ title: '背景音乐暂不可用', icon: 'none' })
  } finally {
    if (expected === audioGeneration) bgmPreparing.value = false
  }
}

function stopBgm() {
  audioGeneration++
  const player = audioCtx
  audioCtx = null
  audioUrl = ''
  if (player) {
    player.stop()
    player.destroy()
  }
  bgmPlaying.value = false
  bgmPreparing.value = false
}

onHide(stopBgm)
onUnmounted(stopBgm)

/* ---------------- 分享 ---------------- */
onShareAppMessage(() => ({
  title: currentYard.value.name
    ? `${currentYard.value.name} · ${currentYard.value.ownerName}的院子`
    : '耕读小院 · 周月年预定',
  path: `/pages/yard/immersive/yard-immersive?id=${currentYard.value.id || ''}`,
  imageUrl: (currentYard.value.images && currentYard.value.images[0]) || '',
}))

onShareTimeline(() => ({
  title: currentYard.value.name
    ? `${currentYard.value.name} · 耕读小院`
    : '耕读小院 · 周月年预定',
  query: `id=${currentYard.value.id || ''}`,
}))
</script>

<style lang="scss" scoped>
.immersive {
  position: fixed;
  inset: 0;
  background-color: #000;
  overflow: hidden;
}

.topbar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  height: 88rpx;
  padding: 0 28rpx;
  color: #fff;

  .back {
    width: 64rpx;
    height: 64rpx;
    line-height: 60rpx;
    text-align: center;
    font-size: 52rpx;
    font-weight: 300;
  }

  .counter {
    margin-left: 16rpx;
    font-size: 26rpx;
    opacity: 0.9;
  }

  .spacer {
    flex: 1;
  }
}

.vswipe {
  width: 100%;
  height: 100%;
}

.slide {
  position: relative;
  width: 100%;
  height: 100%;
}

.hswipe {
  width: 100%;
  height: 100%;

  .big {
    width: 100%;
    height: 100%;
    display: block;
    background-color: #111;
  }
}

.dots {
  position: absolute;
  top: 120rpx;
  left: 0;
  right: 0;
  z-index: 20;
  display: flex;
  justify-content: center;

  .dot {
    width: 10rpx;
    height: 10rpx;
    border-radius: 50%;
    background-color: rgba(255, 255, 255, 0.4);
    margin: 0 5rpx;

    &.on {
      background-color: #fff;
      width: 22rpx;
      border-radius: 6rpx;
    }
  }
}

.bgm {
  position: absolute;
  right: 28rpx;
  top: 120rpx;
  z-index: 25;
  width: 72rpx;
  height: 72rpx;
  border-radius: 50%;
  background-color: rgba(0, 0, 0, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;

  .bgm-ico {
    font-size: 36rpx;
    color: #fff;

    &.playing {
      color: $gds-accent;
      animation: spin 3s linear infinite;
    }
  }
}

@keyframes spin {
  from {
    transform: rotate(0);
  }
  to {
    transform: rotate(360deg);
  }
}

.panel {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 20;
  padding: 30rpx 28rpx calc(30rpx + env(safe-area-inset-bottom));
  background: linear-gradient(180deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.55) 30%, rgba(0, 0, 0, 0.82) 100%);
  color: #fff;

  .owner {
    display: flex;
    align-items: center;
    margin-bottom: 18rpx;

    .o-avatar {
      width: 72rpx;
      height: 72rpx;
      border-radius: 50%;
      background-color: #333;
      border: 2rpx solid rgba(255, 255, 255, 0.6);
    }

    .o-meta {
      margin-left: 16rpx;
      display: flex;
      flex-direction: column;

      .o-name-row {
        display: flex;
        align-items: center;

        .o-name {
          font-size: 28rpx;
          font-weight: 600;
        }

        .o-badge {
          margin-left: 12rpx;
          font-size: 18rpx;
          color: #fff;
          padding: 2rpx 12rpx;
          border-radius: 999rpx;
        }
      }

      .o-sub {
        font-size: 21rpx;
        opacity: 0.8;
        margin-top: 6rpx;
      }
    }
  }

  .copy {
    font-size: 26rpx;
    line-height: 1.6;
    opacity: 0.95;

    &.fold {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 3;
      overflow: hidden;
    }
  }

  .copy-more {
    display: inline-block;
    font-size: 24rpx;
    color: $gds-accent;
    margin: 8rpx 0 4rpx;
  }

  .tags {
    display: flex;
    flex-wrap: wrap;
    margin: 12rpx 0 22rpx;

    .tag {
      font-size: 22rpx;
      color: rgba(255, 255, 255, 0.85);
      background-color: rgba(255, 255, 255, 0.16);
      border-radius: 999rpx;
      padding: 6rpx 18rpx;
      margin: 0 14rpx 10rpx 0;
    }
  }

  .action-bar {
    display: flex;
    align-items: center;
    border-top: 1rpx solid rgba(255, 255, 255, 0.15);
    padding-top: 22rpx;

    .act {
      display: flex;
      flex-direction: column;
      align-items: center;
      min-width: 96rpx;

      .ico {
        font-size: 42rpx;
        line-height: 1;

        &.on {
          color: $gds-danger;
        }

        &.star.on {
          color: #f5d76e;
        }
      }

      .n {
        font-size: 20rpx;
        opacity: 0.9;
        margin-top: 8rpx;
      }
    }

    .book {
      flex: 1;
      margin-left: 16rpx;
      height: 80rpx;
      line-height: 80rpx;
      text-align: center;
      border-radius: 999rpx;
      background: linear-gradient(90deg, $gds-primary, $gds-primary-deep);
      font-size: 30rpx;
      font-weight: 600;
      box-shadow: 0 6rpx 18rpx rgba(46, 107, 79, 0.4);

      &.disabled {
        background: rgba(255, 255, 255, 0.25);
        color: rgba(255, 255, 255, 0.7);
        box-shadow: none;
      }
    }
  }
}
</style>
