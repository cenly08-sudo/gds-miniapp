/**
 * 微信云函数：提交图片 / 音频内容审核
 *
 * 与 backend/utils/media-check.js 是同一件事的两条通道：
 *   - 云函数走 cloud.openapi，不用自己管 access_token，也免域名备案 → 微信端首选
 *   - Node 后端走 HTTP API，给支付宝 / APP / H5 端兜底
 * 两边的状态口径完全一致（pass / risky / review），回调统一由后端接收。
 *
 * 调用：
 *   wx.cloud.callFunction({
 *     name: 'mediaCheck',
 *     data: {
 *       items: [
 *         { mediaUrl: 'https://cdn.xxx.com/ugc/img/a.jpg', mediaType: 'image' },
 *         { mediaUrl: 'https://cdn.xxx.com/ugc/audio/b.mp3', mediaType: 'audio' }
 *       ],
 *       scene: 3
 *     }
 *   })
 *
 * 返回：
 *   { ok: true, data: { tasks: [{ mediaUrl, traceId, ok, status }], submitted, failed } }
 *
 * ⚠️ 拿到 traceId 后记得告诉后端（POST /security/media/register），
 *    否则回调到达时后端不知道这个 trace_id 属于哪条内容。
 *
 * ⚠️ 部署前置：本函数目录下的 config.json 声明了 openapi 权限，
 *    上传时一并带上；若云开发控制台里看不到权限，手动在「配置 → 权限」补
 *    security.mediaCheckAsync。
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

/** media_type：1 音频、2 图片 */
const MEDIA_TYPE = { audio: 1, image: 2 }

/** 并发数：太大会触发微信侧频率限制 */
const CONCURRENCY = 3

exports.main = async (event) => {
  const { items = [], scene = 3 } = event || {}
  const { OPENID } = cloud.getWXContext()

  const list = Array.isArray(items) ? items.filter((it) => it && (it.mediaUrl || it.fileKey)) : []
  if (!list.length) {
    return {
      ok: true,
      message: '没有需要审核的媒体文件',
      data: { tasks: [], submitted: 0, failed: 0 },
    }
  }

  const tasks = []
  const queue = list.slice()

  const worker = async () => {
    while (queue.length) {
      const it = queue.shift()
      const mediaUrl = it.mediaUrl || ''
      const mediaType = MEDIA_TYPE[it.mediaType] || MEDIA_TYPE.image

      if (!mediaUrl) {
        tasks.push({ mediaUrl: '', ok: false, status: 'review', error: '缺少 mediaUrl' })
        continue
      }

      try {
        const res = await cloud.openapi.security.mediaCheckAsync({
          mediaUrl,
          mediaType,
          version: 2,
          scene: Number(scene) || 3,
          openid: OPENID || '',
        })

        // wx-server-sdk 会把 errcode/trace_id 转成 errCode/traceId，两种都兜一下
        const errCode = res.errCode !== undefined ? res.errCode : res.errcode
        const traceId = res.traceId || res.trace_id || ''

        if (errCode !== 0 || !traceId) {
          tasks.push({
            mediaUrl,
            ok: false,
            status: 'review',
            error: `${errCode} ${res.errMsg || res.errmsg || ''}`.trim(),
          })
        } else {
          tasks.push({ mediaUrl, traceId, ok: true, status: 'pending' })
        }
      } catch (e) {
        // 提交失败一律转人工，绝不阻断用户发布
        console.warn('[mediaCheck] 提交失败:', e && e.message)
        tasks.push({ mediaUrl, ok: false, status: 'review', error: (e && e.message) || '提交异常' })
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, list.length) }, worker))

  const submitted = tasks.filter((t) => t.ok).length
  return {
    ok: true,
    message: `已提交 ${submitted} / ${tasks.length} 个媒体文件审核`,
    data: {
      tasks,
      submitted,
      failed: tasks.length - submitted,
      // 有任一未提交成功的 → 整体降级转人工，避免漏审
      auditStatus: submitted === tasks.length ? 'pending' : 'review',
    },
  }
}
