<template>
  <view class="gds-page edit">
    <view class="content">
      <!-- 标题 -->
      <view class="field">
        <input
          v-model="form.title"
          class="title-input"
          type="text"
          maxlength="30"
          placeholder="起个标题（30 字以内）"
          placeholder-class="ph"
        />
        <text class="counter">{{ form.title.length }}/30</text>
      </view>

      <!-- 正文 -->
      <view class="field">
        <textarea
          v-model="form.content"
          class="text-area"
          maxlength="1000"
          placeholder="记录你的田园、耕读、劳动、健康或食安日常…"
          placeholder-class="ph"
          :auto-height="true"
          :show-confirm-bar="false"
          :disable-default-padding="true"
          :adjust-position="true"
        />
        <text class="counter">{{ form.content.length }}/1000</text>
      </view>

      <!-- 图片 -->
      <view class="block">
        <view class="block-head">
          <text class="block-title">图片</text>
          <text class="block-sub">最多 9 张，第一张为封面</text>
        </view>
        <gds-image-uploader v-model:list="form.images" :max="9" />
      </view>

      <!-- 主题 -->
      <view class="block">
        <view class="block-head">
          <text class="block-title">主题</text>
          <text class="block-sub">引导选择，可跳过</text>
        </view>
        <view class="topics">
          <view
            v-for="t in TOPICS"
            :key="t.key"
            class="topic"
            :class="{ active: form.topicKey === t.key }"
            :style="form.topicKey === t.key ? { backgroundColor: t.color, borderColor: t.color } : {}"
            @tap="form.topicKey = form.topicKey === t.key ? '' : t.key"
          >
            <text class="t-name">{{ t.name }}</text>
            <text class="t-desc">{{ t.desc }}</text>
          </view>
        </view>
      </view>

      <!-- 背景音乐 -->
      <view class="block">
        <view class="block-head">
          <text class="block-title">背景音乐</text>
          <text class="block-sub">发布后帖子默认轮播</text>
        </view>
        <view class="seg">
          <view
            v-for="s in musicSources"
            :key="s.key"
            class="seg-item"
            :class="{ active: musicSource === s.key }"
            @tap="switchMusicSource(s.key)"
          >
            {{ s.name }}
          </view>
        </view>

        <!-- 曲库 -->
        <view v-if="musicSource === 'library'" class="bgm-list">
          <view
            v-for="m in bgmLibrary"
            :key="m.id"
            class="bgm"
            :class="{ active: form.audio && form.audio.id === m.id }"
            @tap="pickBgm(m)"
          >
            <text class="b-name">{{ m.name }}</text>
            <text class="b-artist">{{ m.artist }}</text>
            <text v-if="m.licensed" class="b-licensed">已授权</text>
            <text class="b-check">{{ form.audio && form.audio.id === m.id ? '✓' : '' }}</text>
          </view>
        </view>

        <!-- 上传 -->
        <view v-else-if="musicSource === 'upload'" class="upload-music">
          <view class="up-btn" @tap="pickUploadMusic">
            <text class="up-ico">🎵</text>
            <text class="up-txt">{{ form.audio && form.audio.source !== 'library' ? form.audio.name : '选择本地音频文件' }}</text>
          </view>
          <label class="promise">
            <checkbox :checked="copyrightPromise" color="#2e6b4f" @tap="copyrightPromise = !copyrightPromise" />
            <text class="p-txt">
              我承诺所上传音乐为<text class="hl">本人原创</text>或<text class="hl">已获得合法授权</text>，并愿意承担由此产生的版权责任
            </text>
          </label>
        </view>

        <!-- 关闭 -->
        <view v-else class="no-music">
          <text>已关闭背景音乐，帖子将静音展示</text>
        </view>

        <!-- 预览 -->
        <view v-if="form.audio" class="preview">
          <gds-audio-bar :audio="form.audio" compact />
        </view>
      </view>

      <!-- 挂载关联 -->
      <view class="block">
        <view class="block-head">
          <text class="block-title">挂载链接</text>
          <text class="block-sub">关联本站商品或院子</text>
        </view>
        <view class="links">
          <view class="link" :class="{ active: !!form.linkedGoods }" @tap="pickGoods">
            <text class="l-ico">🌾</text>
            <view class="l-txt">
              <text class="l-name">{{ form.linkedGoods ? form.linkedGoods.name : '挂载商品' }}</text>
              <text class="l-sub">{{ form.linkedGoods ? '点击更换或移除' : '从健康食材中选择' }}</text>
            </view>
            <text v-if="form.linkedGoods" class="l-del" @tap.stop="form.linkedGoods = null">✕</text>
          </view>

          <view class="link" :class="{ active: !!form.linkedYard }" @tap="pickYard">
            <text class="l-ico">🏡</text>
            <view class="l-txt">
              <text class="l-name">{{ form.linkedYard ? form.linkedYard.name : '挂载院子' }}</text>
              <text class="l-sub">{{ form.linkedYard ? '点击更换或移除' : '从耕读小院中选择' }}</text>
            </view>
            <text v-if="form.linkedYard" class="l-del" @tap.stop="form.linkedYard = null">✕</text>
          </view>
        </view>
      </view>

      <view class="draft-tip">
        <text>{{ draftTip }}</text>
      </view>
    </view>

    <!-- 底部操作 -->
    <view class="footer gds-safe-bottom">
      <view class="btn-plain" @tap="saveDraft">存草稿</view>
      <view class="btn-main" :class="{ disabled: !canPublish }" @tap="publish">{{ isEditMode ? '保存修改' : '发布' }}</view>
    </view>

    <!-- 回首页 -->
    <view class="home-fab" @tap="goHome">🏠</view>
  </view>
