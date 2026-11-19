<template>
  <view class="gds-post-card" :class="[`is-${mode}`]" @tap="$emit('open', post)">
    <!-- 瀑布流：上图下文 -->
    <template v-if="mode === 'waterfall'">
      <view class="cover-wrap">
        <image class="cover" :src="cover" mode="aspectFill" />
        <view v-if="audioBadge" class="audio-badge">
          <text class="ico">♪</text>
        </view>
        <view v-if="safePost.isInPlaza" class="plaza-badge">
          <text>耕读广场</text>
        </view>
        <view v-if="audit" class="audit-badge" :class="`is-${safePost.auditStatus}`">
          <text>{{ audit.name }}</text>
        </view>
      </view>
      <view class="body">
        <view class="tag-row">
          <gds-tag :text="topic.name" :color="topic.color" size="sm" />
        </view>
        <text class="title gds-clamp-2">{{ safePost.title }}</text>
        <view class="foot">
          <image class="avatar" :src="safePost.authorAvatar" mode="aspectFill" />
          <text class="name gds-ellipsis">{{ safePost.authorName }}</text>
          <view class="like" :class="{ active: safePost.liked }" @tap.stop="onLike">
            <text class="heart">{{ safePost.liked ? '♥' : '♡' }}</text>
            <text class="num">{{ formatCount(safePost.likes) }}</text>
          </view>
        </view>
      </view>
    </template>

    <!-- 列表：左文右图 -->
    <template v-else>
      <view class="body">
        <view class="tag-row">
          <gds-tag :text="topic.name" :color="topic.color" size="sm" />
          <gds-tag v-if="audit" :text="audit.name" :color="audit.color" size="sm" plain />
          <gds-tag v-if="safePost.isInPlaza" text="广场" color="#c8a15a" size="sm" plain />
        </view>
        <text class="title gds-clamp-2">{{ safePost.title }}</text>
        <text class="desc gds-clamp-2">{{ safePost.content }}</text>
        <view class="foot">
          <view class="author">
            <image class="avatar" :src="safePost.authorAvatar" mode="aspectFill" />
            <text class="name gds-ellipsis">{{ safePost.authorName }}</text>
          </view>
          <view class="stats">
            <text class="it">👁 {{ formatCount(safePost.views) }}</text>
            <text class="it" :class="{ active: safePost.liked }" @tap.stop="onLike">
              {{ safePost.liked ? '♥' : '♡' }} {{ formatCount(safePost.likes) }}
            </text>
            <text class="it">💬 {{ formatCount(safePost.comments) }}</text>
          </view>
        </view>
      </view>
      <view v-if="cover" class="thumb-wrap">
        <image class="thumb" :src="cover" mode="aspectFill" />
        <view v-if="audioBadge" class="audio-badge sm"><text class="ico">♪</text></view>
      </view>
    </template>
  </view>
</template>

<script setup>
import { computed } from 'vue'
import { TOPIC_MAP, auditMeta } from '@/constants'
import { formatCount } from '@/utils/format'

const props = defineProps({
  post: { type: Object, required: true },
  mode: { type: String, default: 'waterfall' }, // waterfall | list
})
const emit = defineEmits(['open', 'like'])

const safePost = computed(() => props.post || {})
const topic = computed(() => TOPIC_MAP[safePost.value.topicKey] || { name: '耕读', color: '#2e6b4f' })
const cover = computed(() => (Array.isArray(safePost.value.images) && safePost.value.images[0]) || '')
const audioBadge = computed(() => !!(safePost.value.audio && safePost.value.audio.url))

/** 未过审的内容（只有作者本人能看到）打个角标，让他知道还没公开 */
const audit = computed(() => {
  const st = safePost.value.auditStatus
  return st && st !== 'pass' ? auditMeta(st) : null
})

function onLike() {
  emit('like', props.post)
}
</script>

<style lang="scss" scoped>
.gds-post-card {
  background-color: $gds-card;
  border-radius: $gds-radius;
  overflow: hidden;
  box-shadow: $gds-shadow;
}

