<template>
  <view class="chat">
    <view class="topbar">
      <view class="title">AI 客服 · 耕读小知</view>
      <view class="top-actions">
        <view class="chan" :class="chan === 'hunyuan' ? 'live' : 'demo'">
          {{ chan === 'hunyuan' ? '● 混元在线' : '○ 演示模式' }}
        </view>
        <view class="ghost-btn" @tap="openHistory">📜 记录</view>
        <view class="human-btn" @tap="goHuman">转人工</view>
      </view>
    </view>

    <scroll-view
      class="msgs"
      scroll-y
      :scroll-into-view="scrollAnchor"
      :scroll-with-animation="true"
    >
      <view v-if="messages.length === 0" class="welcome">
        <view class="wavatar">💬</view>
        <view class="wtext">你好，我是耕读社 AI 客服小知～ 关于下单、配送、退换货、小院预定、账号问题都可以问我。</view>
        <view class="faq">
          <view v-for="q in faqs" :key="q" class="faq-item" @tap="quickAsk(q)">{{ q }}</view>
        </view>
      </view>

      <view
        v-for="(m, i) in messages"
        :key="i"
        class="row"
        :class="m.role"
      >
        <view v-if="m.role === 'assistant'" class="avatar">💬</view>
        <view class="bubble">
          {{ m.content }}<text v-if="m.typing" class="cursor">▍</text>
        </view>
      </view>

      <view id="anchor-bottom"></view>
    </scroll-view>

    <!-- AI 建议转人工时的横幅 -->
    <view v-if="showTransfer" class="transfer-bar" @tap="goHuman">
      <text class="tb-ico">🙋</text>
      <text class="tb-txt">这个问题可能需要人工客服协助，点此为你转接</text>
      <text class="tb-go">转人工 ›</text>
    </view>

    <view v-if="messages.length > 0" class="clearbar">
      <view class="clear" @tap="clearAll">清空对话</view>
    </view>

    <view class="inputbar">
      <input
        class="inp"
        v-model="draft"
        placeholder="描述你的问题…"
        confirm-type="send"
        :disabled="loading"
        @confirm="send"
      />
      <view
        class="send"
        :class="{ disabled: loading || !draft.trim() }"
        @click="send"
      >发送</view>
    </view>

    <!-- 咨询记录（云端留存）：历史会话存档列表 + 只读回看 -->
    <view v-if="showHistory" class="history-mask" @tap.self="closeHistory">
      <view class="history-card">
        <view class="history-head">
          <text class="history-title">📜 咨询记录</text>
          <text class="history-close" @tap="closeHistory">✕</text>
        </view>

        <!-- 存档全文回看 -->
        <scroll-view v-if="activeArchive" scroll-y class="history-body">
          <view class="archive-meta">
            <text>{{ fmtDateTime(activeArchive.startAt) }} ~ {{ fmtDateTime(activeArchive.endAt) }}</text>
            <text class="archive-back" @tap="activeArchive = null">‹ 返回列表</text>
          </view>
          <view v-for="(m, i) in activeArchive.messages" :key="i" class="row" :class="m.role">
            <view v-if="m.role === 'assistant'" class="avatar">💬</view>
            <view class="bubble">{{ m.content }}</view>
          </view>
        </scroll-view>

        <!-- 存档列表 -->
        <scroll-view v-else scroll-y class="history-body">
          <view class="history-tip">
            对话记录已云端留存（按账号），换设备/重装不丢失；清空对话会自动归档到此处。
          </view>
          <view v-if="archives.length === 0" class="history-empty">暂无历史咨询记录</view>
          <view
            v-for="a in archives"
            :key="a.id"
            class="archive-item"
            @tap="viewArchive(a)"
          >
            <view class="ai-main">
              <text class="ai-time">{{ fmtDateTime(a.endAt) }}</text>
              <text class="ai-count">{{ a.msgCount }} 条</text>
            </view>
            <text class="ai-last">{{ a.lastMessage || '（空会话）' }}</text>
          </view>
        </scroll-view>
      </view>
    </view>

    <!-- 隐私协议弹窗（首次进入 AI 客服必须同意） -->
    <gds-privacy-modal
      :show="showPrivacy"
      title="AI 客服隐私协议"
      :content="privacyContent"
      agree-text="同意并开始咨询"
      disagree-text="暂不使用"
      @agree="onAgree"
      @disagree="onDisagree"
    />

    <!-- 真人客服兜底弹层：必须放在页面级，App.vue 的全局组件在小程序端不渲染（easycom 只作用于页面） -->
    <gds-cs-agents />
  </view>