</template>

<script setup>
import { ref, reactive, computed, watch } from 'vue'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import { createPost, updatePost, getPostDetail } from '@/api/post'
import { getFoods } from '@/api/food'
import { getYards } from '@/api/yard'
import { TOPICS } from '@/constants'
import { MUSIC_TRACKS, DEFAULT_BGM, resolveMusic } from '@/constants/music'
import { getDraft, setDraft, clearDraft, saveDraftToBox, getDraftById, removeDraftFromBox } from '@/utils/storage'
import { requireRole } from '@/utils/auth'
import { checkText } from '@/utils/security'
import { auditPost } from '@/api/security'
import { pickAndUploadAudio } from '@/api/upload'
import { isLocalMediaUrl } from '@/utils/upload'
import { USE_UPLOAD } from '@/env'
import { track } from '@/utils/track'

const musicSources = [
  { key: 'library', name: '平台曲库' },
  { key: 'upload', name: '上传音乐' },
  { key: 'off', name: '不使用' },
]

const bgmLibrary = MUSIC_TRACKS

const form = reactive({
  title: '',
  content: '',
  images: [],
  topicKey: 'tianyuan',
  audio: { ...DEFAULT_BGM },
  linkedGoods: null,
  linkedYard: null,
})

const musicSource = ref('library')
const copyrightPromise = ref(false)
const draftTip = ref('')
const editingDraftId = ref('') // 正在编辑的草稿箱条目 id
/** 正在编辑的已发布帖子 id（后台「编辑」进来时带上 ?postId=） */
const editingPostId = ref('')
const publishing = ref(false)
const isEditMode = computed(() => !!editingPostId.value)
let goodsPool = []
let yardsPool = []

/** 草稿快照（用于写入草稿箱） */
function draftPayload() {
  return {
    title: form.title,
    content: form.content,
    images: [...form.images],
    topicKey: form.topicKey,
    audio: form.audio,
    linkedGoods: form.linkedGoods,
    linkedYard: form.linkedYard,
  }
}

