<template>
  <view class="gds-page draft-box">
    <gds-navbar fixed :solid="true" title="草稿箱" />

    <view class="content" :style="{ marginTop: appStore.navTotalHeight + 'px' }">
      <!-- 空态 -->
      <view v-if="!list.length" class="state">
        <text class="s-ico">📝</text>
        <text class="s-txt">还没有草稿</text>
        <view class="s-btn" @tap="newPost">去写一篇</view>
      </view>

      <template v-else>
        <view class="hint-bar">
          共 {{ list.length }} 篇草稿（最多保留 20 篇）
          <text class="clear-all" @tap="clearAll">全部清空</text>
        </view>

        <view class="card" v-for="d in list" :key="d.id" @tap="editDraft(d)">
          <view class="c-head">
            <text class="c-title">{{ d.title || '（无标题）' }}</text>
            <text class="c-time">{{ timeText(d.updatedAt) }}</text>
          </view>
          <text class="c-content">{{ d.content || '（暂无正文）' }}</text>

          <view class="c-thumbs" v-if="d.images && d.images.length">
            <image
              v-for="(img, i) in d.images.slice(0, 3)"
              :key="i"
              class="thumb"
              :src="img"
              mode="aspectFill"
            />
            <text v-if="d.images.length > 3" class="more">+{{ d.images.length - 3 }}</text>
          </view>

          <view class="c-foot">
            <text class="c-topic" v-if="topicName(d.topicKey)">{{ topicName(d.topicKey) }}</text>
            <view class="c-actions">
              <text class="act del" @tap.stop="removeDraft(d)">删除</text>
              <text class="act go">继续编辑 ›</text>
            </view>
          </view>
        </view>
      </template>

      <view class="home-fab" @tap="goHome">🏠</view>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useAppStore } from '@/store/app'
import { getDraftBox, removeDraftFromBox, clearDraftBox } from '@/utils/storage'
import { TOPIC_MAP } from '@/constants'

const appStore = useAppStore()
const list = ref([])

function load() {
  list.value = getDraftBox()
}

function topicName(key) {
  if (!key) return ''
  return (TOPIC_MAP[key] || {}).name || ''
}

function timeText(ts) {
  if (!ts) return ''
  const diff = Date.now() - ts
  const min = Math.floor(diff / 60000)
  if (min < 1) return '刚刚'
  if (min < 60) return `${min} 分钟前`
  const hour = Math.floor(min / 60)
  if (hour < 24) return `${hour} 小时前`
  const day = Math.floor(hour / 24)
  if (day < 30) return `${day} 天前`
  const d = new Date(ts)
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

function editDraft(d) {
  uni.navigateTo({ url: `/pages/post-edit/post-edit?draftId=${d.id}` })
}

function removeDraft(d) {
  uni.showModal({
    title: '删除草稿',
    content: `确定删除「${d.title || '无标题'}」吗？`,
    success: (res) => {
      if (res.confirm) {
        removeDraftFromBox(d.id)
        load()
        uni.showToast({ title: '已删除', icon: 'none' })
      }
    },
  })
}

function clearAll() {
  uni.showModal({
    title: '清空草稿箱',
    content: `确定清空全部 ${list.value.length} 篇草稿吗？此操作不可恢复。`,
    confirmColor: '#d9534f',
    success: (res) => {
      if (res.confirm) {
        clearDraftBox()
        load()
        uni.showToast({ title: '已清空', icon: 'none' })
      }
    },
  })
}

function newPost() {
  uni.navigateTo({ url: '/pages/post-edit/post-edit' })
}
function goHome() {
  uni.switchTab({ url: '/pages/index/index' })
}

onShow(load)
</script>

<style lang="scss" scoped>
.draft-box {
  min-height: 100vh;
  background: #f5f3ee;
}

.content {
  padding: 0 24rpx 120rpx;
}

.hint-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 23rpx;
  color: #8a857a;
  padding: 24rpx 8rpx;

  .clear-all {
    color: #d9534f;
    padding: 4rpx 16rpx;
    border: 1rpx solid #f0d0ce;
    border-radius: 999rpx;
    font-size: 22rpx;
  }
}

.card {
  background: #fff;
  border-radius: 20rpx;
  padding: 26rpx 24rpx;
  margin-bottom: 18rpx;

  .c-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 16rpx;

    .c-title {
      flex: 1;
      font-size: 30rpx;
      font-weight: 600;
      color: #2b2b26;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .c-time {
      flex: none;
      font-size: 22rpx;
      color: #a6a197;
    }
  }

  .c-content {
    display: block;
    margin-top: 10rpx;
    font-size: 25rpx;
    color: #7a766c;
    line-height: 1.6;
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  .c-thumbs {
    display: flex;
    gap: 12rpx;
    margin-top: 18rpx;
    align-items: center;

    .thumb {
      width: 120rpx;
      height: 120rpx;
      border-radius: 12rpx;
      background: #eee;
    }
    .more {
      font-size: 24rpx;
      color: #a6a197;
    }
  }

  .c-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 20rpx;
    padding-top: 18rpx;
    border-top: 1rpx solid #f2efe8;

    .c-topic {
      font-size: 22rpx;
      color: #1f4b37;
      background: #e8f1ea;
      padding: 4rpx 16rpx;
      border-radius: 6rpx;
    }

    .c-actions {
      display: flex;
      gap: 24rpx;

      .act {
        font-size: 24rpx;

        &.del {
          color: #c9a0a0;
        }
        &.go {
          color: #2f6b4f;
          font-weight: 500;
        }
      }
    }
  }
}

.state {
  padding: 200rpx 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20rpx;

  .s-ico { font-size: 78rpx; }
  .s-txt { font-size: 27rpx; color: #8a857a; }
  .s-btn {
    margin-top: 12rpx;
    padding: 14rpx 48rpx;
    background: #2f6b4f;
    color: #fff;
    font-size: 27rpx;
    border-radius: 999rpx;
  }
}

.home-fab {
  position: fixed;
  right: 32rpx;
  bottom: 60rpx;
  width: 88rpx;
  height: 88rpx;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 6rpx 20rpx rgba(0, 0, 0, 0.12);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 38rpx;
  z-index: 10;
}
</style>
