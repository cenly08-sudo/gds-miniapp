<template>
  <view class="gds-page">
    <view class="head">
      <text class="h-title">个人信息</text>
      <text class="h-sub">登录后所有资料仅自己和平台管理员可见</text>
    </view>

    <!-- 个人空间背景（这里放最顶部，进入「我的空间」第一眼看见） -->
    <view class="block">
      <view class="b-title">个人空间背景</view>
      <view class="bg-row">
        <view class="bg-preview" :style="form.spaceBg ? `background-image: url('${form.spaceBg}')` : ''">
          <text v-if="!form.spaceBg" class="bg-tip">未设置 · 将使用米色 fallback</text>
        </view>
        <view class="bg-actions">
          <view class="btn ghost" @tap="chooseBg">📷 选图</view>
          <view class="btn ghost" @tap="clearBg" v-if="form.spaceBg">🗑️ 清除</view>
        </view>
      </view>
      <text class="b-note">说明：{{ uploadEnabled ? '已接入对象存储直传，上传后自动返回 CDN 地址' : '演示模式（USE_UPLOAD=false）：仅本地预览；配好 COS 后打开 src/env.js 的 USE_UPLOAD 即走真上传' }}</text>
    </view>

    <!-- 基础资料 -->
    <view class="block">
      <view class="b-title">基础资料</view>
      <view class="row">
        <text class="k">登录账号</text>
        <text class="v readonly">{{ form.username || '—' }}</text>
      </view>
      <view class="row">
        <text class="k">昵称</text>
        <input class="v inp" v-model="form.nickname" maxlength="20" placeholder="昵称" />
      </view>
      <view class="row">
        <text class="k">性别</text>
        <picker class="v inp" :value="form.gender" :range="[0, 1, 2]" @change="onGenderChange">
          {{ genderLabel }}
        </picker>
      </view>
      <view class="row">
        <text class="k">所在城市</text>
        <input class="v inp" v-model="form.city" maxlength="20" placeholder="如：广东·广州" />
      </view>
    </view>

    <!-- 头像 -->
    <view class="block">
      <view class="b-title">头像</view>
      <view class="avatar-row">
        <image class="avatar" :src="form.avatar" mode="aspectFill" />
        <view class="avatar-actions">
          <view class="btn ghost" @tap="chooseAvatar">📷 选图</view>
          <view class="btn ghost" @tap="resetAvatar" v-if="!isDefaultAvatar">↺ 默认</view>
        </view>
      </view>
    </view>

    <!-- 简介 -->
    <view class="block">
      <view class="b-title">账号简介</view>
      <textarea
        class="bio"
        v-model="form.bio"
        maxlength="200"
        placeholder="向同路人介绍一下你自己…"
      />
      <text class="bio-count">{{ (form.bio || '').length }} / 200</text>
    </view>

    <view class="footbar">
      <view class="btn plain" @tap="reset">还原</view>
      <view class="btn main" :class="{ disabled: !dirty || saving }" @tap="save">
        {{ saving ? '保存中…' : '保存修改' }}
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/user'
import { updateUserProfile } from '@/api/user'
import { pickImages, uploadSingle, uploadEnabled } from '@/api/upload'
import { checkText } from '@/utils/security'
import { auditProfile } from '@/api/security'

const userStore = useUserStore()
const original = ref({})
const form = ref({})
const saving = ref(false)

const DEFAULT_AVATAR = '/static/mock/ph-01.jpg'
const isDefaultAvatar = computed(() => (form.value.avatar || '') === DEFAULT_AVATAR)
const dirty = computed(() => JSON.stringify(original.value) !== JSON.stringify(form.value))
const genderLabel = computed(() => ['保密', '男', '女'][form.value.gender] || '保密')

onShow(() => {
  if (!userStore.userInfo) userStore.silentLogin()
})
onMounted(() => {
  const u = { ...(userStore.userInfo || {}) }
  original.value = u
  form.value = { ...u }
})

function onGenderChange(e) {
  form.value.gender = Number(e.detail.value)
}

async function chooseAvatar() {
  const paths = await pickImages({ count: 1 })
  if (!paths.length) return
  const url = await uploadSingle(paths[0])
  if (!url) return
  form.value.avatar = url
  uni.showToast({ title: '头像已更新', icon: 'none' })
}

function resetAvatar() {
  form.value.avatar = DEFAULT_AVATAR
}

async function chooseBg() {
  const paths = await pickImages({ count: 1 })
  if (!paths.length) return
  const url = await uploadSingle(paths[0])
  if (!url) return
  form.value.spaceBg = url
  uni.showToast({ title: '背景已更新', icon: 'none' })
}

function clearBg() {
  form.value.spaceBg = ''
}

function reset() {
  form.value = { ...original.value }
}