</template>

<script setup>
import { ref, nextTick, onMounted } from 'vue'
import { chatWithAI, aiChannelLabel } from '@/api/ai'
import { hasAccepted, markAccepted, PRIVACY_KEYS } from '@/utils/privacy'
import {
  loadCsHistory,
  saveCsHistory,
  clearCsHistory,
  loadCsArchives,
  loadCsArchive,
} from '@/api/cs'
import { formatDateTime } from '@/utils/format'
import { transferToHuman } from '@/utils/customer-service'

const faqs = [
  '怎么预定耕读小院？',
  '订单多久发货？',
  '可以退换货吗？',
  '配送范围与费用？',
]

const messages = ref([])
const draft = ref('')
const loading = ref(false)
const chan = ref('demo')
const scrollAnchor = ref('anchor-bottom')
const showPrivacy = ref(false)
const showTransfer = ref(false)
// 咨询记录（云端留存）
const showHistory = ref(false)
const archives = ref([])
const activeArchive = ref(null)

const fmtDateTime = formatDateTime

const privacyContent = `欢迎使用耕读社 AI 客服。为帮助你更顺畅地解决问题，你与客服的对话内容会同步保存到云端（按你的账号），用于跨设备查看历史咨询记录与人工客服跟进；同时在本机保留一份缓存以便离线查看。
如涉及订单、账户等个人信息，请避免在对话中透露登录密码、支付验证码等敏感内容。
点击「同意并开始咨询」即表示你已知悉并同意以上说明。`

onMounted(async () => {
  chan.value = aiChannelLabel()
  // 载入咨询记录：云端优先（跨设备），失败回退本地缓存
  const saved = await loadCsHistory()
  if (saved.length) {
    messages.value = saved
    nextTick(() => (scrollAnchor.value = 'anchor-bottom'))
  }
  // 隐私协议：未同意则弹窗
  if (!hasAccepted(PRIVACY_KEYS.CS_CHAT)) {
    showPrivacy.value = true
  }
})

/** 持久化（本地立即落一份 + 云端异步同步） */
function persist() {
  saveCsHistory(messages.value)
}

/* ---------- 咨询记录（云端留存） ---------- */
async function openHistory() {
  showHistory.value = true
  activeArchive.value = null
  const res = await loadCsArchives()
  archives.value = res.list || []
}

function closeHistory() {
  showHistory.value = false
  activeArchive.value = null
}

async function viewArchive(a) {
  const res = await loadCsArchive(a.id)
  if (res.messages && res.messages.length) {
    activeArchive.value = { startAt: a.startAt, endAt: a.endAt, messages: res.messages }
  } else {
    uni.showToast({ title: '记录读取失败', icon: 'none' })
  }
}

function onAgree() {
  markAccepted(PRIVACY_KEYS.CS_CHAT)
  showPrivacy.value = false
}

function onDisagree() {
  uni.navigateBack({ delta: 1 })
}

function quickAsk(q) {
  draft.value = q
  send()
}

async function send() {
  // 未同意隐私协议，先弹窗拦截
  if (!hasAccepted(PRIVACY_KEYS.CS_CHAT)) {
    showPrivacy.value = true
    return
  }
  const text = draft.value.trim()
  if (!text || loading.value) return

  showTransfer.value = false
  messages.value.push({ role: 'user', content: text })
  draft.value = ''

  // 用户明确要求转人工：前端立即响应，不必等 AI 吐 [转人工] 标记
  // （真机混元未必稳定输出该标记，直接诉求必须由前端兜底，否则用户看不到任何动静）
  if (isHumanRequest(text)) {
    showTransfer.value = true
  }

  const aiMsg = { role: 'assistant', content: '', typing: true }
  messages.value.push(aiMsg)

  loading.value = true
  await nextTick()
  scrollAnchor.value = 'anchor-bottom'

  // 构造去 typing 标记的历史，避免把占位消息传回模型
  const history = messages.value
    .filter((m) => !m.typing)
    .map((m) => ({ role: m.role, content: m.content }))

  try {
    await chatWithAI(history, (_, full) => {
      const { clean, need } = stripTransferMarker(full)
      aiMsg.content = clean
      if (need) showTransfer.value = true
      scrollAnchor.value = 'anchor-bottom'
    })
  } catch (e) {
    aiMsg.content = '（出错了）' + (e && e.message ? e.message : e)
  } finally {
    aiMsg.typing = false
    loading.value = false
    scrollAnchor.value = 'anchor-bottom'
    persist()
  }
}

