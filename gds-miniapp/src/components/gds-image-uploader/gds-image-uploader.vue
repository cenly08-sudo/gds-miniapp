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

      <view v-if="uploading" class="cell add busy">
        <text class="plus">{{ progress }}%</text>
        <text class="tip">上传中</text>
      </view>

      <view v-else-if="list.length < max" class="cell add" @tap="choose">
        <text class="plus">＋</text>
        <text class="tip">{{ list.length }}/{{ max }}</text>
      </view>
    </view>
    <text v-if="hint" class="hint">{{ hint }}</text>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { pickImages, uploadImages } from '@/api/upload'

const props = defineProps({
  list: { type: Array, default: () => [] },
  max: { type: Number, default: 9 },
  hint: { type: String, default: '' },
  showCoverFlag: { type: Boolean, default: true },
})
const emit = defineEmits(['update:list', 'change'])

/** 上传中状态：把「＋」格子替换成进度格子，用户看得见在动 */
const uploading = ref(false)
const progress = ref(0)

async function choose() {
  const remain = props.max - props.list.length
  if (remain <= 0 || uploading.value) return

  const paths = await pickImages({ count: remain })
  if (!paths.length) return // 用户取消

  uploading.value = true
  progress.value = 0
  try {
    let uploaded = paths
    // uploadImages 在「未开启真上传」时会原样返回本地路径，
    // 所以这里不需要判断模式 —— 组件对两种状态一视同仁
    const r = await uploadImages(paths, {
      onProgress: (p) => (progress.value = p),
    })
    uploaded = r.urls
    if (r.failed.length) {
      const first = r.failed[0] && r.failed[0].error
      const detail = first && (first.message || first.errMsg)
      // 不再只显示“几张失败”：真机排障必须把云函数/COS的实际原因暴露出来。
      uni.showToast({
        title: detail ? `上传失败：${detail}` : `${r.failed.length} 张上传失败`,
        icon: 'none',
        duration: 4000,
      })
    }
    if (uploaded.length) {
      const next = props.list.concat(uploaded)
      emit('update:list', next)
      emit('change', next)
    }
  } catch (e) {
    uni.showToast({ title: (e && e.message) || '上传失败，请重试', icon: 'none' })
  } finally {
    uploading.value = false
    progress.value = 0
  }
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

      &.busy {
        border-style: solid;
        border-color: #cfe0d5;
        background-color: #f1f7f3;

        .plus {
          font-size: 34rpx;
          color: $gds-primary;
        }

        .tip {
          color: $gds-primary;
        }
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
