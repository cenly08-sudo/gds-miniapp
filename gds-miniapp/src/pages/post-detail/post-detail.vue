<template>
  <view class="gds-page detail">
    <template v-if="post">
      <view class="content">
        <!-- 作者 -->
        <view class="author" @tap="goAuthorSpace">
          <image class="avatar" :src="post.authorAvatar" mode="aspectFill" />
          <view class="info">
            <view class="name-row">
              <text class="name">{{ post.authorName }}</text>
              <gds-tag v-if="post.authorLevel" :text="post.authorLevel" color="#c8a15a" size="sm" plain />
            </view>
            <text class="time">{{ $fmt.fromNow(post.createdAt) }} · {{ post.views }} 次浏览</text>
          </view>
          <view v-if="post.isInPlaza" class="plaza-tag">
            <text>已入耕读广场</text>
          </view>
          <view class="author-go"><text>进空间 ›</text></view>
        </view>

        <!-- 审核状态提示（仅未过审时出现；他人根本看不到这条内容） -->
        <view v-if="needAuditTip" class="audit-bar" :style="{ backgroundColor: auditInfo.bg }">
          <text class="a-badge" :style="{ backgroundColor: auditInfo.color }">{{ auditInfo.name }}</text>
          <text class="a-tip" :style="{ color: auditInfo.color }">{{ auditTip }}</text>
        </view>

        <!-- 标题与正文 -->
        <text class="title">{{ post.title }}</text>
        <text class="body-text">{{ post.content }}</text>

        <!-- 图片 -->
        <view v-if="post.images && post.images.length" class="images">
          <swiper
            v-if="post.images.length > 1"
            class="swiper"
            :indicator-dots="true"
            indicator-active-color="#2e6b4f"
            :circular="true"
            @change="onSwiperChange"
          >
            <swiper-item v-for="(img, i) in post.images" :key="i" @tap="previewImage(i)">
              <image class="swiper-img" :src="img" mode="aspectFill" />
            </swiper-item>
          </swiper>
          <image
            v-else
            class="single-img"
            :src="(post.images && post.images[0]) || ''"
            mode="widthFix"
            @tap="previewImage(0)"
          />
          <view v-if="post.images.length > 1" class="img-indicator">
            <text>{{ currentImg + 1 }} / {{ post.images.length }}</text>
          </view>
        </view>

        <!-- 背景音乐 -->
        <view v-if="post.audio" class="music">
          <gds-audio-bar :audio="post.audio" />
        </view>

        <!-- 话题标签 -->
        <view class="tags">
          <gds-tag :text="topic.name" :color="topic.color" />
        </view>

        <!-- 生成分享海报 -->
        <view class="poster-entry" @tap="showPoster = true">
          <text class="pe-ico">🎨</text>
          <text class="pe-txt">生成分享海报</text>
          <text class="pe-arr">›</text>
        </view>

        <!-- 挂载商品 -->
        <view v-if="post.linkedGoods" class="link-card" @tap="goLinked('goods')">
          <text class="lc-ico">🌾</text>
          <view class="lc-txt">
            <text class="lc-name">{{ post.linkedGoods.name }}</text>
            <text class="lc-sub">耕读社 · 健康食材</text>
            <text v-if="shareRebateRate" class="lc-rebate">分享得 {{ (shareRebateRate * 100).toFixed(0) }}% 商家让利</text>
          </view>
          <text v-if="post.linkedGoods.price" class="lc-price">¥{{ $fmt.formatPrice(post.linkedGoods.price) }}</text>
          <text class="lc-arrow">›</text>
        </view>

        <!-- 挂载院子 -->
        <view v-if="post.linkedYard" class="link-card yard" @tap="goLinked('yard')">
          <text class="lc-ico">🏡</text>
          <view class="lc-txt">
            <text class="lc-name">{{ post.linkedYard.name }}</text>
            <text class="lc-sub">耕读社 · 耕读小院</text>
          </view>
          <text class="lc-arrow">›</text>
        </view>

        <!-- 评论区 -->
        <view class="comments">
          <gds-section-title title="评论" :sub="`${comments.length} 条`" :inset="false" />
          <view v-if="comments.length">
            <view v-for="c in comments" :key="c.id" class="comment">
              <image class="c-avatar" :src="c.avatar || c.authorAvatar" mode="aspectFill" />
              <view class="c-body">
                <text class="c-name">{{ c.userName || c.authorName || '耕读者' }}</text>
                <text class="c-content">{{ c.content }}</text>
                <view class="c-foot">
                  <text class="c-time">{{ $fmt.fromNow(c.createdAt) }}</text>
                  <text
                    v-if="c.userId && c.userId !== userStore.userInfo?.id"
                    class="c-report"
                    @tap="openReport(REPORT_TARGET_TYPES.COMMENT, c.id, c.userId)"
                  >举报</text>
                </view>
              </view>
            </view>
          </view>
          <gds-empty v-else icon="💬" text="还没有评论，来说两句" />
        </view>
      </view>

      <!-- 底部操作栏 -->
      <view class="actionbar gds-safe-bottom">
        <view class="input-fake" @tap="focusComment">
          <text class="ph">说点什么…</text>
        </view>
        <view class="act" :class="{ active: post.liked }" @tap="onLike">
          <text class="a-ico">{{ post.liked ? '♥' : '♡' }}</text>
          <text class="a-num">{{ $fmt.formatCount(post.likes) }}</text>
        </view>
        <view class="act" @tap="focusComment">
          <text class="a-ico">💬</text>
          <text class="a-num">{{ $fmt.formatCount(post.comments) }}</text>
        </view>
        <view class="act" :class="{ active: post.favorited }" @tap="onFavorite">
          <text class="a-ico">{{ post.favorited ? '★' : '☆' }}</text>
          <text class="a-num">{{ post.favorited ? '已藏' : '收藏' }}</text>
        </view>
        <button class="act share" open-type="share">
          <text class="a-ico">↗</text>
          <text class="a-num">{{ $fmt.formatCount(post.shares) }}</text>
        </button>
        <view class="act" @tap="openReport(REPORT_TARGET_TYPES.POST, postId.value, post.value && post.value.authorId)">
          <text class="a-ico">⚐</text>
          <text class="a-num">举报</text>
        </view>
      </view>

      <!-- 评论输入弹层 -->
      <view v-if="commentBox" class="comment-mask" @tap="commentBox = false">
        <view class="comment-input-wrap" @tap.stop>
          <input
            v-model="commentText"
            class="c-input"
            :focus="commentBox"
            placeholder="友善评论，共建耕读社区"
            confirm-type="send"
            @confirm="sendComment"
          />
          <view class="send" :class="{ disabled: !commentText.trim() }" @tap="sendComment">发送</view>
        </view>
      </view>

      <!-- 举报弹层 -->
      <gds-report-sheet
        v-model="reportVisible"
        :target-type="reportTarget.type"
        :target-id="reportTarget.id"
        :target-user-id="reportTarget.userId"
        @submit="onReportSubmit"
      />
    </template>

    <view v-else-if="loading" class="loading">
      <text>加载中…</text>
    </view>

    <gds-empty
      v-else
      icon="🌾"
      text="帖子不存在或已删除"
      :sub-text="`id: ${postId.value || '(空)'}${loadError ? '\n错误：' + loadError : ''}`"
      btn-text="返回首页"
      @action="goHome"
    />

    <!-- 回首页 -->
    <view class="home-fab" @tap="goHome">🏠</view>

    <!-- 分享海报 -->
    <gds-share-poster v-model:show="showPoster" :data="posterData" />
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app'
import { getPostDetail, getComments, addComment, toggleLike as apiToggleLike, reportShare } from '@/api/post'
import { toggleFavorite } from '@/api/favorite'
import { submitReport } from '@/api/report'
import { TOPIC_MAP, auditMeta, auditSelfTip, REPORT_TARGET_TYPES } from '@/constants'
import { requireRole } from '@/utils/auth'
import { checkText } from '@/utils/security'
import { track } from '@/utils/track'
import { openTab } from '@/utils/tab'
import { pushHistory } from '@/utils/history'
import { useUserStore } from '@/store/user'

