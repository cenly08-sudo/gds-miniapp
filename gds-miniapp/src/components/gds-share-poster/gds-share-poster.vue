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

      <!-- 生成失败：给重试入口，否则用户只能关掉重开 -->
      <view v-else-if="failed" class="poster-actions">
        <view class="pa-btn ghost" @tap="close">关闭</view>
        <view class="pa-btn primary" @tap="render">重新生成</view>
      </view>

      <view v-else class="poster-actions">
        <view class="pa-btn ghost" @tap="close">关闭</view>
        <view class="pa-btn primary" @tap="saveToAlbum">保存到相册</view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, watch, nextTick, getCurrentInstance } from 'vue'
import { ensurePrivacyAuthorize } from '@/utils/privacy'
import { cloudCall } from '@/utils/cloud'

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

/** 设计稿基准尺寸 */
const DESIGN_W = 375
const DESIGN_H = 560

const canvasW = ref(DESIGN_W)
const canvasH = ref(DESIGN_H)
const rendering = ref(false)
const failed = ref(false)
let canvasEl = null
let ctx = null
const instance = getCurrentInstance()

/**
 * 画布按屏幕自适应，但绘制坐标恒按 375×560 设计稿，
 * 用 context.scale 整体缩放，保证小屏也完整不会被裁。
 */
function fitSize() {
  let winW = 375
  let winH = 640
  try {
    const info = uni.getSystemInfoSync() || {}
    winW = info.windowWidth || 375
    winH = info.windowHeight || 640
  } catch (e) {
    /* 忽略 */
  }
  let w = Math.min(winW - 48, 375)
  let h = (w * DESIGN_H) / DESIGN_W
  const maxH = winH - 200 // 给底部按钮留位置
  if (h > maxH) {
    h = maxH
    w = (h * DESIGN_W) / DESIGN_H
  }
  canvasW.value = Math.round(w)
  canvasH.value = Math.round(h)
}

/** 把各种形态的封面地址规整成 canvas 能画的 URL */
async function resolveCover(raw) {
  const src = String(raw || '').trim()
  if (!src) return ''
  if (src.startsWith('cloud://')) {
    try {
      const r = await uni.cloud.getTempFileURL({ fileList: [src] })
      const item = r && r.fileList && r.fileList[0]
      return item && item.tempFileURL ? item.tempFileURL : ''
    } catch (e) {
      return ''
    }
  }
  if (/^(https?:\/\/|wxfile:\/\/|file:\/\/|\/)/.test(src)) return src
  return ''
}

