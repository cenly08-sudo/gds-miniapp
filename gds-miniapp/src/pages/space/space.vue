<template>
  <view class="gds-page space">
    <!-- 顶部背景 + 个人信息 -->
    <view class="header">
      <!-- 顶部背景：仅主人可改；访客仅展示 -->
      <view class="header-bg" :style="user.spaceBg ? `background-image: url('${user.spaceBg}'); background-size: cover; background-position: center;` : ''" @tap="isOwner ? changeBg : null">
        <view v-if="!user.spaceBg && isOwner" class="header-tip">📷 点击上传个人空间背景</view>
      </view>
      <gds-navbar fixed :solid="navSolid" :title="navSolid ? (isOwner ? '我的空间' : user.nickname + ' 的空间') : ''">
        <view v-if="!navSolid" class="nav-title">
          <text>{{ isOwner ? '我的空间' : user.nickname + ' 的空间' }}</text>
        </view>
        <template #right>
          <view v-if="isOwner" class="nav-right" :class="{ dark: navSolid }" @tap="goMine">
            <text>⋯</text>
          </view>
          <view v-else class="nav-right" :class="{ dark: navSolid }" @tap="goMySpace">
            <text>我的</text>
          </view>
        </template>
      </gds-navbar>

      <view class="profile" :style="{ paddingTop: appStore.navTotalHeight + 20 + 'px' }">
        <view class="row">
          <image class="avatar" :src="user.avatar" mode="aspectFill" />
          <view class="info">
            <view class="name-row">
              <text class="name">{{ user.nickname }}</text>
              <gds-tag :text="user.levelName || '普通用户'" color="#c8a15a" size="sm" />
              <view v-if="!isOwner" class="follow-btn" :class="{ on: followed }" @tap="toggleFollow">
                {{ followed ? '已关注' : '关注' }}
              </view>
            </view>
            <text class="bio">{{ user.bio || '还没有填写简介' }}</text>
            <text v-if="user.city" class="city">📍 {{ user.city }}</text>
          </view>
        </view>

        <view class="stats">
          <view class="stat">
            <text class="num">{{ user.stats.posts }}</text>
            <text class="lab">帖子</text>
          </view>
          <view class="stat">
            <text class="num">{{ $fmt.formatCount(user.stats.likes) }}</text>
            <text class="lab">获赞</text>
          </view>
          <view class="stat">
            <text class="num">{{ user.stats.favorites }}</text>
            <text class="lab">收藏</text>
          </view>
          <view class="stat">
            <text class="num">{{ user.stats.bookings }}</text>
            <text class="lab">预定</text>
          </view>
        </view>

        <!-- 生成分享海报：把自己的空间做成卡片分享出去 -->
        <view class="space-poster" @tap="showPoster = true">
          <text class="sp-ico">🎨</text>
          <text class="sp-txt">{{ isOwner ? '生成我的空间海报' : '生成 TA 的空间海报' }}</text>
          <text class="sp-arr">›</text>
        </view>
      </view>
    </view>

    <view class="content">
      <!-- 背景音乐卡（仅主人可更换） -->
      <view class="card music-card">
        <view class="card-head">
          <text class="card-title">{{ isOwner ? '我的背景音乐' : (user.nickname + ' 的背景音乐') }}</text>
          <text v-if="isOwner" class="card-more" @tap="chooseMusic">更换</text>
        </view>
        <gds-audio-bar :audio="bgm" :closable="false" />
        <text v-if="isOwner" class="tip">发布帖子时会自动挂载该音乐，也可在发帖时临时更换 · 可在设置中关闭</text>
      </view>

      <!-- 创作 / 互动入口 -->
      <view class="quick">
        <!-- 主人：创作与自我管理 -->
        <template v-if="isOwner">
          <view class="quick-item" @tap="goPostEdit">
            <text class="q-ico">✍️</text>
            <text class="q-name">图文发帖</text>
          </view>
          <view class="quick-item" @tap="editProfile">
            <text class="q-ico">👤</text>
            <text class="q-name">编辑资料</text>
          </view>
          <view class="quick-item" @tap="toast('收藏夹开发中')">
            <text class="q-ico">⭐️</text>
            <text class="q-name">我的收藏</text>
          </view>
          <view class="quick-item" @tap="toast('浏览记录开发中')">
            <text class="q-ico">🕘</text>
            <text class="q-name">浏览记录</text>
          </view>
        </template>
        <!-- 访客：关注 / 私信 / 分享 / 回自己空间 -->
        <template v-else>
          <view class="quick-item" @tap="toggleFollow">
            <text class="q-ico">{{ followed ? '✅' : '➕' }}</text>
            <text class="q-name">{{ followed ? '已关注' : '关注' }}</text>
          </view>
          <view class="quick-item" @tap="toast('私信功能开发中')">
            <text class="q-ico">💬</text>
            <text class="q-name">私信</text>
          </view>
          <button class="quick-item share-btn" open-type="share">
            <text class="q-ico">🔗</text>
            <text class="q-name">分享TA</text>
          </button>
          <view class="quick-item" @tap="goMySpace">
            <text class="q-ico">🏠</text>
            <text class="q-name">我的空间</text>
          </view>
          <view class="quick-item" @tap="openUserReport">
            <text class="q-ico">⚐</text>
            <text class="q-name">举报</text>
          </view>
          <view class="quick-item" @tap="toggleBlock">
            <text class="q-ico">{{ blocked ? '🔓' : '🔒' }}</text>
            <text class="q-name">{{ blocked ? '已屏蔽' : '屏蔽' }}</text>
          </view>
        </template>
      </view>

      <!-- 帖子列表 -->
      <gds-section-title :title="isOwner ? '我的帖子' : (user.nickname + ' 的帖子')" :sub="`共 ${myPosts.length} 篇`" />
      <view v-if="myPosts.length" class="post-list">
        <gds-post-card
          v-for="p in myPosts"
          :key="p.id"
          :post="p"
          mode="list"
          @open="goDetail"
          @like="onLike"
        />
      </view>
      <gds-empty
        v-else
        icon="📝"
        :text="isOwner ? '还没有发布过帖子' : 'TA 还没有发布帖子'"
        :btn-text="isOwner ? '去发第一帖' : ''"
        @action="goPostEdit"
      />
    </view>

    <!-- 发帖悬浮按钮：仅空间主人可见 -->
    <view v-if="isOwner" class="fab" @tap="goPostEdit">
      <text class="plus">＋</text>
    </view>

    <!-- 举报弹层 -->
    <gds-report-sheet
      v-model="reportVisible"
      :target-type="REPORT_TARGET_TYPES.USER"
      :target-id="ownerId"
      :target-user-id="ownerId"
      @submit="onReportSubmit"
    />

    <!-- 分享海报 -->
    <gds-share-poster v-model:show="showPoster" :data="posterData" />
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad, onShow, onPullDownRefresh, onShareAppMessage, onShareTimeline, onPageScroll } from '@dcloudio/uni-app'
import { useAppStore } from '@/store/app'
import { useUserStore } from '@/store/user'
import { getMyPosts, getSpaceOwner, getUserPosts } from '@/api/user'
import { toggleLike as apiToggleLike } from '@/api/post'
import { submitReport, blockUser, unblockUser, getMyBlocks } from '@/api/report'
import { REPORT_TARGET_TYPES } from '@/constants'
import { requireRole } from '@/utils/auth'
import { openTab, consumeTabParam } from '@/utils/tab'
import { pickImages, uploadSingle } from '@/api/upload'