const canPublish = computed(() => form.title.trim().length > 0 || form.content.trim().length > 0)

onLoad(async (options = {}) => {
  if (!requireRole('post')) {
    uni.showToast({ title: '无发帖权限', icon: 'none' })
    setTimeout(() => uni.navigateBack(), 800)
    return
  }
  // 三种进入方式互斥：① 编辑已发布帖子 ② 续写草稿箱某条 ③ 恢复上次未发布草稿
  if (options.postId) {
    editingPostId.value = options.postId
    uni.setNavigationBarTitle({ title: '编辑帖子' })
    try {
      const p = await getPostDetail(options.postId)
      if (!p) {
        uni.showToast({ title: '帖子不存在', icon: 'none' })
        setTimeout(() => uni.navigateBack(), 800)
        return
      }
      Object.assign(form, {
        title: p.title || '',
        content: p.content || '',
        images: p.images || [],
        topicKey: p.topicKey || 'tianyuan',
        audio: p.audio || null,
        linkedGoods: p.linkedGoods || null,
        linkedYard: p.linkedYard || null,
      })
      musicSource.value = p.audio ? (p.audio.source === 'upload' ? 'upload' : 'library') : 'off'
      draftTip.value = '正在编辑已发布的帖子'
    } catch (e) {
      uni.showToast({ title: '加载失败', icon: 'none' })
      setTimeout(() => uni.navigateBack(), 800)
      return
    }
  } else if (options.draftId) {
    const d = getDraftById(options.draftId)
    if (d) {
      Object.assign(form, d)
      editingDraftId.value = d.id
      draftTip.value = '正在编辑草稿'
    }
  } else {
    const draft = getDraft()
    if (draft) {
      Object.assign(form, draft)
      draftTip.value = '已恢复上次未发布的草稿'
    }
  }
  // 恢复草稿/旧帖子时同步音源与选项，避免旧音源继续播放或关闭状态丢失。
  form.audio = resolveMusic(form.audio)
  musicSource.value = !form.audio ? 'off' : form.audio.source === 'library' ? 'library' : 'upload'
  // 预取可挂载的商品与院子
  try {
    const [f, y] = await Promise.all([getFoods({ pageSize: 20 }), getYards({ pageSize: 20 })])
    goodsPool = f.list || []
    yardsPool = y.list || []
  } catch (e) {
    console.warn('[gds] 挂载数据预取失败', e)
  }
})

// 自动存草稿（节流）：单草稿 + 草稿箱双写
let draftTimer = null
watch(
  () => [form.title, form.content, form.images.length, form.topicKey, form.audio && form.audio.url],
  () => {
    clearTimeout(draftTimer)
    draftTimer = setTimeout(() => {
      // 编辑已发布帖子时不写草稿箱 —— 原稿还在，再存一份会造成「两个版本打架」
      if (isEditMode.value) {
        draftTip.value = '修改尚未保存 · ' + new Date().toLocaleTimeString('zh-CN', { hour12: false })
        return
      }
      setDraft({ ...form })
      // 有内容才进草稿箱，避免空草稿堆积
      if (form.title.trim() || form.content.trim() || form.images.length) {
        editingDraftId.value = saveDraftToBox(draftPayload(), editingDraftId.value)
      }
      draftTip.value = '草稿已自动保存 · ' + new Date().toLocaleTimeString('zh-CN', { hour12: false })
    }, 1200)
  }
)

onUnload(() => {
  clearTimeout(draftTimer)
})

const goHome = () => uni.switchTab({ url: '/pages/index/index' })

function switchMusicSource(key) {
  if (musicSource.value === key) return
  musicSource.value = key
  if (key === 'off') form.audio = null
  else if (key === 'library') form.audio = { ...DEFAULT_BGM }
  else if (key === 'upload') form.audio = null
}

function pickBgm(m) {
  form.audio = { ...m }
}