/* ---- 瀑布流 ---- */
.is-waterfall {
  .cover-wrap {
    position: relative;
    width: 100%;
    background-color: #efece5;

    .cover {
      width: 100%;
      height: 420rpx;
    }

    .audio-badge {
      position: absolute;
      left: 16rpx;
      bottom: 16rpx;
      width: 46rpx;
      height: 46rpx;
      border-radius: 50%;
      background-color: rgba(0, 0, 0, 0.45);
      display: flex;
      align-items: center;
      justify-content: center;

      .ico {
        color: #fff;
        font-size: 26rpx;
      }
    }

    .plaza-badge {
      position: absolute;
      right: 0;
      top: 20rpx;
      padding: 6rpx 16rpx 6rpx 20rpx;
      background: linear-gradient(90deg, rgba(200, 161, 90, 0.95), rgba(214, 178, 106, 0.95));
      border-radius: 999rpx 0 0 999rpx;

      text {
        font-size: 20rpx;
        color: #fff;
        letter-spacing: 1rpx;
      }
    }

    /* 未过审内容的角标（只有作者本人看得到这类卡片） */
    .audit-badge {
      position: absolute;
      left: 16rpx;
      top: 16rpx;
      padding: 6rpx 18rpx;
      border-radius: 999rpx;
      background-color: rgba(136, 135, 128, 0.92);

      text {
        font-size: 20rpx;
        color: #fff;
        letter-spacing: 1rpx;
      }

      &.is-pending {
        background-color: rgba(230, 162, 60, 0.92);
      }

      &.is-risky {
        background-color: rgba(192, 57, 43, 0.92);
      }

      &.is-review {
        background-color: rgba(217, 119, 6, 0.92);
      }
    }
  }

  .body {
    padding: 20rpx 20rpx 24rpx;
  }

  .tag-row {
    margin-bottom: 12rpx;
  }

  .title {
    font-size: 28rpx;
    font-weight: 600;
    color: $gds-text;
    line-height: 1.4;
    min-height: 78rpx;
  }

  .foot {
    display: flex;
    align-items: center;
    margin-top: 20rpx;

    .avatar {
      width: 40rpx;
      height: 40rpx;
      border-radius: 50%;
      margin-right: 10rpx;
      flex-shrink: 0;
    }

    .name {
      flex: 1;
      font-size: 22rpx;
      color: $gds-text-sub;
      margin-right: 8rpx;
    }

    .like {
      display: flex;
      align-items: center;
      flex-shrink: 0;

      .heart {
        font-size: 26rpx;
        color: $gds-text-light;
        margin-right: 4rpx;
      }

      .num {
        font-size: 22rpx;
        color: $gds-text-light;
      }

      &.active {
        .heart,
        .num {
          color: $gds-danger;
        }
      }
    }
  }
}

/* ---- 列表 ---- */
.is-list {
  display: flex;
  padding: 24rpx;

  .body {
    flex: 1;
    overflow: hidden;
    padding-right: 20rpx;
    display: flex;
    flex-direction: column;

    .tag-row {
      display: flex;
      align-items: center;
      gap: 10rpx;
      margin-bottom: 12rpx;
    }

    .title {
      font-size: 30rpx;
      font-weight: 600;
      color: $gds-text;
      line-height: 1.4;
      margin-bottom: 8rpx;
    }

    .desc {
      font-size: 24rpx;
      color: $gds-text-sub;
      line-height: 1.5;
      margin-bottom: 16rpx;
    }

    .foot {
      margin-top: auto;
      display: flex;
      align-items: center;
      justify-content: space-between;

      .author {
        display: flex;
        align-items: center;
        flex: 1;
        overflow: hidden;

        .avatar {
          width: 36rpx;
          height: 36rpx;
          border-radius: 50%;
          margin-right: 10rpx;
          flex-shrink: 0;
        }

        .name {
          font-size: 22rpx;
          color: $gds-text-sub;
        }
      }

      .stats {
        display: flex;
        align-items: center;
        flex-shrink: 0;

        .it {
          font-size: 20rpx;
          color: $gds-text-light;
          margin-left: 16rpx;

          &.active {
            color: $gds-danger;
          }
        }
      }
    }
  }

  .thumb-wrap {
    position: relative;
    flex-shrink: 0;

    .thumb {
      width: 200rpx;
      height: 200rpx;
      border-radius: 14rpx;
      background-color: #efece5;
    }

    .audio-badge.sm {
      position: absolute;
      left: 10rpx;
      bottom: 10rpx;
      width: 36rpx;
      height: 36rpx;
      border-radius: 50%;
      background-color: rgba(0, 0, 0, 0.45);
      display: flex;
      align-items: center;
      justify-content: center;

      .ico {
        color: #fff;
        font-size: 20rpx;
      }
    }
  }
}
</style>