const userStore = useUserStore()

const post = ref(null)
const comments = ref([])
const loading = ref(true)
const currentImg = ref(0)
const commentBox = ref(false)
const commentText = ref('')
const postId = ref('')
const loadError = ref(null)

/* 举报弹层状态 */
const reportVisible = ref(false)
const reportTarget = ref({ type: 'post', id: '', userId: '' })

/* 分享海报 */
const showPoster = ref(false)
const posterData = computed(() => {
  const p = post.value || {}
  const imgs = Array.isArray(p.images) ? p.images : []
  const body = String(p.content || '').replace(/\s+/g, ' ').trim()
  return {
    type: 'post',
    title: p.title || body.slice(0, 20) || '耕读分享',
    sub: p.title ? body.slice(0, 60) : body.slice(20, 80),
    cover: imgs[0] || '',
    tags: [topic.value.name].filter(Boolean),
    qrText: '微信扫一扫 · 看这篇耕读笔记',
  }
})

function openReport(type, id, userId) {
  if (!requireRole('interact')) return
  reportTarget.value = { type, id, userId: userId || '' }
  reportVisible.value = true
}

async function onReportSubmit(payload) {
  try {
    await submitReport(payload)
    uni.showToast({ title: '举报已提交', icon: 'success' })
  } catch (e) {
    uni.showToast({ title: (e && e.message) || '举报失败', icon: 'none' })
  }
}