async function pickUploadMusic() {
  // 版权承诺前置校验：先让用户确认，再让他选文件。
  // 否则选完才被拦，用户白忙一场还得重选。
  if (!copyrightPromise.value) {
    uni.showToast({ title: '请先勾选版权承诺', icon: 'none' })
    return
  }

  const r = await pickAndUploadAudio()
  if (!r) return // 用户取消，或上传失败（失败已在 api 层提示）

  form.audio = {
    id: 'up-' + Date.now(),
    name: r.name || '我上传的音乐',
    artist: '我上传的',
    url: r.url,
    source: 'upload',
  }
}

async function pickGoods() {
  if (!goodsPool.length) {
    uni.showToast({ title: '暂无可挂载商品', icon: 'none' })
    return
  }
  uni.showActionSheet({
    itemList: goodsPool.slice(0, 6).map((g) => `${g.name}  ¥${(g.price / 100).toFixed(0)}`),
    success: ({ tapIndex }) => {
      const g = goodsPool[tapIndex]
      form.linkedGoods = { id: g.id, name: g.name, price: g.price }
    },
  })
}

async function pickYard() {
  if (!yardsPool.length) {
    uni.showToast({ title: '暂无可挂载院子', icon: 'none' })
    return
  }
  uni.showActionSheet({
    itemList: yardsPool.slice(0, 6).map((y) => `${y.name}  ${y.city}`),
    success: ({ tapIndex }) => {
      const y = yardsPool[tapIndex]
      form.linkedYard = { id: y.id, name: y.name }
    },
  })
}

function saveDraft() {
  setDraft({ ...form })
  // 同步进草稿箱（无内容则不入库）
  if (form.title.trim() || form.content.trim() || form.images.length) {
    editingDraftId.value = saveDraftToBox(draftPayload(), editingDraftId.value)
  }
  uni.showToast({ title: '已存入草稿箱', icon: 'success' })
}

async function publish() {
  if (publishing.value) return
  if (!canPublish.value) {
    uni.showToast({ title: '写点内容再发布吧', icon: 'none' })
    return
  }
  publishing.value = true
  try {
    if (musicSource.value === 'upload' && form.audio && !copyrightPromise.value) {
      uni.showToast({ title: '上传音乐需先勾选版权承诺', icon: 'none' })
      return
    }
    // 云写入闸：无论 USE_UPLOAD 开关状态如何，只要仍是本地临时媒体就禁止发布。
    // 防止「真实上传失败/旧构建未生效」时把 wxfile:// 写进云库，导致退出页面后图片永久空白。
    // 服务端 contentWrite 同样有硬闸，前后端双保险。
    const hasLocalImg = (form.images || []).some(isLocalMediaUrl)
    const hasLocalAudio = !!(form.audio && form.audio.url && isLocalMediaUrl(form.audio.url))
    if (hasLocalImg || hasLocalAudio) {
      uni.showToast({
        title: '图片/音频未上传云端，请等待上传完成后再发布',
        icon: 'none',
        duration: 3000,
      })
      return
    }
    // 内容安全校验（提审前必接）
    const sec = await checkText(`${form.title}\n${form.content}`)
    if (!sec.pass) {
      uni.showToast({ title: sec.reason || '内容不合规', icon: 'none' })
      return
    }
    uni.showLoading({ title: isEditMode.value ? '保存中…' : '发布中…', mask: true })
    const payload = {
      title: form.title.trim(),
      content: form.content.trim(),
      images: form.images,
      topicKey: form.topicKey,
      audio: form.audio,
      linkedGoods: form.linkedGoods,
      linkedYard: form.linkedYard,
    }
    try {
      const post = await updateOrCreate(payload)
      uni.hideLoading()
      const needAudit = post.auditStatus && post.auditStatus !== 'pass'
      if (isEditMode.value) {
        uni.showToast({
          title: needAudit ? '已保存，媒体复审中' : '已保存',
          icon: needAudit ? 'none' : 'success',
        })
        track('post_edit_save', { id: editingPostId.value })
        setTimeout(() => uni.navigateBack(), 800)
        return
      }
      clearDraft()
      // 发布成功后从草稿箱移除该条目
      if (editingDraftId.value) {
        removeDraftFromBox(editingDraftId.value)
        editingDraftId.value = ''
      }
      // 媒体送审：故意不 await —— 图片/音频是异步审核（微信 30 分钟内回调），
      // 让用户卡在 loading 上等结果是最常见的错法。
      // auditPost 内部已做全链路兜底，最差也只是转人工，不会让发布失败。
      auditPost(post)
      uni.showToast({
        title: needAudit ? '已发布，图片审核中' : '发布成功',
        icon: needAudit ? 'none' : 'success',
      })
      track('post_publish', { topicKey: form.topicKey })
      setTimeout(() => {
        uni.redirectTo({ url: `/pages/post-detail/post-detail?id=${post.id}` })
      }, 800)
    } catch (e) {
      uni.hideLoading()
      uni.showToast({ title: e.message || (isEditMode.value ? '保存失败' : '发布失败'), icon: 'none' })
    }
  } finally {
    publishing.value = false
  }
}