const appStore = useAppStore()
const userStore = useUserStore()

const navSolid = ref(false)
const myPosts = ref([])
const targetUserId = ref(null) // 访客模式：被查看用户 id；自己空间为 null
const owner = ref(null)        // 访客模式下被查看用户的档案
const followed = ref(false)    // 访客关注态（演示）
const blocked = ref(false)     // 是否已屏蔽该空间主人
const reportVisible = ref(false)

// 是否空间主人（自己看自己）
const isOwner = computed(() => {
  const meId = userStore.userInfo && userStore.userInfo.id
  return !targetUserId.value || targetUserId.value === meId
})

// 当前展示的用户档案：主人=当前登录用户，访客=被查看用户
const user = computed(() =>
  isOwner.value
    ? (userStore.userInfo || { nickname: '未登录', stats: {} })
    : (owner.value || { nickname: '加载中…', stats: {} }),
)

// 空间主人 id（用于分享路径）
const ownerId = computed(() =>
  isOwner.value ? (userStore.userInfo && userStore.userInfo.id) : targetUserId.value,
)

/* 分享海报 */
const showPoster = ref(false)
const posterData = computed(() => {
  const u = user.value || {}
  const s = u.stats || {}
  return {
    type: 'post',
    title: `${u.nickname || '耕读社'} 的耕读空间`,
    sub: u.bio || `在耕读社发了 ${s.posts || 0} 篇笔记，收获 ${s.likes || 0} 个赞`,
    cover: u.spaceBg || u.avatar || '',
    tags: [u.city, u.levelName].filter(Boolean),
    qrText: '微信扫一扫 · 逛逛我的空间',
  }
})

