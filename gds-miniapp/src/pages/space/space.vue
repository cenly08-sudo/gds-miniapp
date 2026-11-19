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

      <!-- 曲库选择面板 -->
      <view v-if="showMusicLib" class="modal-mask" @tap="showMusicLib = false">
        <view class="music-sheet" @tap.stop>
          <view class="ms-hd">
            <text class="ms-title">选择背景音乐</text>
            <text class="ms-close" @tap="showMusicLib = false">✕</text>
          </view>
          <scroll-view class="ms-body" scroll-y>
            <view v-for="g in MUSIC_LIBRARY" :key="g.group" class="ms-group">
              <text class="ms-group-name">{{ g.group }}</text>
              <view
                v-for="t in g.tracks"
                :key="t.id"
                class="ms-track"
                :class="{ on: bgm && bgm.id === t.id }"
                @tap="pickTrack(t)"
              >
                <view class="ms-t-info">
                  <text class="ms-t-name">{{ t.name }}</text>
                  <text class="ms-t-artist">{{ t.artist }}</text>
                  <text v-if="t.licensed" class="ms-t-license">已授权</text>
                </view>
                <text class="ms-t-mark">{{ bgm && bgm.id === t.id ? '使用中' : '›' }}</text>
              </view>
            </view>
            <view class="ms-foot">
              <text class="ms-add" @tap="addCustomMusic">＋ 添加我的音乐（外链）</text>
            </view>
          </scroll-view>
        </view>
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
          <view class="quick-item" @tap="goFavorite">
            <text class="q-ico">⭐️</text>
            <text class="q-name">我的收藏</text>
          </view>
          <view class="quick-item" @tap="goHistory">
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
          <view class="quick-item" @tap="goMessage">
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
import { DEFAULT_BGM, MUSIC_LIBRARY, MUSIC_COPYRIGHT_NOTICE, isValidMusicUrl, resolveMusic } from '@/constants/music'
import { requireRole } from '@/utils/auth'
import { openTab, consumeTabParam } from '@/utils/tab'
import { getStorage, setStorage } from '@/utils/storage'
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
// 背景音乐：跟随用户在个人空间里选的那首（持久化在 storage，见 chooseMusic）
const bgm = ref({ ...DEFAULT_BGM })
const showMusicLib = ref(false)