const topic = computed(() =>
  post.value ? TOPIC_MAP[post.value.topicKey] || { name: '耕读', color: '#2e6b4f' } : { name: '', color: '' }
)

/** 挂载商品的商家让利比例（0 表示无让利） */
const shareRebateRate = computed(() => {
  const lg = post.value && post.value.linkedGoods
  return lg && lg.shareRebateRate && lg.shareRebateRate > 0 ? lg.shareRebateRate : 0
})

/* 审核状态：未过审的内容只有作者本人能看到，这里告诉他为什么 + 还要等多久 */
const auditStatus = computed(() => (post.value && post.value.auditStatus) || 'pass')
const needAuditTip = computed(() => auditStatus.value !== 'pass')
const auditInfo = computed(() => auditMeta(auditStatus.value))
const auditTip = computed(() => auditSelfTip(auditStatus.value))

onLoad(async (options) => {
  console.log('[gds-post-detail] onLoad options:', options)
  postId.value = options && options.id ? String(options.id) : ''
  if (!postId.value) {
    loading.value = false
    loadError.value = '未传入帖子 id'
    return
  }
  // 先加载主帖（评论失败不影响主帖展示）
  try {
    const p = await getPostDetail(postId.value)
    console.log('[gds-post-detail] getPostDetail ok:', p && p.id)
    post.value = p
    track('post_view', { id: postId.value, title: p && p.title ? p.title.slice(0, 20) : '' })
    if (p) {
      pushHistory({
        id: p.id,
        type: 'post',
        title: p.title || (p.content || '').slice(0, 20),
        cover: (p.images && p.images[0]) || '',
        sub: p.authorName ? `${p.authorName} 的帖子` : '帖子',
      })
    }
  } catch (e) {
    console.error('[gds-post-detail] getPostDetail 失败:', e, 'id:', postId.value)
    loadError.value = (e && (e.message || e.code)) || '加载失败'
    post.value = null
  }
  if (post.value) {
    try {
      comments.value = (await getComments(postId.value)) || []
    } catch (e) {
      console.warn('[gds-post-detail] getComments 失败（不影响主帖）:', e)
      comments.value = []
    }
  }
  loading.value = false
})

function onSwiperChange(e) {
  currentImg.value = e.detail.current
}

function previewImage(i) {
  uni.previewImage({ current: i, urls: post.value.images })
}