/** 转人工客服：在会话内留一条系统提示，再走 微信客服 → 真人客服兜底（有序列表） */
function goHuman() {
  showTransfer.value = false
  messages.value.push({
    role: 'assistant',
    content: '正在为你转接人工客服～ 请按弹出的提示联系（微信客服或真人客服企微号）。',
  })
  scrollAnchor.value = 'anchor-bottom'
  persist()
  transferToHuman()
}

/** 用户是否明确要求转人工（主观诉求，前端立即响应，不依赖 AI 标记） */
function isHumanRequest(text) {
  return /转人工|人工客服|真人客服|找人工|接人工|要人工|人工服务|联系(?:一个)?真人/.test(text || '')
}

/** 剥离 AI 回复里的 [转人工] 标记，并判断是否需转人工 */
function stripTransferMarker(text) {
  const need = /\[转人工\]/.test(text)
  const clean = text.replace(/\[转人工\]/g, '').replace(/\n{2,}/g, '\n').trim()
  return { clean, need }
}

function clearAll() {
  uni.showModal({
    title: '清空对话',
    content: '确定清空本次 AI 客服的全部对话记录？（云端会自动归档，可在「📜 记录」中回看）',
    success: async (r) => {
      if (r.confirm) {
        messages.value = []
        scrollAnchor.value = 'anchor-bottom'
        await clearCsHistory()
        uni.showToast({ title: '已清空并归档', icon: 'success' })
      }
    },
  })
}
</script>

<style scoped>
.chat {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: #f6f4ef;
  box-sizing: border-box;
}
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16rpx 28rpx;
  background: #ffffff;
  border-bottom: 1rpx solid #ececec;
}
.title {
  font-size: 32rpx;
  font-weight: 600;
  color: #2e2e2e;
}
.chan {
  font-size: 22rpx;
  padding: 4rpx 14rpx;
  border-radius: 20rpx;
}
.chan.live {
  color: #2e6b4f;
  background: #e7f3ec;
}
.chan.demo {
  color: #b07d2b;
  background: #fbf0db;
}
.top-actions {
  display: flex;
  align-items: center;
  gap: 14rpx;
}
.human-btn {
  font-size: 24rpx;
  color: #fff;
  background: $gds-primary;
  padding: 8rpx 22rpx;
  border-radius: 999rpx;
  font-weight: 600;

  &:active {
    opacity: 0.85;
  }
}
.ghost-btn {
  font-size: 22rpx;
  color: $gds-primary;
  border: 1rpx solid $gds-primary;
  padding: 6rpx 18rpx;
  border-radius: 999rpx;

  &:active {
    opacity: 0.85;
  }
}