async function save() {
  if (!dirty.value || saving.value) return
  saving.value = true
  try {
    // 内容安全校验：昵称/简介会在空间页公开展示
    const sec = await checkText(`${form.value.nickname || ''}\n${form.value.bio || ''}`)
    if (!sec.pass) {
      uni.showToast({ title: sec.reason || '内容不合规', icon: 'none' })
      return
    }
    const saved = await updateUserProfile({
      nickname: form.value.nickname,
      avatar: form.value.avatar,
      bio: form.value.bio,
      gender: form.value.gender,
      city: form.value.city,
      spaceBg: form.value.spaceBg,
    })
    original.value = { ...form.value }
    // 同步 pinia，保证返回「我的 / 空间」立即看到新资料
    // 只回填资料字段：role / wallet / shopStatus 由登录态决定，不接受客户端回写
    userStore.patchUser({
      nickname: (saved && saved.nickname) || form.value.nickname,
      avatar: (saved && saved.avatar) || form.value.avatar,
      bio: (saved && saved.bio) || form.value.bio,
      gender: saved && saved.gender !== undefined ? saved.gender : form.value.gender,
      city: (saved && saved.city) || form.value.city,
      spaceBg: (saved && saved.spaceBg) || form.value.spaceBg,
    })
    // 头像/空间背景图送审：故意不 await，异步回调，不阻断保存
    const uid = (userStore.userInfo && (userStore.userInfo.openid || userStore.userInfo.id)) || ''
    if (uid) auditProfile(uid, { avatar: form.value.avatar, spaceBg: form.value.spaceBg })
    uni.showToast({ title: '已保存', icon: 'success' })
    setTimeout(() => uni.navigateBack(), 600)
  } catch (e) {
    uni.showToast({ title: '保存失败', icon: 'none' })
  } finally {
    saving.value = false
  }
}
</script>

<style lang="scss" scoped>
.gds-page {
  min-height: 100vh;
  padding: 30rpx 28rpx 200rpx;
  background: $gds-bg;
}

.head {
  padding: 20rpx 4rpx 30rpx;
  .h-title { font-size: 38rpx; font-weight: 700; color: $gds-text; }
  .h-sub { font-size: 22rpx; color: $gds-text-light; margin-top: 8rpx; display: block; }
}

.block {
  background: #fff;
  border-radius: 20rpx;
  padding: 28rpx 24rpx;
  margin-bottom: 24rpx;
}
.b-title {
  font-size: 28rpx;
  font-weight: 600;
  color: $gds-text;
  margin-bottom: 20rpx;
}
.b-note {
  display: block;
  font-size: 20rpx;
  color: $gds-text-light;
  margin-top: 14rpx;
}

.bg-row {
  display: flex;
  gap: 20rpx;
  align-items: stretch;
}
.bg-preview {
  flex: 1;
  height: 200rpx;
  border-radius: 16rpx;
  background: #f3efe5;
  background-size: cover;
  background-position: center;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2rpx dashed #d8d2c2;
  .bg-tip { font-size: 22rpx; color: $gds-text-light; }
}
.bg-actions {
  display: flex;
  flex-direction: column;
  gap: 14rpx;
  justify-content: center;
}

.row {
  display: flex;
  align-items: center;
  padding: 20rpx 0;
  border-bottom: 1rpx solid $gds-border;
  &:last-child { border-bottom: none; }
  .k { width: 160rpx; font-size: 26rpx; color: $gds-text-light; }
  .v { flex: 1; font-size: 26rpx; color: $gds-text; }
  .v.readonly { color: $gds-text-light; }
  .v.inp { text-align: right; }
  .inp { color: $gds-text; }
}

.avatar-row {
  display: flex;
  align-items: center;
  gap: 24rpx;
  .avatar {
    width: 120rpx;
    height: 120rpx;
    border-radius: 50%;
    background: $gds-bg;
  }
  .avatar-actions {
    display: flex;
    flex-direction: column;
    gap: 14rpx;
  }
}

.bio {
  width: 100%;
  height: 200rpx;
  font-size: 26rpx;
  color: $gds-text;
  background: $gds-bg;
  border-radius: 12rpx;
  padding: 20rpx;
  box-sizing: border-box;
}
.bio-count {
  display: block;
  text-align: right;
  font-size: 20rpx;
  color: $gds-text-light;
  margin-top: 6rpx;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 24rpx;
  padding: 14rpx 28rpx;
  border-radius: 999rpx;
  &.ghost { background: $gds-bg; color: $gds-text-light; }
  &.plain { background: $gds-bg; color: $gds-text-light; flex: 1; }
  &.main {
    flex: 2;
    background: $gds-primary;
    color: #fff;
    font-weight: 600;
    margin-left: 20rpx;
    &.disabled { background: #cfcfcf; }
  }
}

.footbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 20rpx 28rpx calc(20rpx + env(safe-area-inset-bottom));
  background: #fff;
  border-top: 1rpx solid $gds-border;
  display: flex;
  align-items: center;
}
</style>
