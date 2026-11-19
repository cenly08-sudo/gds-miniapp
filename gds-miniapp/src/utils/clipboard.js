/**
 * 剪切板写入（统一隐私授权口径）
 *
 * uni.setClipboardData 属微信隐私接口，在 __usePrivacyCheck__ 开启后，
 * 调用前必须确保用户已同意平台《用户隐私保护指引》，否则接口被禁用或静默失败。
 * 这里统一兜一层，业务侧只管调 copyText，不要再直接调 uni.setClipboardData。
 *
 * 非微信端 / 老基础库（< 2.32.3）/ 用户已同意时，ensurePrivacyAuthorize()
 * 直接放行，不会产生额外弹窗；用户拒绝时它自身已给出 toast，这里静默返回即可。
 *
 * 后台《用户隐私保护指引》须已勾选「剪切板」，见 docs/用户隐私保护指引-正文.md。
 */
import { ensurePrivacyAuthorize } from '@/utils/privacy'

/**
 * 复制文本到系统剪切板
 * @param {string} text 要复制的文本
 * @param {string} [toast] 成功提示文案；传空字符串则不提示
 * @param {'success'|'none'} [icon='none'] 成功提示图标
 * @returns {Promise<boolean>} 是否写入成功（用户拒绝授权时为 false）
 */
export async function copyText(text, toast = '', icon = 'none') {
  const allowed = await ensurePrivacyAuthorize()
  if (!allowed) return false

  return new Promise((resolve) => {
    uni.setClipboardData({
      data: text == null ? '' : String(text),
      success: () => {
        if (toast) uni.showToast({ title: toast, icon })
        resolve(true)
      },
      fail: () => {
        uni.showToast({ title: '复制失败，请重试', icon: 'none' })
        resolve(false)
      },
    })
  })
}