async function resolveQrCode(raw, foodId) {
  const src = String(raw || '').trim()
  if (src) {
    if (src.startsWith('cloud://')) {
      try {
        const r = await uni.cloud.getTempFileURL({ fileList: [src] })
        const item = r && r.fileList && r.fileList[0]
        return item && item.tempFileURL ? item.tempFileURL : ''
      } catch (e) {
        return ''
      }
    }
    if (/^(https?:\/\/|wxfile:\/\/|file:\/\/|\/)/.test(src)) return src
  }
  if (!foodId) return ''
  try {
    // 开发者工具运行的是 develop，预览是 trial，正式版是 release。
    // 固定传 trial 会导致模拟器生成小程序码失败（微信返回 -604101）。
    let envVersion = 'develop'
    try {
      const account = typeof wx !== 'undefined' && wx.getAccountInfoSync
        ? wx.getAccountInfoSync()
        : null
      const current = account && account.miniProgram && account.miniProgram.envVersion
      if (['develop', 'trial', 'release'].includes(current)) envVersion = current
    } catch (e) {
      /* 使用 develop 兜底 */
    }
    const r = await cloudCall('generateMiniProgramCode', { foodId, envVersion })
    const fileId = r && (r.fileID || (r.data && r.data.fileID))
    if (!fileId) return ''
    const temp = await uni.cloud.getTempFileURL({ fileList: [fileId] })
    const item = temp && temp.fileList && temp.fileList[0]
    return item && item.tempFileURL ? item.tempFileURL : ''
  } catch (e) {
    console.warn('[poster] 小程序码获取失败', e && (e.message || e))
    return ''
  }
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

async function getCanvasNode(retries = 6) {
  for (let i = 0; i < retries; i++) {
    await new Promise((resolve) => setTimeout(resolve, i === 0 ? 0 : 120))
    const query = uni.createSelectorQuery().in(instance)
    query.select('#gdsPosterCanvas').fields({ node: true, size: true })
    const res = await new Promise((resolve) => {
      query.exec((r) => resolve(r && r[0]))
    })
    if (res && res.node) return res.node
  }
  return null
}

async function render() {
  if (rendering.value) return
  rendering.value = true
  failed.value = false
  fitSize()
  try {
    const dpr = uni.getSystemInfoSync().pixelRatio || 2
    // 真机上弹层节点挂载存在时序差，重试查询，避免偶发「无法生成海报」。
    const canvas = await getCanvasNode()
    if (!canvas) throw new Error('canvas 节点未就绪，请重试')
    canvasEl = canvas
    const context = canvas.getContext('2d')
    ctx = context
    canvas.width = canvasW.value * dpr
    canvas.height = canvasH.value * dpr
    // 物理 dpr × 设计稿→实际画布 的缩放
    context.scale((dpr * canvasW.value) / DESIGN_W, (dpr * canvasH.value) / DESIGN_H)

    const d = props.data || {}
    const W = DESIGN_W
    const H = DESIGN_H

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
    const coverSrc = await resolveCover(d.cover)
    const qrSrc = await resolveQrCode(d.qrCode, d.foodId)
    if (coverSrc) {
      try {
        const img = canvas.createImage()
        await new Promise((resolve, reject) => {
          img.onload = resolve
          img.onerror = reject
          img.src = coverSrc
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
        console.warn('[poster] 商品图片加载失败', e && (e.message || e))
        uni.showToast({ title: '商品图片加载失败，已生成无图海报', icon: 'none', duration: 2200 })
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
      context.fillText(`¥${String(d.price)}`, 26, y)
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

    // 真实小程序码：生成失败时明确显示“暂不可用”，不再伪装成可扫码二维码
    context.fillStyle = '#fff'
    roundRect(context, 26, footY + 18, 62, 62, 8)
    context.fill()
    if (qrSrc) {
      try {
        const qr = canvas.createImage()
        await new Promise((resolve, reject) => {
          qr.onload = resolve
          qr.onerror = reject
          qr.src = qrSrc
        })
        context.drawImage(qr, 28, footY + 20, 58, 58)
      } catch (e) {
        console.warn('[poster] 小程序码图片加载失败', e && (e.message || e))
      }
    }
    if (!qrSrc) {
      context.strokeStyle = '#D9C7A0'
      context.lineWidth = 1
      roundRect(context, 26, footY + 18, 62, 62, 8)
      context.stroke()
      context.fillStyle = '#9C968B'
      context.font = '9px sans-serif'
      context.textAlign = 'center'
      context.fillText('小程序码暂不可用', 57, footY + 54)
    }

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
    failed.value = true
    uni.showToast({ title: e && e.message ? e.message : '海报生成失败，请重试', icon: 'none', duration: 2200 })
  }
}

/**
 * 保存到相册
 * 授权被拒时不再只弹一句 toast —— 引导用户去设置页打开相册权限，
 * 否则用户会以为「海报生成有问题」，实际上只是没授权。
 */
async function saveToAlbum() {
  if (!canvasEl) return
  // saveImageToPhotosAlbum 是隐私接口（相册写入），先确认平台级授权
  const allowed = await ensurePrivacyAuthorize()
  if (!allowed) return
  uni.canvasToTempFilePath({
    canvas: canvasEl,
    success: (res) => {
      uni.saveImageToPhotosAlbum({
        filePath: res.tempFilePath,
        success: () => uni.showToast({ title: '已保存到相册', icon: 'success' }),
        fail: (err) => {
          // 首次拒绝授权后会弹系统框，用户再选拒绝才会走到这里
          if (err && /auth deny|authorize|deny|拒绝/i.test(err.errMsg || '')) {
            uni.showModal({
              title: '需要相册权限',
              content: '保存海报需要先允许「保存到相册」，是否前往设置开启？',
              confirmText: '去设置',
              cancelText: '取消',
              success: (r) => {
                if (r.confirm) {
                  uni.openSetting({
                    success: (s) => {
                      if (s.authSetting && s.authSetting['scope.writePhotosAlbum']) {
                        // 授权回来直接重试一次，省得用户再点一遍
                        saveToAlbum()
                      }
                    },
                  })
                }
              },
            })
          } else {
            uni.showToast({ title: '保存失败，请稍后重试', icon: 'none' })
          }
        },
      })
    },
    fail: () => uni.showToast({ title: '导出失败，请重试', icon: 'none' }),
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
      // 等弹层完成挂载和布局；真机 selector 查询比开发者工具更慢
      nextTick(() => setTimeout(() => render(), 120))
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
