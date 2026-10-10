<template>
  <view class="gds-page space">
    <!-- 顶部背景 + 个人信息 -->
    <view class="header">
      <!-- 顶部背景：优先用户自定义 spaceBg（未设置时用渐变 fallback） -->
      <view class="header-bg" :style="user.spaceBg ? `background-image: url('${user.spaceBg}'); background-size: cover; background-position: center;` : ''" @tap="changeBg">
        <view v-if="!user.spaceBg" class="header-tip">📷 点击上传个人空间背景</view>
      </view>
      <gds-navbar fixed :solid="navSolid" :title="navSolid ? '我的空间' : ''">
        <view v-if="!navSolid" class="nav-title">
          <text>我的空间</text>
        </view>
        <template #right>
          <view class="nav-right" :class="{ dark: navSolid }" @tap="goMine">
            <text>⋯</text>
          </view>
        </template>
      </gds-navbar>

      <view class="profile" :style="{ paddingTop: appStore.navTotalHeight + 20 + 'px' }">
        <view class="row">
          <image class="avatar" :src="user.avatar" mode="aspectFill" @tap="editProfile" />
          <view class="info">
            <view class="name-row">
              <text class="name">{{ user.nickname }}</text>
              <gds-tag :text="user.levelName || '普通用户'" color="#c8a15a" size="sm" />
            </view>
            <text class="bio">{{ user.bio || '还没有填写简介' }}</text>
          </view>
        </view>

        <view class="stats">
          <view class="stat" @tap="goTab('/pages/space/space')">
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
      </view>
    </view>

    <view class="content">
      <!-- 背景音乐卡 -->
      <view class="card music-card">
        <view class="card-head">
          <text class="card-title">我的背景音乐</text>
          <text class="card-more" @tap="chooseMusic">更换</text>
        </view>
        <gds-audio-bar :audio="bgm" :closable="false" />
        <text class="tip">发布帖子时会自动挂载该音乐，也可在发帖时临时更换 · 可在设置中关闭</text>
      </view>

      <!-- 创作入口 -->
      <view class="quick">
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
      </view>

      <!-- 我的帖子 -->
      <gds-section-title title="我的帖子" :sub="`共 ${myPosts.length} 篇`" />
      <view v-if="myPosts.length" class="post-list">
        <gds-post-card
          v-for="p in myPosts"
          :key="p.id"
          :post="p"
          mode="list"
          @tap="goDetail"
          @like="onLike"
        />
      </view>
      <gds-empty v-else icon="📝" text="还没有发布过帖子" btn-text="去发第一帖" @action="goPostEdit" />
    </view>

    <!-- 发帖悬浮按钮 -->
    <view class="fab" @tap="goPostEdit">
      <text class="plus">＋</text>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad, onShow, onPullDownRefresh, onShareAppMessage, onPageScroll } from '@dcloudio/uni-app'
import { useAppStore } from '@/store/app'
import { useUserStore } from '@/store/user'
import { getMyPosts } from '@/api/user'
import { toggleLike as apiToggleLike } from '@/api/post'
import { requireRole } from '@/utils/auth'

const appStore = useAppStore()
const userStore = useUserStore()

const navSolid = ref(false)
const myPosts = ref([])

const user = computed(() => userStore.userInfo || { nickname: '未登录', stats: {} })

// 当前默认背景音乐（后续可存到用户设置）
const bgm = ref({
  id: 'bgm-001',
  name: '溪山行旅',
  artist: '平台曲库',
  url: 'https://music.163.com/song/media/outer/url?id=0.mp3',
  source: 'library',
})

async function loadMyPosts() {
  try {
    const list = await getMyPosts()
    myPosts.value = list || []
  } catch (e) {
    console.warn('[gds] 我的帖子加载失败', e)
  }
}

onLoad(() => {
  appStore.initSystemInfo()
})

onShow(() => {
  loadMyPosts()
})

onPullDownRefresh(async () => {
  await loadMyPosts()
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
    success: ({ confirm, content }) => {
      if (confirm && content) {
        userStore.patchUser({ nickname: content.trim() })
        uni.showToast({ title: '已更新', icon: 'success' })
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
const goTab = (url) => uni.switchTab({ url })

function changeBg() {
  // #ifdef MP-WEIXIN
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    success: async (res) => {
      const path = res.tempFilePaths[0]
      // mock 阶段直接更新 userInfo.spaceBg；后端图床就绪后改 wx.uploadFile
      userStore.patchUser({ spaceBg: path })
      try {
        await (await import('@/api/user')).updateUserProfile({ spaceBg: path })
        uni.showToast({ title: '背景已更新', icon: 'success' })
      } catch (e) {
        uni.showToast({ title: '保存失败', icon: 'none' })
      }
    },
  })
  // #endif
  // #ifdef H5
  uni.showToast({ title: 'H5 暂未支持', icon: 'none' })
  // #endif
}

onShareAppMessage(() => ({
  title: `${user.value.nickname} 的耕读空间`,
  path: '/pages/index/index',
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
    }

    .bio {
      display: block;
      font-size: 23rpx;
      color: rgba(255, 255, 255, 0.85);
      line-height: 1.5;
      margin-top: 10rpx;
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