/* ---- 咨询记录（云端留存） ---- */
.history-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 150;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
.history-card {
  width: 100%;
  max-height: 78vh;
  background: #f6f4ef;
  border-radius: 28rpx 28rpx 0 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.history-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 26rpx 30rpx;
  background: #fff;
  border-bottom: 1rpx solid #ececec;

  .history-title {
    font-size: 30rpx;
    font-weight: 700;
    color: #2e2e2e;
  }
  .history-close {
    font-size: 32rpx;
    color: #999;
    padding: 4rpx 12rpx;
  }
}
.history-body {
  flex: 1;
  padding: 24rpx 24rpx 40rpx;
  box-sizing: border-box;
}
.history-tip {
  font-size: 22rpx;
  color: #8a7a5e;
  line-height: 1.6;
  background: #fbf6ea;
  border: 1rpx solid #f0e4c8;
  border-radius: 14rpx;
  padding: 18rpx 20rpx;
  margin-bottom: 20rpx;
}
.history-empty {
  text-align: center;
  font-size: 24rpx;
  color: #b0a894;
  padding: 60rpx 0;
}
.archive-item {
  background: #fff;
  border-radius: 16rpx;
  padding: 22rpx 24rpx;
  margin-bottom: 16rpx;

  .ai-main {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8rpx;

    .ai-time {
      font-size: 24rpx;
      color: #555;
      font-weight: 600;
    }
    .ai-count {
      font-size: 22rpx;
      color: #2e6b4f;
      background: #eef4ee;
      padding: 2rpx 14rpx;
      border-radius: 999rpx;
    }
  }
  .ai-last {
    display: block;
    font-size: 24rpx;
    color: #999;
    line-height: 1.5;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  &:active {
    opacity: 0.85;
  }
}
.archive-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 22rpx;
  color: #8a7a5e;
  margin-bottom: 16rpx;

  .archive-back {
    color: #c97a3a;
    font-weight: 600;
  }
}
.transfer-bar {
  display: flex;
  align-items: center;
  gap: 12rpx;
  margin: 0 20rpx 10rpx;
  padding: 18rpx 22rpx;
  background: linear-gradient(90deg, #fff6ea, #ffeccf);
  border: 1rpx solid #f3d9ad;
  border-radius: 16rpx;

  .tb-ico {
    font-size: 32rpx;
  }
  .tb-txt {
    flex: 1;
    font-size: 24rpx;
    color: #8a5a1c;
    line-height: 1.4;
  }
  .tb-go {
    font-size: 24rpx;
    color: #c97a3a;
    font-weight: 700;
    white-space: nowrap;
  }
  &:active {
    opacity: 0.9;
  }
}
.msgs {
  flex: 1;
  padding: 24rpx 24rpx 8rpx;
  box-sizing: border-box;
}
.welcome {
  display: flex;
  align-items: flex-start;
  flex-direction: column;
  margin-top: 40rpx;
}
.wavatar {
  font-size: 40rpx;
  margin-bottom: 16rpx;
}
.wtext {
  font-size: 28rpx;
  color: #555;
  line-height: 1.6;
  background: #ffffff;
  padding: 20rpx 24rpx;
  border-radius: 16rpx;
}
.faq {
  margin-top: 22rpx;
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}
.faq-item {
  font-size: 25rpx;
  color: #2e6b4f;
  background: #eef4ee;
  padding: 18rpx 22rpx;
  border-radius: 14rpx;
  border: 1rpx solid #dcebe1;
}
.faq-item:active {
  opacity: 0.85;
}
.row {
  display: flex;
  align-items: flex-start;
  margin-bottom: 24rpx;
}
.row.user {
  flex-direction: row-reverse;
}
.row .avatar {
  font-size: 36rpx;
  margin: 0 14rpx;
}
.bubble {
  max-width: 72%;
  font-size: 28rpx;
  line-height: 1.6;
  padding: 18rpx 22rpx;
  border-radius: 16rpx;
  word-break: break-word;
}
.row.assistant .bubble {
  background: #ffffff;
  color: #2e2e2e;
}
.row.user .bubble {
  background: #2e6b4f;
  color: #ffffff;
}
.cursor {
  opacity: 0.6;
}
.clearbar {
  display: flex;
  justify-content: center;
  padding: 6rpx 0 2rpx;
  background: #f6f4ef;
}
.clear {
  font-size: 22rpx;
  color: #a08c6a;
  padding: 8rpx 28rpx;
  background: #efe9df;
  border-radius: 999rpx;
}
.clear:active {
  opacity: 0.7;
}
.inputbar {
  display: flex;
  align-items: center;
  padding: 16rpx 20rpx;
  background: #ffffff;
  border-top: 1rpx solid #ececec;
  padding-bottom: calc(16rpx + env(safe-area-inset-bottom));
}
.inp {
  flex: 1;
  height: 72rpx;
  background: #f2f0ea;
  border-radius: 36rpx;
  padding: 0 28rpx;
  font-size: 28rpx;
  color: #2e2e2e;
}
.send {
  margin-left: 16rpx;
  padding: 0 32rpx;
  height: 72rpx;
  line-height: 72rpx;
  background: #2e6b4f;
  color: #fff;
  font-size: 28rpx;
  border-radius: 36rpx;
}
.send.disabled {
  opacity: 0.45;
}
</style>