/**
 * 编辑模式走 PUT，否则走新建。
 * 只有帖子作者能改 —— 后台管理员也不一样：他的权限是「审核」不是「改写用户内容」。
 */
async function updateOrCreate(payload) {
  if (!isEditMode.value) return createPost(payload)
  return updatePost(editingPostId.value, payload)
}
</script>

<style lang="scss" scoped>
.edit {
  padding-bottom: 180rpx;
}

.content {
  padding: 24rpx 28rpx;
}

.field {
  position: relative;
  background-color: $gds-card;
  border-radius: $gds-radius;
  padding: 26rpx;
  margin-bottom: 24rpx;
  box-shadow: $gds-shadow;

  .title-input {
    width: 100%;
    font-size: 34rpx;
    font-weight: 600;
    color: $gds-text;
  }

  .text-area {
    width: 100%;
    min-height: 260rpx;
    font-size: 28rpx;
    color: $gds-text;
    line-height: 1.7;
  }

  .ph {
    color: $gds-text-light;
    font-weight: 400;
  }

  .counter {
    position: absolute;
    right: 26rpx;
    bottom: 16rpx;
    font-size: 20rpx;
    color: $gds-text-light;
  }
}

.block {
  background-color: $gds-card;
  border-radius: $gds-radius;
  padding: 26rpx;
  margin-bottom: 24rpx;
  box-shadow: $gds-shadow;

  .block-head {
    display: flex;
    align-items: baseline;
    margin-bottom: 22rpx;

    .block-title {
      font-size: 30rpx;
      font-weight: 600;
      color: $gds-text;
      margin-right: 16rpx;
    }

    .block-sub {
      font-size: 21rpx;
      color: $gds-text-light;
    }
  }
}

.topics {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;

  .topic {
    width: 48.5%;
    border: 2rpx solid $gds-border;
    border-radius: 16rpx;
    padding: 18rpx 20rpx;
    margin-bottom: 16rpx;
    background-color: #fbfaf7;

    .t-name {
      display: block;
      font-size: 27rpx;
      font-weight: 600;
      color: $gds-text;
    }

    .t-desc {
      display: block;
      font-size: 20rpx;
      color: $gds-text-light;
      margin-top: 6rpx;
    }

    &.active {
      .t-name,
      .t-desc {
        color: #fff;
      }
    }
  }
}

.seg {
  display: flex;
  background-color: #f4f2ed;
  border-radius: 14rpx;
  padding: 6rpx;
  margin-bottom: 20rpx;

  .seg-item {
    flex: 1;
    text-align: center;
    padding: 16rpx 0;
    font-size: 26rpx;
    color: $gds-text-light;
    border-radius: 10rpx;

    &.active {
      background-color: $gds-card;
      color: $gds-primary;
      font-weight: 600;
      box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.06);
    }
  }
}

