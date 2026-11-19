/**
 * 上传路由：COS 直传凭证签发
 *
 * 设计原则：服务端只签凭证，不碰文件流。
 * 用户的图片/音频从手机直连 COS，GB 级流量不经过这台服务器——
 * 这是这个模块存在的全部意义。
 *
 * 路由：
 *   GET  /upload/config   探活：COS 是否已配置（前端据此决定走真上传还是降级）
 *   POST /upload/policy   签发 PostObject 凭证（15 分钟、单 key、限大小）
 *
 * 环境变量（backend/.env，勿提交仓库）：
 *   COS_SECRET_ID / COS_SECRET_KEY / COS_BUCKET / COS_REGION
 *   COS_CDN_DOMAIN（可选，配了就用 CDN 域名拼 URL）
 */
const express = require('express')
const { auth } = require('../middleware/auth')
const router = express.Router()

const {
  BIZ_RULES,
  DEFAULT_EXPIRES,
  readConfig,
  isConfigured,
  buildFileUrl,
  signPostPolicy,
} = require('../utils/cos-sign')

/**
 * 取当前用户 id
 * 只信任 auth 中间件从 Authorization: Bearer <jwt> 解出的 req.user，
 * 绝不接受前端传入的 userId / query.userId / x-user-id —— 否则用户可以
 * 伪造成别人的 id，把文件写进别人的目录。
 * 与云函数 getUploadToken 的口径保持一致：userId 一律取服务端身份。
 */
function currentUserId(req) {
  return (req.user && req.user.id) || 'anon'
}

/* GET /upload/config —— 前端启动时探活，决定走真上传还是本地降级 */
router.get('/upload/config', (req, res) => {
  const cfg = readConfig()
  res.json({
    configured: isConfigured(cfg),
    cdnDomain: cfg.cdnDomain || '',
    region: cfg.region || '',
    expiresIn: DEFAULT_EXPIRES,
    bizRules: Object.keys(BIZ_RULES).map((k) => ({
      biz: k,
      exts: BIZ_RULES[k].exts,
      maxSize: BIZ_RULES[k].maxSize,
    })),
  })
})

/* POST /upload/policy —— 签发直传凭证（auth：key 前缀取自服务端身份，不认前端传值） */
router.post('/upload/policy', auth, (req, res) => {
  const { biz, ext, size } = req.body || {}
  const userId = currentUserId(req)

  if (!isConfigured()) {
    // 401 会触发前端清登录态，这里用 503 + 明确文案，让问题一眼可见
    return res.status(503).json({
      code: 503,
      message:
        'COS 尚未配置，无法签发上传凭证。请在 backend/.env 补齐 ' +
        'COS_SECRET_ID / COS_SECRET_KEY / COS_BUCKET / COS_REGION 后重启服务。',
      data: null,
    })
  }

  try {
    const sign = signPostPolicy({ biz, ext, size, userId })
    return res.json({
      code: 0,
      message: 'ok',
      data: {
        url: sign.url,
        key: sign.key,
        formData: sign.formData,
        expiresAt: sign.expiresAt,
        fileUrl: sign.fileUrl,
      },
    })
  } catch (e) {
    const status = e.code === 'INVALID_PARAM' ? 400 : 500
    return res.status(status).json({ code: status, message: e.message, data: null })
  }
})

/* POST /upload/sign-url —— 由 key 反查可访问 URL（后台展示、老数据兼容用） */
router.post('/upload/sign-url', auth, (req, res) => {
  const keys = req.body && req.body.keys
  const list = Array.isArray(keys) ? keys : [keys]
  res.json({
    code: 0,
    message: 'ok',
    data: list.map((k) => ({ key: k, url: buildFileUrl(k) })),
  })
})

module.exports = router
