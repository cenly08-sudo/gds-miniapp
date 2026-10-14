<template>
  <!-- 海报弹层 -->
  <view v-if="show" class="poster-mask" @tap="close">
    <view class="poster-body" @tap.stop>
      <canvas
        type="2d"
        id="gdsPosterCanvas"
        class="poster-canvas"
        :style="{ width: canvasW + 'px', height: canvasH + 'px' }"
      />

      <!-- 生成中 -->
      <view v-if="rendering" class="poster-loading">
        <text>海报生成中…</text>
      </view>

      <view v-else class="poster-actions">
        <view class="pa-btn ghost" @tap="close">关闭</view>
        <view class="pa-btn primary" @tap="saveToAlbum">保存到相册</view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, watch } from 'vue'

/**
 * 分享海报生成
 * props.data = { type, title, sub, price, cover, qrText, tags }
 * type: 'post' | 'food' | 'yard'
 */
const props = defineProps({
  show: { type: Boolean, default: false },
  data: { type: Object, default: () => ({}) },
})
const emit = defineEmits(['update:show'])

const canvasW = 375
const canvasH = 560
const rendering = ref(false)
let canvasEl = null
let ctx = null

function rpxToPx(n) {
  const dpr = uni.getSystemInfoSync().pixelRatio || 2
  return n * dpr
}

/** 文案自动换行 */
function wrapText(context, text, x, y, maxWidth, lineHeight) {
  const chars = String(text).split('')
  let line = ''
  let lines = 0
  for (let i = 0; i < chars.length; i++) {
    const test = line + chars[i]
    if (context.measureText(test).width > maxWidth && line) {
      context.fillText(line, x, y + lines * lineHeight)
      line = chars[i]
      lines++
      if (lines >= 3) { line += '…'; break }
    } else {
      line = test
    }
  }
  context.fillText(line, x, y + lines * lineHeight)
  return lines + 1
}

/** 圆角矩形 */
function roundRect(context, x, y, w, h, r) {
  context.beginPath()
  context.moveTo(x + r, y)
  context.arcTo(x + w, y, x + w, y + h, r)
  context.arcTo(x + w, y + h, x, y + h, r)
  context.arcTo(x, y + h, x, y, r)
  context.arcTo(x, y, x + w, y, r)
  context.closePath()
}