.bgm-list {
  .bgm {
    display: flex;
    align-items: center;
    padding: 18rpx 20rpx;
    border-radius: 14rpx;
    background-color: #fbfaf7;
    margin-bottom: 12rpx;

    .b-name {
      font-size: 27rpx;
      color: $gds-text;
      font-weight: 500;
    }

    .b-artist {
      flex: 1;
      font-size: 21rpx;
      color: $gds-text-light;
      margin-left: 16rpx;
    }

    .b-licensed {
      flex-shrink: 0;
      font-size: 19rpx;
      color: #2e6b4f;
      background-color: #eaf3ee;
      border-radius: 999rpx;
      padding: 4rpx 10rpx;
      margin-left: 10rpx;
    }

    .b-check {
      font-size: 28rpx;
      color: $gds-primary;
      margin-left: 10rpx;
    }

    &.active {
      background-color: $gds-primary-light;
    }
  }
}

.upload-music {
  .up-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 96rpx;
    border-radius: 14rpx;
    border: 2rpx dashed #d8d2c6;
    background-color: #fbfaf7;

    .up-ico {
      font-size: 34rpx;
      margin-right: 14rpx;
    }

    .up-txt {
      font-size: 26rpx;
      color: $gds-text-light;
    }
  }

  .promise {
    display: flex;
    align-items: flex-start;
    margin-top: 20rpx;

    .p-txt {
      flex: 1;
      font-size: 22rpx;
      color: $gds-text-light;
      line-height: 1.6;
      margin-left: 8rpx;

      .hl {
        color: $gds-danger;
        font-weight: 600;
      }
    }
  }
}

.no-music {
  padding: 26rpx;
  border-radius: 14rpx;
  background-color: #fbfaf7;
  text-align: center;

  text {
    font-size: 24rpx;
    color: $gds-text-light;
  }
}

.preview {
  margin-top: 20rpx;
}

.links {
  .link {
    display: flex;
    align-items: center;
    padding: 22rpx;
    border-radius: 16rpx;
    border: 2rpx solid $gds-border;
    background-color: #fbfaf7;
    margin-bottom: 16rpx;

    .l-ico {
      font-size: 40rpx;
      margin-right: 20rpx;
    }

    .l-txt {
      flex: 1;
      overflow: hidden;

      .l-name {
        display: block;
        font-size: 27rpx;
        color: $gds-text;
        font-weight: 500;
      }

      .l-sub {
        display: block;
        font-size: 21rpx;
        color: $gds-text-light;
        margin-top: 4rpx;
      }
    }

    .l-del {
      font-size: 26rpx;
      color: $gds-text-light;
      padding: 0 10rpx;
    }

    &.active {
      border-color: $gds-primary;
      background-color: $gds-primary-light;
    }
  }
}

.draft-tip {
  text-align: center;
  padding: 10rpx 0 20rpx;

  text {
    font-size: 21rpx;
    color: $gds-text-light;
  }
}

.footer {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  padding: 16rpx 28rpx;
  background-color: $gds-card;
  border-top: 1rpx solid $gds-border;
  box-shadow: $gds-shadow-up;
  z-index: 60;

  .btn-plain {
    width: 200rpx;
    height: 88rpx;
    border-radius: 44rpx;
    border: 2rpx solid $gds-primary;
    color: $gds-primary;
    font-size: 28rpx;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-right: 20rpx;
  }

  .btn-main {
    flex: 1;
    height: 88rpx;
    border-radius: 44rpx;
    background-color: $gds-primary;
    color: #fff;
    font-size: 30rpx;
    font-weight: 600;
    display: flex;
    align-items: center;
    justify-content: center;

    &.disabled {
      background-color: #cfcfcf;
    }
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