async function loadData() {
  restoreMusic()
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
  // 诊断埋点：确认页面是否真的被打开（定位「点击没反应」用，排查完可删）
  console.log('[gds] space onLoad', options || {})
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

/**
 * 背景音乐选择
 *
 * 三条路：平台曲库 / 自选外链 / 关闭。
 * 「上传我的音乐」改成外链是因为：音频上传要对象存储 + 转码 + 版权审核三重成本，
 * 一期让用户填已授权音乐的直链即可满足需求，成本几乎为零。
 */
function chooseMusic() {
  uni.showActionSheet({
    itemList: ['从平台曲库选择', '添加我的音乐（外链）', '关闭背景音乐'],
    success: ({ tapIndex }) => {
      if (tapIndex === 0) showMusicLib.value = true
      else if (tapIndex === 1) addCustomMusic()
      else clearMusic()
    },
  })
}

/* ---- 背景音乐持久化 ---- */
const BGM_KEY = 'spaceBgm'

function restoreMusic() {
  const saved = getStorage(BGM_KEY, null)
  if (!saved) {
    bgm.value = { ...DEFAULT_BGM }
    return
  }
  bgm.value = resolveMusic(saved) || { id: '', url: '', source: 'none' }
  // 更新本机旧曲库缓存，下次进入不再拿到占位链接。
  if (JSON.stringify(saved) !== JSON.stringify(bgm.value)) setStorage(BGM_KEY, bgm.value)
}

function saveMusic(next) {
  bgm.value = next
  setStorage(BGM_KEY, next)
}

function pickTrack(t) {
  if (bgm.value && bgm.value.id === t.id) {
    showMusicLib.value = false
    return
  }
  saveMusic({ ...t, source: 'library' })
  showMusicLib.value = false
  toast(`已设为《${t.name}》`)
}

function addCustomMusic() {
  uni.showModal({
    title: '版权承诺',
    content: MUSIC_COPYRIGHT_NOTICE,
    confirmText: '已确认，继续',
    cancelText: '再想想',
    success: ({ confirm }) => {
      if (!confirm) return
      uni.showModal({
        title: '填写音乐直链',
        content: '粘贴已获授权的音频文件地址（mp3 / m4a / aac 等）',
        editable: true,
        placeholderText: 'https://…/xxx.mp3',
        success: async (r) => {
          if (!r.confirm) return
          const url = String(r.content || '').trim()
          if (!isValidMusicUrl(url)) {
            toast('请填写 http(s) 开头的音频地址')
            return
          }
          const nameRes = await new Promise((resolve) =>
            uni.showModal({
              title: '给这首音乐起个名字',
              editable: true,
              placeholderText: '例如：山居即事',
              success: resolve,
              fail: () => resolve({}),
            }),
          )
          if (!nameRes.confirm) return
          saveMusic({
            id: 'm-my-' + Date.now(),
            name: (String(nameRes.content || '').trim() || '我的音乐').slice(0, 20),
            artist: '我上传的音乐',
            url,
            source: 'custom',
          })
          toast('已添加为背景音乐')
        },
      })
    },
  })
}

function clearMusic() {
  saveMusic({ id: '', name: '', artist: '', url: '', source: 'none' })
  toast('已关闭背景音乐')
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
const goFavorite = () => uni.navigateTo({ url: '/pages/favorite/favorite' })
const goHistory = () => uni.navigateTo({ url: '/pages/history/history' })
const goMessage = () => uni.navigateTo({ url: '/pages/message/message' })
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

/* ---- 曲库选择面板 ---- */
.modal-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 100;
  display: flex;
  align-items: flex-end;
}

.music-sheet {
  width: 100%;
  max-height: 74vh;
  background: #fff;
  border-radius: 32rpx 32rpx 0 0;
  display: flex;
  flex-direction: column;

  .ms-hd {
    position: relative;
    padding: 32rpx 0 24rpx;
    text-align: center;
    border-bottom: 2rpx solid $gds-border;
  }

  .ms-title {
    font-size: 30rpx;
    font-weight: 600;
    color: $gds-text;
  }

  .ms-close {
    position: absolute;
    right: 32rpx;
    top: 30rpx;
    font-size: 30rpx;
    color: $gds-text-light;
  }

  .ms-body {
    flex: 1;
    padding: 12rpx 32rpx 0;
  }

  .ms-group {
    padding: 20rpx 0 8rpx;
  }

  .ms-group-name {
    display: block;
    font-size: 23rpx;
    color: $gds-text-light;
    margin-bottom: 12rpx;
  }

  .ms-track {
    display: flex;
    align-items: center;
    padding: 24rpx 24rpx;
    margin-bottom: 12rpx;
    background: #f8f7f3;
    border-radius: 18rpx;

    &.on {
      background: $gds-primary-light;
    }
  }

  .ms-t-info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4rpx;
  }

  .ms-t-name {
    font-size: 28rpx;
    color: $gds-text;
  }

  .ms-t-artist {
    font-size: 22rpx;
    color: $gds-text-sub;
  }

  .ms-t-license {
    align-self: flex-start;
    font-size: 19rpx;
    color: #2e6b4f;
    background: #eaf3ee;
    border-radius: 999rpx;
    padding: 3rpx 10rpx;
  }

  .ms-t-mark {
    flex-shrink: 0;
    margin-left: 16rpx;
    font-size: 24rpx;
    color: $gds-primary;
  }

  .ms-foot {
    padding: 20rpx 0 48rpx;
  }

  .ms-add {
    display: block;
    padding: 22rpx 0;
    text-align: center;
    font-size: 26rpx;
    color: $gds-primary;
    border: 2rpx dashed $gds-primary-soft;
    border-radius: 18rpx;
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