async function render() {
  rendering.value = true
  try {
    const dpr = uni.getSystemInfoSync().pixelRatio || 2
    const query = uni.createSelectorQuery()
    // 组件内查询需 in(this)
    query.select('#gdsPosterCanvas').fields({ node: true, size: true })

    const res = await new Promise((resolve) => {
      query.exec((r) => resolve(r && r[0]))
    })
    if (!res || !res.node) throw new Error('canvas 节点未就绪')

    const canvas = res.node
    canvasEl = canvas
    const context = canvas.getContext('2d')
    ctx = context
    canvas.width = canvasW * dpr
    canvas.height = canvasH * dpr
    context.scale(dpr, dpr)

    const d = props.data || {}
    const W = canvasW
    const H = canvasH

    /* 背景 */
    context.fillStyle = '#F7F4EC'
    context.fillRect(0, 0, W, H)

    /* 顶部绿色区块 */
    const headerH = 168
    const grad = context.createLinearGradient(0, 0, W, headerH)
    grad.addColorStop(0, '#2F6B4F')
    grad.addColorStop(1, '#24503A')
    context.fillStyle = grad
    roundRect(context, 0, 0, W, headerH + 24, 0)
    context.fill()
    context.fillRect(0, headerH - 24, W, 24)

    /* 品牌名 */
    context.fillStyle = 'rgba(255,255,255,0.92)'
    context.font = 'bold 22px sans-serif'
    context.textAlign = 'left'
    context.fillText('耕读社', 26, 46)

    context.font = '12px sans-serif'
    context.fillStyle = 'rgba(214,233,221,0.9)'
    context.fillText('耕以立身 · 读以明理', 26, 68)

    /* 类型标签 */
    const typeLabel = d.type === 'food' ? '健康食材' : d.type === 'yard' ? '耕读小院' : '耕读分享'
    const tagW = context.measureText(typeLabel).width + 20
    context.fillStyle = 'rgba(255,255,255,0.18)'
    roundRect(context, W - tagW - 26, 30, tagW, 26, 13)
    context.fill()
    context.fillStyle = '#fff'
    context.font = '13px sans-serif'
    context.textAlign = 'center'
    context.fillText(typeLabel, W - tagW / 2 - 26, 47)

    /* 主图（若有封面） */
    const imgTop = headerH - 44
    const imgH = 190
    const imgX = 26
    const imgW = W - 52
    let imgLoaded = false
    if (d.cover && /^(http|https|\/|wxfile|file)/.test(d.cover)) {
      try {
        const img = canvas.createImage()
        await new Promise((resolve, reject) => {
          img.onload = resolve
          img.onerror = reject
          img.src = d.cover
        })
        context.save()
        roundRect(context, imgX, imgTop, imgW, imgH, 14)
        context.clip()
        // cover 模式：裁剪居中
        const scale = Math.max(imgW / img.width, imgH / img.height)
        const dw = img.width * scale
        const dh = img.height * scale
        context.drawImage(img, imgX - (dw - imgW) / 2, imgTop - (dh - imgH) / 2, dw, dh)
        context.restore()
        imgLoaded = true
      } catch (e) {
        // 图片加载失败则跳过，用色块占位
      }
    }
    if (!imgLoaded) {
      context.fillStyle = '#E8F1EA'
      roundRect(context, imgX, imgTop, imgW, imgH, 14)
      context.fill()
      context.fillStyle = '#BCD5C5'
      context.font = '40px sans-serif'
      context.textAlign = 'center'
      context.fillText('🌿', W / 2, imgTop + imgH / 2 + 14)
    }

    /* 标题 */
    context.textAlign = 'left'
    context.fillStyle = '#2B2B26'
    context.font = 'bold 19px sans-serif'
    let y = imgTop + imgH + 44
    const titleLines = wrapText(context, d.title || '耕读社分享', 26, y, W - 52, 28)

    /* 副标题/摘要 */
    y += titleLines * 28 + 6
    context.fillStyle = '#7A766C'
    context.font = '13px sans-serif'
    const subLines = wrapText(context, d.sub || '', 26, y, W - 52, 21)

    /* 价格 */
    if (d.price) {
      y += subLines * 21 + 18
      context.fillStyle = '#B5713C'
      context.font = 'bold 24px sans-serif'
      context.fillText(`¥${d.price}`, 26, y)
    }

    /* 标签 */
    if (Array.isArray(d.tags) && d.tags.length) {
      y += 30
      let tx = 26
      context.font = '12px sans-serif'
      d.tags.slice(0, 4).forEach((t) => {
        const tw = context.measureText(t).width + 18
        if (tx + tw > W - 26) return
        context.fillStyle = '#E8F1EA'
        roundRect(context, tx, y - 14, tw, 24, 12)
        context.fill()
        context.fillStyle = '#1F4B37'
        context.textAlign = 'center'
        context.fillText(t, tx + tw / 2, y + 3)
        tx += tw + 8
      })
      context.textAlign = 'left'
    }

    /* 底部：二维码占位 + 引导文案 */
    const footY = H - 96
    context.fillStyle = '#EFEDE7'
    roundRect(context, 0, footY, W, 96, 0)
    context.fill()

    // 二维码占位框
    context.fillStyle = '#fff'
    roundRect(context, 26, footY + 18, 62, 62, 8)
    context.fill()
    context.strokeStyle = '#BCD5C5'
    context.lineWidth = 1
    roundRect(context, 26, footY + 18, 62, 62, 8)
    context.stroke()
    context.fillStyle = '#9C968B'
    context.font = '10px sans-serif'
    context.textAlign = 'center'
    context.fillText('长按识别', 57, footY + 54)
    context.fillText('小程序码', 57, footY + 68)

    context.textAlign = 'left'
    context.fillStyle = '#2B2B26'
    context.font = 'bold 14px sans-serif'
    context.fillText(d.qrText || '微信扫一扫 · 查看详情', 104, footY + 42)
    context.fillStyle = '#9C968B'
    context.font = '11px sans-serif'
    context.fillText('耕读社 · 社区内容 × 健康食材 × 耕读小院', 104, footY + 64)

    rendering.value = false
  } catch (e) {
    console.error('[poster] 生成失败', e)
    rendering.value = false
    uni.showToast({ title: '海报生成失败', icon: 'none' })
  }
}

function saveToAlbum() {
  if (!canvasEl) return
  uni.canvasToTempFilePath({
    canvas: canvasEl,
    success: (res) => {
      uni.saveImageToPhotosAlbum({
        filePath: res.tempFilePath,
        success: () => uni.showToast({ title: '已保存到相册', icon: 'success' }),
        fail: () => uni.showToast({ title: '保存失败，请授权相册权限', icon: 'none' }),
      })
    },
    fail: () => uni.showToast({ title: '导出失败', icon: 'none' }),
  })
}

function close() {
  emit('update:show', false)
}

/** 打开时渲染 */
watch(
  () => props.show,
  (v) => {
    if (v) {
      // 等 DOM 就绪
      setTimeout(() => render(), 60)
    }
  }
)
</script>

<style lang="scss" scoped>
.poster-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.72);
  z-index: 999;
  display: flex;
  align-items: center;
  justify-content: center;
}

.poster-body {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.poster-canvas {
  border-radius: 18rpx;
  background: #f7f4ec;
  box-shadow: 0 12rpx 48rpx rgba(0, 0, 0, 0.28);
}

.poster-loading {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 26rpx;
  background: rgba(0, 0, 0, 0.2);
  border-radius: 18rpx;
}

.poster-actions {
  display: flex;
  gap: 24rpx;
  margin-top: 36rpx;

  .pa-btn {
    padding: 18rpx 56rpx;
    border-radius: 999rpx;
    font-size: 28rpx;

    &.ghost {
      color: #fff;
      border: 1rpx solid rgba(255, 255, 255, 0.6);
    }
    &.primary {
      background: #2f6b4f;
      color: #fff;
      font-weight: 500;
    }
  }
}
</style>