// 当前默认背景音乐（后续可存到用户设置）
const bgm = ref({
  id: 'bgm-001',
  name: '溪山行旅',
  artist: '平台曲库',
  url: 'https://music.163.com/song/media/outer/url?id=0.mp3',
  source: 'library',
})

async function loadData() {
  if (isOwner.value) await loadMyPosts()
  else await loadOwnerSpace()
}

async function loadMyPosts() {
  try {
    const list = await getMyPosts()
    myPosts.value = list || []
  } catch (e) {
    console.warn('[gds] 我的帖子加载失败', e)
  }
}

async function loadOwnerSpace() {
  try {
    const [profile, list] = await Promise.all([
      getSpaceOwner(targetUserId.value),
      getUserPosts(targetUserId.value),
    ])
    owner.value = profile || {}
    myPosts.value = list || []
    syncBlockState()
  } catch (e) {
    console.warn('[gds] 访客空间加载失败', e)
  }
}

/** 同步「我是否屏蔽了该空间主人」的状态 */
async function syncBlockState() {
  if (isOwner.value) {
    blocked.value = false
    return
  }
  try {
    const list = await getMyBlocks()
    blocked.value = (list || []).some((b) => b.userId === ownerId.value)
  } catch (e) {
    /* ignore */
  }
}

onLoad((options) => {
  appStore.initSystemInfo()
  targetUserId.value = (options && options.userId) || null
  loadData()
})

onShow(() => {
  if (!userStore.userInfo) userStore.silentLogin()
  // 经 openTab 从 tab 跳转带参（H5 端我的空间是 tab，参数经 storage 中转）
  const p = consumeTabParam('/pages/space/space')
  if (p && p.userId && p.userId !== targetUserId.value) {
    targetUserId.value = p.userId
  }
  loadData()
})

onPullDownRefresh(async () => {
  await loadData()
  uni.stopPullDownRefresh()
})

onPageScroll((e) => {
  navSolid.value = e.scrollTop > 40
})

async function onLike(p) {
  if (!requireRole('interact')) return
  try {
    const res = await apiToggleLike(p.id)
    const target = myPosts.value.find((x) => x.id === p.id)
    if (target) {
      target.liked = res.liked
      target.likes = res.likes
    }
  } catch (e) {
    /* ignore */
  }
}

function toggleFollow() {
  if (isOwner.value) return
  followed.value = !followed.value
  uni.showToast({ title: followed.value ? '已关注' : '已取消关注', icon: 'none' })
}

