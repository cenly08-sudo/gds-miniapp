<template>
  <view class="gds-uploader">
    <view class="grid">
      <view v-for="(url, i) in list" :key="i" class="cell" @tap="preview(i)">
        <image class="img" :src="url" mode="aspectFill" />
        <view class="del" @tap.stop="remove(i)">
          <text>✕</text>
        </view>
        <view v-if="i === 0 && showCoverFlag" class="cover-flag">
          <text>封面</text>
        </view>
      </view>

      <view v-if="list.length < max" class="cell add" @tap="choose">
        <text class="plus">＋</text>
        <text class="tip">{{ list.length }}/{{ max }}</text>
      </view>
    </view>
    <text v-if="hint" class="hint">{{ hint }}</text>
  </view>
</template>

<script setup>
import { USE_MOCK } from '@/env'

const props = defineProps({
  list: { type: Array, default: () => [] },
  max: { type: Number, default: 9 },
  hint: { type: String, default: '' },
  showCoverFlag: { type: Boolean, default: true },
})
const emit = defineEmits(['update:list', 'change'])

function choose() {
  const remain = props.max - props.list.length
  if (remain <= 0) return
  uni.chooseImage({
    count: remain,
    sizeType: ['compressed'],
    sourceType: ['album', 'camera'],
    success: async (res) => {
      const paths = res.tempFilePaths || []
      // 骨架期：直接用本地临时路径预览
      // 正式阶段：这里应改为 uni.uploadFile 上传到 OSS/CDN，拿到永久 URL 再入库
      let next = props.list.concat(paths)
      if (!USE_MOCK) {
        try {
          // 正式阶段开启：uni.uploadFile 上传到 OSS/CDN，拿永久 URL 再入库
          // const { uploadImage } = await import('@/api/upload')
          // next = props.list.concat(await Promise.all(paths.map((p) => uploadImage(p))))
        } catch (e) {
          uni.showToast({ title: '上传失败，请重试', icon: 'none' })
          return
        }
      }
      emit('update:list', next)
      emit('change', next)
    },
  })
}

function remove(i) {
  const next = props.list.slice()
  next.splice(i, 1)
  emit('update:list', next)
  emit('change', next)
}

function preview(i) {
  uni.previewImage({ current: i, urls: props.list })
}
</script>

<style lang="scss" scoped>
.gds-uploader {
  .grid {
    display: flex;
    flex-wrap: wrap;
  }

  .cell {
    position: relative;
    width: 200rpx;
    height: 200rpx;
    margin: 0 16rpx 16rpx 0;
    border-radius: 14rpx;
    overflow: hidden;
    background-color: #f2efe8;

    .img {
      width: 100%;
      height: 100%;
    }

    .del {
      position: absolute;
      right: 0;
      top: 0;
      width: 44rpx;
      height: 44rpx;
      border-radius: 0 14rpx 0 14rpx;
      background-color: rgba(0, 0, 0, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;

      text {
        color: #fff;
        font-size: 22rpx;
      }
    }

    .cover-flag {
      position: absolute;
      left: 0;
      bottom: 0;
      padding: 4rpx 14rpx;
      border-radius: 0 12rpx 0 0;
      background-color: rgba(46, 107, 79, 0.85);

      text {
        font-size: 20rpx;
        color: #fff;
      }
    }

    &.add {
      border: 2rpx dashed #d8d2c6;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      background-color: #fbfaf7;

      .plus {
        font-size: 52rpx;
        color: $gds-text-light;
        line-height: 1;
      }

      .tip {
        font-size: 20rpx;
        color: $gds-text-light;
        margin-top: 8rpx;
      }
    }
  }

  .hint {
    display: block;
    font-size: 22rpx;
    color: $gds-text-light;
    margin-top: 4rpx;
  }
}
</style>
