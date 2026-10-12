<template>
  <view class="chat">
    <view class="topbar">
      <view class="title">耕读 AI 助手</view>
      <view class="chan" :class="chan === 'hunyuan' ? 'live' : 'demo'">
        {{ chan === 'hunyuan' ? '● 混元在线' : '○ 演示模式' }}
      </view>
    </view>

    <scroll-view
      class="msgs"
      scroll-y
      :scroll-into-view="scrollAnchor"
      :scroll-with-animation="true"
    >
      <view v-if="messages.length === 0" class="welcome">
        <view class="wavatar">🌿</view>
        <view class="wtext">我是耕读小知，关于耕读生活、健康食材、小院预定都可以问我～</view>
      </view>

      <view
        v-for="(m, i) in messages"
        :key="i"
        class="row"
        :class="m.role"
      >
        <view v-if="m.role === 'assistant'" class="avatar">🌿</view>
        <view class="bubble">
          {{ m.content }}<text v-if="m.typing" class="cursor">▍</text>
        </view>
      </view>

      <view id="anchor-bottom"></view>
    </scroll-view>

    <view class="inputbar">
      <input
        class="inp"
        v-model="draft"
        placeholder="问问耕读小知…"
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
  </view>
</template>

<script setup>
import { ref, nextTick, onMounted } from 'vue'
import { chatWithAI, aiChannelLabel } from '@/api/ai'

const messages = ref([])
const draft = ref('')
const loading = ref(false)
const chan = ref('demo')
const scrollAnchor = ref('anchor-bottom')

onMounted(() => {
  chan.value = aiChannelLabel()
})

async function send() {
  const text = draft.value.trim()
  if (!text || loading.value) return

  messages.value.push({ role: 'user', content: text })
  draft.value = ''

  const aiMsg = ref({ role: 'assistant', content: '', typing: true })
  messages.value.push(aiMsg.value)

  loading.value = true
  await nextTick()
  scrollAnchor.value = 'anchor-bottom'

  // 构造去 typing 标记的历史，避免把占位消息传回去
  const history = messages.value
    .filter((m) => !m.typing)
    .map((m) => ({ role: m.role, content: m.content }))

  try {
    await chatWithAI(history, (_, full) => {
      aiMsg.value.content = full
      scrollAnchor.value = 'anchor-bottom'
    })
  } catch (e) {
    aiMsg.value.content = '（出错了）' + (e && e.message ? e.message : e)
  } finally {
    aiMsg.value.typing = false
    loading.value = false
    scrollAnchor.value = 'anchor-bottom'
  }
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
.msgs {
  flex: 1;
  padding: 24rpx 24rpx 8rpx;
  box-sizing: border-box;
}
.welcome {
  display: flex;
  align-items: flex-start;
  margin-top: 40rpx;
}
.wavatar {
  font-size: 40rpx;
  margin-right: 16rpx;
}
.wtext {
  flex: 1;
  font-size: 28rpx;
  color: #555;
  line-height: 1.6;
  background: #ffffff;
  padding: 20rpx 24rpx;
  border-radius: 16rpx;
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