async function onLike() {
  if (!requireRole('interact')) return
  try {
    const res = await apiToggleLike(postId.value)
    post.value.liked = res.liked
    post.value.likes = res.likes
    post.value.isInPlaza = res.isInPlaza
    if (res.isInPlaza && !post.value._plazaTipShown) {
      post.value._plazaTipShown = true
    }
  } catch (e) {
    uni.showToast({ title: '操作失败', icon: 'none' })
  }
}

async function onFavorite() {
  if (!requireRole('interact')) return
  const prev = post.value.favorited
  post.value.favorited = !prev // 乐观更新
  try {
    const res = await toggleFavorite('post', postId.value)
    post.value.favorited = res.favorited
    uni.showToast({ title: res.favorited ? '已收藏' : '已取消收藏', icon: 'none' })
    track('post_favorite', { id: postId.value, favorited: res.favorited })
  } catch (e) {
    post.value.favorited = prev // 回滚
    uni.showToast({ title: '操作失败', icon: 'none' })
  }
}

function focusComment() {
  commentBox.value = true
}

async function sendComment() {
  if (!requireRole('interact')) return
  const text = commentText.value.trim()
  if (!text) return
  // 内容安全校验（提审前必接）
  const sec = await checkText(text)
  if (!sec.pass) {
    uni.showToast({ title: sec.reason || '评论不合规', icon: 'none' })
    return
  }
  try {
    const c = await addComment(postId.value, text)
    comments.value.unshift(c)
    post.value.comments = (post.value.comments || 0) + 1
    commentText.value = ''
    commentBox.value = false
    track('post_comment', { id: postId.value })
    uni.showToast({ title: '评论成功', icon: 'success' })
  } catch (e) {
    uni.showToast({ title: '评论失败', icon: 'none' })
  }
}

/**
 * 跳转到帖子挂载的商品 / 院子
 *
 * 之前这里统一跳「二期开发」占位页，但商品详情和院子沉浸页早就做完上线了，
 * 点挂链等于点了没反应 —— 属于入口配错，不是功能没做。
 * 挂链对象被下架/删除时给明确提示，不做静默失败。
 */
function goLinked(type) {
  const isGoods = type === 'goods'
  const link = isGoods ? post.value.linkedGoods : post.value.linkedYard
  if (!link || !link.id) {
    uni.showToast({ title: '关联内容已下架', icon: 'none' })
    return
  }
  if (isGoods) {
    track('post_link_goods', { id: postId.value, target: link.id })
    uni.navigateTo({ url: `/pages/food/detail/food-detail?id=${link.id}` })
  } else {
    track('post_link_yard', { id: postId.value, target: link.id })
    uni.navigateTo({ url: `/pages/yard/immersive/yard-immersive?id=${link.id}` })
  }
}

const goHome = () => uni.switchTab({ url: '/pages/index/index' })

// 进入作者公开空间（访客模式）：自己则切回"我的空间" tab
const goAuthorSpace = () => {
  const id = post.value && post.value.authorId
  if (!id) return
  const meId = userStore.userInfo && userStore.userInfo.id
  // 自己：H5 端为 tab 用 switchTab；他人：带 userId（H5 经 storage 中转，小程序端 navigateTo）
  openTab('/pages/space/space', id === meId ? null : { userId: id })
}

onShareAppMessage(() => {
  // 分享计数（入池指标之一）
  if (postId.value) reportShare(postId.value).catch(() => {})
  track('post_share', { id: postId.value })
  // 分享路径带 inviter（邀请人邀请码），让好友通过此链接下单时建立推荐关系
  const inviter = (userStore.userInfo && userStore.userInfo.inviteCode) || ''
  const inviterQuery = inviter ? `&inviter=${inviter}` : ''
  return {
    title: post.value ? post.value.title : '耕读社',
    path: `/pages/post-detail/post-detail?id=${postId.value}${inviterQuery}`,
    imageUrl: post.value && post.value.images ? post.value.images[0] : '',
  }
})

onShareTimeline(() => ({
  title: post.value ? post.value.title : '耕读社',
  query: `id=${postId.value}`,
  imageUrl: post.value && post.value.images ? post.value.images[0] : '',
}))
</script>

<style lang="scss" scoped>
.detail {
  padding-bottom: 160rpx;
}

