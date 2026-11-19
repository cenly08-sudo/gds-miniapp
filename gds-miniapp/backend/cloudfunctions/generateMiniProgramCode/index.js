/**
 * 为分享海报生成真实小程序码，并保存到云存储。
 * 仅接受商品详情页参数，避免把任意页面暴露给外部生成接口。
 */
const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const MAX_SCENE = 32

exports.main = async (event = {}) => {
  const foodId = String(event.foodId || '').trim()
  const envVersion = ['develop', 'trial', 'release'].includes(event.envVersion) ? event.envVersion : 'trial'
  if (!foodId) return { ok: false, code: 'MISSING_FOOD_ID', message: '缺少商品 ID' }
  if (foodId.length > MAX_SCENE) return { ok: false, code: 'INVALID_FOOD_ID', message: '商品 ID 无效' }

  try {
    const result = await cloud.openapi.wxacode.getUnlimited({
      scene: `id=${foodId}`,
      page: 'pages/food/detail/food-detail',
      checkPath: false,
      envVersion,
      width: 280,
      autoColor: false,
      lineColor: { r: 31, g: 75, b: 55 },
      isHyaline: false,
    })
    const rawBuffer = result && result.buffer
    const buffer = rawBuffer ? Buffer.from(rawBuffer) : (Buffer.isBuffer(result) ? result : null)
    if (!buffer || !buffer.length) throw new Error('微信未返回小程序码')

    const uploaded = await cloud.uploadFile({
      cloudPath: `poster-qrcode/food/${foodId}.jpg`,
      fileContent: buffer,
    })
    if (!uploaded || !uploaded.fileID) throw new Error('小程序码保存失败')

    return { ok: true, fileID: uploaded.fileID }
  } catch (e) {
    console.error('[generateMiniProgramCode] failed', e && e.message)
    return {
      ok: false,
      code: e && (e.errCode || e.code) || 'QR_CODE_FAILED',
      message: '商品小程序码生成失败，请稍后重试',
    }
  }
}
