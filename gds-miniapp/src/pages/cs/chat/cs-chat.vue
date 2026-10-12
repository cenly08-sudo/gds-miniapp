<template>
  <view class="chat">
    <view class="topbar">
      <view class="title">AI 客服 · 耕读小知</view>
      <view class="top-actions">
        <view class="chan" :class="chan === 'hunyuan' ? 'live' : 'demo'">
          {{ chan === 'hunyuan' ? '● 混元在线' : '○ 演示模式' }}
        </view>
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
  </view>
</template>

<script setup>
import { ref, nextTick, onMounted } from 'vue'
import { chatWithAI, aiChannelLabel } from '@/api/ai'
import { hasAccepted, markAccepted, PRIVACY_KEYS } from '@/utils/privacy'
import { getStorage, setStorage } from '@/utils/storage'
import { transferToHuman } from '@/utils/customer-service'

const HISTORY_KEY = 'gds_cs_chat_history'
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

const privacyContent = `欢迎使用耕读社 AI 客服。为帮助你更顺畅地解决问题，你与客服的对话内容会保存在本机用于本次会话的连续展示（仅存储于你的设备，不会用于其他用途）。
如涉及订单、账户等个人信息，请避免在对话中透露登录密码、支付验证码等敏感内容。
点击「同意并开始咨询」即表示你已知悉并同意以上说明。`

onMounted(() => {
  chan.value = aiChannelLabel()
  // 载入历史对话
  const saved = getStorage(HISTORY_KEY)
  if (Array.isArray(saved) && saved.length) {
    messages.value = saved
    nextTick(() => (scrollAnchor.value = 'anchor-bottom'))
  }
  // 隐私协议：未同意则弹窗
  if (!hasAccepted(PRIVACY_KEYS.CS_CHAT)) {
    showPrivacy.value = true
  }
})

// 持久化（去掉流式占位标记）
function persist() {
  const clean = messages.value
    .filter((m) => !m.typing)
    .map((m) => ({ role: m.role, content: m.content }))
  setStorage(HISTORY_KEY, clean)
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

/** 转人工客服：在会话内留一条系统提示，并拉起企微微信客服 */
function goHuman() {
  showTransfer.value = false
  messages.value.push({
    role: 'assistant',
    content: '正在为你转接人工客服（企微微信客服）… 请在弹出的会话中描述你的问题。',
  })
  scrollAnchor.value = 'anchor-bottom'
  persist()
  transferToHuman()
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
    content: '确定清空本次 AI 客服的全部对话记录？',
    success: (r) => {
      if (r.confirm) {
        messages.value = []
        setStorage(HISTORY_KEY, [])
        scrollAnchor.value = 'anchor-bottom'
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
