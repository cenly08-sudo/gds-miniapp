/**
 * 微信云函数：文本同步内容审核（security.msgSecCheck）
 *
 * 与 backend/utils/media-check.js 的 submitTextCheck 是同一件事的两条通道：
 *   - 云函数走 cloud.openapi，不用自己管 access_token，也免域名备案 → **微信端首选**
 *   - Node 后端走 HTTP API，给支付宝 / APP / H5 端兜底
 * 两边返回口径完全一致：{ pass, suggest, label, labelText, error }
 *
 * 调用：
 *   wx.cloud.callFunction({
 *     name: 'msgSecCheck',
 *     data: { content: '一段文字', scene: 3 }
 *   })
 *
 * 返回：
 *   { ok: true, data: { pass, suggest, label, labelText, error, degraded } }
 *
 * ⚠️ 与图片/音频（mediaCheckAsync 异步回调）不同，文本是**同步**接口：
 *    请求回来就有结论，所以它可以直接当发布前的拦截点用。
 *
 * ⚠️ 口径三条铁律：
 *    1. 87014（内容违规）= 结论，不是故障 → pass:false、error:false
 *    2. 其他报错 / 云函数异常 = 故障 → pass:false、error:true（调用方提示重试，不放行）
 *    3. suggest 不是 pass / risky / review 之一 → 一律按 review 处理，绝不默认放行
 *
 * ⚠️ 部署前置：config.json 声明了 security.msgSecCheck 权限，上传时一并带上；
 *    若云开发控制台看不到，手动在「配置 → 权限」补上。
 */

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

/** 场景值：1 资料 2 评论 3 论坛 4 社交日志（帖子/评论类 UGC 用 3） */
const SCENE = { profile: 1, comment: 2, forum: 3, social: 4 }

/** 微信违规标签 → 中文说明（后台展示用，让管理员知道为什么被拦） */
const LABEL_TEXT = {
  100: '正常',
  10001: '广告',
  20001: '时政',
  20002: '色情',
  20003: '辱骂',
  20006: '违法犯罪',
  20008: '欺诈',
  20012: '低俗',
  20013: '版权',
  21000: '其他',
}

/** 微信侧单次文本上限：2500 字（v2 口径），超了直接拒 */
const MAX_LEN = 2500

exports.main = async (event) => {
  const { content = '', scene = SCENE.forum } = event || {}
  const { OPENID } = cloud.getWXContext()
  const text = String(content || '').trim()

  if (!text) {
    return { ok: true, data: { pass: true, suggest: 'pass', skipped: true } }
  }
  if (text.length > MAX_LEN) {
    return {
      ok: true,
      data: { pass: false, suggest: 'risky', labelText: `内容超过 ${MAX_LEN} 字，请精简后重试` },
    }
  }

  try {
    // 有 openid 走 v2（多一层用户维度，命中更准）；拿不到就退回 v1，只传 content
    const payload = OPENID
      ? { content: text, version: 2, scene: Number(scene) || SCENE.forum, openid: OPENID }
      : { content: text }

    const res = await cloud.openapi.security.msgSecCheck(payload)

    // wx-server-sdk 会把 errcode 转成 errCode，两种都兜
    const errCode = res.errCode !== undefined ? res.errCode : res.errcode

    if (errCode) {
      if (errCode === 87014) {
        // 内容违规 —— 是结论，不是故障
        return { ok: true, data: { pass: false, suggest: 'risky', labelText: '内容含违规信息' } }
      }
      console.error('[msgSecCheck] 调用失败:', errCode, res.errMsg || res.errmsg || '')
      return { ok: true, data: { pass: false, error: true, code: errCode, message: '文本审核服务异常' } }
    }

    const result = res.result || {}
    const suggest = String(result.suggest || '').toLowerCase()
    const label = Number(result.label) || 0

    // 未知结论一律转 review，绝不默认放行
    const safeSuggest = ['pass', 'risky', 'review'].includes(suggest) ? suggest : 'review'

    return {
      ok: true,
      data: {
        pass: safeSuggest === 'pass',
        suggest: safeSuggest,
        label,
        labelText: LABEL_TEXT[label] || (label ? '其他' : ''),
        prob: Number(result.prob || 0),
      },
    }
  } catch (e) {
    // 云函数侧异常（含 87014 的 throw 形态）：先判断是否违规
    const code = e && (e.errCode !== undefined ? e.errCode : e.errcode)
    if (code === 87014) {
      return { ok: true, data: { pass: false, suggest: 'risky', labelText: '内容含违规信息' } }
    }
    console.error('[msgSecCheck] 异常:', (e && e.message) || e)
    return {
      ok: true,
      data: { pass: false, error: true, message: (e && e.message) || '文本审核异常' },
    }
  }
}