.content {
  padding: 28rpx;
}

.audit-bar {
  display: flex;
  align-items: center;
  margin: 20rpx 0 4rpx;
  padding: 16rpx 20rpx;
  border-radius: $gds-radius;

  .a-badge {
    flex: none;
    padding: 4rpx 14rpx;
    border-radius: 999rpx;
    font-size: 22rpx;
    color: #fff;
    margin-right: 14rpx;
  }

  .a-tip {
    flex: 1;
    font-size: 24rpx;
    line-height: 1.5;
  }
}

.author {
  display: flex;
  align-items: center;
  margin-bottom: 28rpx;

  .avatar {
    width: 76rpx;
    height: 76rpx;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .info {
    flex: 1;
    margin-left: 18rpx;
    overflow: hidden;

    .name-row {
      display: flex;
      align-items: center;
      gap: 12rpx;
    }

    .name {
      font-size: 29rpx;
      font-weight: 600;
      color: $gds-text;
    }

    .time {
      display: block;
      font-size: 21rpx;
      color: $gds-text-light;
      margin-top: 6rpx;
    }

    .author-go {
      display: flex;
      align-items: center;
      margin-left: 14rpx;
      padding: 8rpx 18rpx;
      border-radius: 999rpx;
      background: rgba(46, 107, 79, 0.1);
      flex-shrink: 0;

      text {
        font-size: 22rpx;
        color: $gds-primary;
      }
    }
  }

  .plaza-tag {
    flex-shrink: 0;
    padding: 6rpx 16rpx;
    border-radius: 999rpx;
    background-color: $gds-accent-light;

    text {
      font-size: 20rpx;
      color: $gds-earth;
    }
  }
}

.title {
  display: block;
  font-size: 40rpx;
  font-weight: 700;
  color: $gds-text;
  line-height: 1.4;
  margin-bottom: 20rpx;
}

.body-text {
  display: block;
  font-size: 29rpx;
  color: #3a3a3a;
  line-height: 1.85;
  white-space: pre-wrap;
  margin-bottom: 24rpx;
}

.images {
  position: relative;
  margin-bottom: 24rpx;
  border-radius: $gds-radius;
  overflow: hidden;

  .swiper {
    width: 100%;
    height: 620rpx;
  }

  .swiper-img {
    width: 100%;
    height: 100%;
    background-color: #efece5;
  }

  .single-img {
    width: 100%;
    border-radius: $gds-radius;
    background-color: #efece5;
  }

  .img-indicator {
    position: absolute;
    right: 20rpx;
    bottom: 20rpx;
    padding: 4rpx 16rpx;
    border-radius: 999rpx;
    background-color: rgba(0, 0, 0, 0.45);

    text {
      font-size: 20rpx;
      color: #fff;
    }
  }
}

.music {
  margin-bottom: 24rpx;
}

.tags {
  margin-bottom: 24rpx;
}

.poster-entry {
  display: flex;
  align-items: center;
  gap: 14rpx;
  margin-bottom: 20rpx;
  padding: 26rpx 28rpx;
  border-radius: 16rpx;
  background-color: #fff;

  .pe-ico {
    font-size: 34rpx;
  }
  .pe-txt {
    flex: 1;
    font-size: 27rpx;
    color: $gds-text;
  }
  .pe-arr {
    font-size: 32rpx;
    color: $gds-text-light;
  }
}

.link-card {
  display: flex;
  align-items: center;
  padding: 22rpx;
  border-radius: 16rpx;
  background-color: $gds-primary-light;
  margin-bottom: 20rpx;

  .lc-ico {
    font-size: 40rpx;
    margin-right: 18rpx;
  }

  .lc-txt {
    flex: 1;
    overflow: hidden;

    .lc-name {
      display: block;
      font-size: 27rpx;
      font-weight: 600;
      color: $gds-text;
    }

    .lc-sub {
      display: block;
      font-size: 20rpx;
      color: $gds-text-light;
      margin-top: 4rpx;
    }

    .lc-rebate {
      display: block;
      font-size: 20rpx;
      color: #d97706;
      font-weight: 600;
      margin-top: 6rpx;
    }
  }

  .lc-price {
    font-size: 28rpx;
    font-weight: 700;
    color: $gds-danger;
    margin-right: 12rpx;
  }

  .lc-arrow {
    font-size: 34rpx;
    color: $gds-text-light;
  }

  &.yard {
    background-color: $gds-earth-light;
  }
}

.comments {
  margin-top: 40rpx;
  padding-top: 20rpx;
  border-top: 1rpx solid $gds-border;
}

.comment {
  display: flex;
  padding: 24rpx 0;
  border-bottom: 1rpx solid $gds-border;

  .c-avatar {
    width: 64rpx;
    height: 64rpx;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .c-body {
    flex: 1;
    margin-left: 18rpx;

    .c-name {
      display: block;
      font-size: 24rpx;
      color: $gds-text-light;
      font-weight: 500;
    }

    .c-content {
      display: block;
      font-size: 27rpx;
      color: $gds-text;
      line-height: 1.6;
      margin: 8rpx 0;
    }

    .c-time {
      display: block;
      font-size: 20rpx;
      color: $gds-text-light;
    }

    .c-foot {
      display: flex;
      align-items: center;
      gap: 22rpx;
      margin-top: 6rpx;
    }

    .c-report {
      font-size: 20rpx;
      color: #c0392b;
      opacity: 0.7;
    }
  }
}

.actionbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  padding: 16rpx 28rpx;
  background-color: $gds-card;
  border-top: 1rpx solid $gds-border;
  z-index: 60;

  .input-fake {
    flex: 1;
    height: 76rpx;
    border-radius: 999rpx;
    background-color: #f4f2ed;
    display: flex;
    align-items: center;
    padding: 0 28rpx;
    margin-right: 20rpx;

    .ph {
      font-size: 25rpx;
      color: $gds-text-light;
    }
  }

  .act {
    display: flex;
    flex-direction: column;
    align-items: center;
    margin-left: 28rpx;
    background: none;
    border: none;
    padding: 0;
    line-height: 1;

    &::after {
      border: none;
    }

    .a-ico {
      font-size: 34rpx;
      color: $gds-text-light;
      line-height: 1;
    }

    .a-num {
      font-size: 19rpx;
      color: $gds-text-light;
      margin-top: 4rpx;
    }

    &.active {
      .a-ico,
      .a-num {
        color: $gds-danger;
      }
    }
  }
}

.comment-mask {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  background-color: rgba(0, 0, 0, 0.35);
  z-index: 99;
  display: flex;
  align-items: flex-end;
}

.comment-input-wrap {
  width: 100%;
  display: flex;
  align-items: center;
  padding: 20rpx 28rpx;
  padding-bottom: calc(20rpx + constant(safe-area-inset-bottom));
  padding-bottom: calc(20rpx + env(safe-area-inset-bottom));
  background-color: $gds-card;

  .c-input {
    flex: 1;
    height: 76rpx;
    border-radius: 999rpx;
    background-color: #f4f2ed;
    padding: 0 28rpx;
    font-size: 26rpx;
    color: $gds-text;
  }

  .send {
    width: 130rpx;
    height: 76rpx;
    border-radius: 999rpx;
    background-color: $gds-primary;
    color: #fff;
    font-size: 27rpx;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-left: 20rpx;

    &.disabled {
      background-color: #cfcfcf;
    }
  }
}

.loading {
  text-align: center;
  padding: 120rpx 0;

  text {
    font-size: 26rpx;
    color: $gds-text-light;
  }
}

.home-fab {
  position: fixed;
  right: 30rpx;
  bottom: 140rpx;
  z-index: 60;
  width: 84rpx;
  height: 84rpx;
  border-radius: 50%;
  background-color: rgba(255, 255, 255, 0.92);
  box-shadow: 0 6rpx 20rpx rgba(0, 0, 0, 0.16);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 40rpx;
  border: 1rpx solid #f0eee8;

  &:active {
    transform: scale(0.94);
  }
}
</style>