function openUserReport() {
  if (isOwner.value) return
  if (!requireRole('interact')) return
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

async function toggleBlock() {
  if (isOwner.value) return
  if (!requireRole('interact')) return
  const id = ownerId.value
  if (!id) return
  try {
    if (blocked.value) {
      await unblockUser(id)
      blocked.value = false
      uni.showToast({ title: '已取消屏蔽', icon: 'none' })
    } else {
      await blockUser(id)
      blocked.value = true
      uni.showToast({ title: '已屏蔽，对方内容将不再出现', icon: 'none' })
    }
  } catch (e) {
    uni.showToast({ title: (e && e.message) || '操作失败', icon: 'none' })
  }
}

function chooseMusic() {
  uni.showActionSheet({
    itemList: ['从平台曲库选择', '上传我的音乐', '关闭背景音乐'],
    success: ({ tapIndex }) => {
      if (tapIndex === 0) toast('曲库选择器开发中')
      else if (tapIndex === 1) toast('音乐上传开发中（需先签署版权承诺）')
      else toast('已关闭背景音乐')
    },
  })
}

function editProfile() {
  uni.showModal({
    title: '编辑资料',
    editable: true,
    placeholderText: '输入新的昵称',
    success: async ({ confirm, content }) => {
      if (!confirm || !content) return
      const nickname = content.trim()
      if (!nickname) return
      try {
        // 走持久化链路（云端优先），否则改完重进又变回去
        await (await import('@/api/user')).updateUserProfile({ nickname })
        userStore.patchUser({ nickname })
        uni.showToast({ title: '已更新', icon: 'success' })
      } catch (e) {
        uni.showToast({ title: '保存失败', icon: 'none' })
      }
    },
  })
}

const toast = (t) => uni.showToast({ title: t, icon: 'none' })
const goPostEdit = () => {
  if (!requireRole('post')) return
  uni.navigateTo({ url: '/pages/post-edit/post-edit' })
}
const goDetail = (p) => uni.navigateTo({ url: `/pages/post-detail/post-detail?id=${p.id}` })
const goMine = () => uni.switchTab({ url: '/pages/mine/mine' })
// 访客点击"我的空间"：不带 userId 即回到自己的空间
const goMySpace = () => openTab('/pages/space/space')
const goTab = (url) => uni.switchTab({ url })

async function changeBg() {
  const paths = await pickImages({ count: 1 })
  if (!paths.length) return // 用户取消

  const url = await uploadSingle(paths[0])
  if (!url) return // 上传失败（uploadSingle 内部已提示）

  // 先落云端再更新本地：避免保存失败时「界面已变、实际没存上」的假成功
  try {
    await (await import('@/api/user')).updateUserProfile({ spaceBg: url })
    userStore.patchUser({ spaceBg: url })
    uni.showToast({ title: '背景已更新', icon: 'success' })
  } catch (e) {
    uni.showToast({ title: '保存失败', icon: 'none' })
  }
}

// 分享：路径带 userId，别人点开即进入对应空间（公开）
onShareAppMessage(() => ({
  title: `${user.value.nickname} 的耕读空间`,
  path: `/pages/space/space?userId=${ownerId.value}`,
}))
onShareTimeline(() => ({
  title: `${user.value.nickname} 的耕读空间`,
  query: `userId=${ownerId.value}`,
}))
</script>

<style lang="scss" scoped>
.space {
  padding-bottom: 60rpx;
}

.header {
  position: relative;
  padding-bottom: 30rpx;

  .header-bg {
    position: absolute;
    left: 0;
    top: 0;
    right: 0;
    height: 460rpx;
    background: linear-gradient(160deg, #2e6b4f 0%, #3f7d5d 60%, #5c8f73 100%);
    border-radius: 0 0 40rpx 40rpx;
  }
  .header-tip {
    position: absolute;
    right: 24rpx;
    bottom: 16rpx;
    font-size: 20rpx;
    color: rgba(255, 255, 255, 0.78);
    background: rgba(0, 0, 0, 0.25);
    padding: 6rpx 16rpx;
    border-radius: 999rpx;
  }
}

.space-poster {
  display: flex;
  align-items: center;
  gap: 14rpx;
  margin-top: 28rpx;
  padding: 22rpx 26rpx;
  border-radius: 16rpx;
  background: rgba(255, 255, 255, 0.92);

  .sp-ico {
    font-size: 32rpx;
  }
  .sp-txt {
    flex: 1;
    font-size: 26rpx;
    color: $gds-text;
  }
  .sp-arr {
    font-size: 30rpx;
    color: $gds-text-light;
  }
}

.nav-title {
  text {
    font-size: 32rpx;
    font-weight: 600;
    color: #fff;
  }
}

.nav-right {
  font-size: 40rpx;
  color: #fff;
  line-height: 1;
  padding: 0 8rpx;

  &.dark {
    color: $gds-text;
  }
}

.profile {
  position: relative;
  z-index: 2;
  padding-left: 32rpx;
  padding-right: 32rpx;

  .row {
    display: flex;
    align-items: center;
  }

  .avatar {
    width: 132rpx;
    height: 132rpx;
    border-radius: 50%;
    border: 4rpx solid rgba(255, 255, 255, 0.6);
    flex-shrink: 0;
  }

  .info {
    flex: 1;
    margin-left: 24rpx;
    overflow: hidden;

    .name-row {
      display: flex;
      align-items: center;
      gap: 14rpx;

      .name {
        font-size: 38rpx;
        font-weight: 700;
        color: #fff;
      }

      .follow-btn {
        margin-left: auto;
        font-size: 22rpx;
        color: #fff;
        background: rgba(255, 255, 255, 0.22);
        border: 1rpx solid rgba(255, 255, 255, 0.5);
        padding: 6rpx 20rpx;
        border-radius: 999rpx;

        &.on {
          background: rgba(255, 255, 255, 0.1);
          color: rgba(255, 255, 255, 0.75);
        }
      }
    }

    .bio {
      display: block;
      font-size: 23rpx;
      color: rgba(255, 255, 255, 0.85);
      line-height: 1.5;
      margin-top: 10rpx;
    }

    .city {
      display: block;
      font-size: 21rpx;
      color: rgba(255, 255, 255, 0.7);
      margin-top: 6rpx;
    }
  }

  .stats {
    display: flex;
    margin-top: 34rpx;
    padding: 24rpx 0;
    background-color: rgba(255, 255, 255, 0.16);
    border-radius: 20rpx;

    .stat {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;

      .num {
        font-size: 34rpx;
        font-weight: 700;
        color: #fff;
      }

      .lab {
        font-size: 21rpx;
        color: rgba(255, 255, 255, 0.8);
        margin-top: 6rpx;
      }
    }
  }
}

.content {
  padding: 0 28rpx;
}

.card {
  background-color: $gds-card;
  border-radius: $gds-radius;
  padding: 26rpx;
  margin-bottom: 24rpx;
  box-shadow: $gds-shadow;

  .card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 20rpx;

    .card-title {
      font-size: 30rpx;
      font-weight: 600;
      color: $gds-text;
    }

    .card-more {
      font-size: 24rpx;
      color: $gds-primary;
    }
  }
}

.music-card {
  margin-top: -40rpx;
  position: relative;
  z-index: 3;

  .tip {
    display: block;
    font-size: 21rpx;
    color: $gds-text-light;
    line-height: 1.6;
    margin-top: 18rpx;
  }
}

.quick {
  display: flex;
  background-color: $gds-card;
  border-radius: $gds-radius;
  padding: 28rpx 0;
  margin-bottom: 8rpx;
  box-shadow: $gds-shadow;

  .quick-item {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;

    .q-ico {
      font-size: 44rpx;
      margin-bottom: 12rpx;
    }

    .q-name {
      font-size: 22rpx;
      color: $gds-text-light;
    }
  }

  // 分享按钮（open-type=share）去默认样式
  .share-btn {
    background: transparent;
    line-height: normal;
    padding: 0;
    margin: 0;
    font-size: inherit;
    color: inherit;

    &::after {
      border: none;
    }
  }
}

.post-list {
  :deep(.gds-post-card) {
    margin-bottom: 20rpx;
  }
}

.fab {
  position: fixed;
  right: 36rpx;
  bottom: 60rpx;
  width: 104rpx;
  height: 104rpx;
  border-radius: 50%;
  background: linear-gradient(135deg, #2e6b4f, #3f7d5d);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 10rpx 30rpx rgba(46, 107, 79, 0.35);
  z-index: 50;

  .plus {
    color: #fff;
    font-size: 56rpx;
    line-height: 1;
  }

  &:active {
    transform: scale(0.94);
  }
}
</style>
