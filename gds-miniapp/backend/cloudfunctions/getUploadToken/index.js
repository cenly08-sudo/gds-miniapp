/**
 * 微信云函数：签发 COS 直传凭证
 *
 * 为什么要有这个：小程序上线后，wx.request 的合法域名必须已备案。
 * 走云函数就没有这个约束，是微信端最快的上线路径；而支付宝/APP 端
 * 走自建 Node 后端（backend/routes/upload.js）——两边共用同一份签名逻辑。
 *
 * 调用：wx.cloud.callFunction({ name: 'getUploadToken', data: { biz: 'img', ext: 'jpg' } })
 *
 * 返回：{ ok, data: { url, key, formData, expiresAt, fileUrl } }
 *
 * 部署前置：
 *   云开发控制台 → 该云函数 → 配置 → 环境变量，加：
 *     COS_SECRET_ID / COS_SECRET_KEY / COS_BUCKET / COS_REGION
 *     COS_CDN_DOMAIN（可选）
 *   改完环境变量需要重新部署一次才生效。
 *
 * ⚠️ 安全：userId 一律取 OPENID，绝不接受前端传入，否则用户可以
 *    伪造成别人的 id，把文件写进别人的目录。
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const { isConfigured, readConfig, signPostPolicy, DEFAULT_EXPIRES } = require('./_shared/cos-sign')

exports.main = async (event) => {
  const { biz, ext, size } = event || {}
  const { OPENID } = cloud.getWXContext()
  // Web 后台通过 webAdmin 内部转发时，使用已验明的管理员绑定 openid。
  // 小程序直调仍使用云函数上下文 OPENID。
  const uploadUserId = (event && event.__openid) || OPENID || 'anon'

  if (!isConfigured()) {
    const cfg = readConfig()
    const miss = ['secretId', 'secretKey', 'bucket', 'region'].filter((k) => !cfg[k])
    console.warn('[getUploadToken] COS 未配置，缺少：', miss.join(' / '))
    return {
      ok: false,
      code: 'COS_NOT_CONFIGURED',
      message: `COS 未配置（缺少 ${miss.join(' / ')}）。请在云函数环境变量里补齐后重新部署。`,
    }
  }

  try {
    const sign = signPostPolicy({
      biz,
      ext,
      size,
      userId: uploadUserId,
      config: readConfig(),
    })
    return {
      ok: true,
      message: 'ok',
      data: {
        url: sign.url,
        key: sign.key,
        formData: sign.formData,
        expiresAt: sign.expiresAt,
        fileUrl: sign.fileUrl,
      },
    }
  } catch (e) {
    console.warn('[getUploadToken] 签发失败：', e.message)
    return { ok: false, code: e.code || 'SIGN_FAILED', message: e.message }
  }
}

/** 供前端探活用：不做上传，只回答「配好了没」 */
exports.DEFAULT_EXPIRES = DEFAULT_EXPIRES
