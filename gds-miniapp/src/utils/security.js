/**
 * 内容安全（提审前必接，微信 UGC 类目硬要求）
 *
 * 分两条线，别搞混：
 *   1. 文本  —— 同步。发布前调 checkText()，不合格直接拦住不让发。
 *   2. 图片/音频 —— **异步**，只能「先存后检」。微信的 mediaCheckAsync
 *      提交后 30 分钟内才回调，没有同步返回、也没有主动查询接口。
 *      所以流程是：文件先落库（auditStatus=pending）→ 提交审核 →
 *      立刻告诉用户发布成功 → 回调到了再决定放行还是下架。
 *      ⚠️ 绝不能让用户卡在 loading 上等图片审核结果。
 *
 * 关键点：
 * 1. 调用失败默认转人工（review），既不误杀也不默认放行
 * 2. 不阻断 UI，只返回状态，由业务方决定提示方式
 * 3. 真实环境必须在后端二次校验（前端可被绕过）
 */

import { USE_MOCK, USE_UPLOAD } from '@/env'
import request from '@/utils/request'

/** 高频违规词黑名单（兜底用，覆盖微信 UGC 常见雷区） */
const FORBIDDEN_PATTERNS = [
  // 政治敏感
  '法轮功', '六四', '天安门事件', '反动', '颠覆国家',
  // 色情低俗
  '色情', '裸聊', '约炮', '一夜情', '援交', '色情服务', '做爱', '性交',
  // 赌博
  '赌博', '百家乐', '澳门威尼斯', '网赌', '博彩', '老虎机', '时时彩',
  // 毒品
  '毒品', '冰毒', '海洛因', '摇头丸', '大麻', 'k粉', '麻古',
  // 暴力
  '恐怖袭击', '自杀方法', '杀人方法', '自制炸弹', '枪支贩卖',
  // 金融诈骗
  '刷单', '套现', '高利贷', '裸贷', '重金求子', '代孕',
  // 广告引流
  '加微信', '加我微信', '微商代理', '点击链接', 'www\\.', 'https?://(?!gds-miniapp\\.com)',
]

/** 长度上限（防止超长文本刷接口） */
const MAX_LEN = 5000

/**
 * 检测文本是否合规
 * @param {string} text 待检测文本
 * @returns {Promise<{pass: boolean, reason?: string}>}
 */
export const checkText = async (text) => {
  const t = (text || '').trim()
  if (!t) return { pass: false, reason: '内容不能为空' }
  if (t.length > MAX_LEN) return { pass: false, reason: `内容不能超过 ${MAX_LEN} 字` }

  if (USE_MOCK) {
    return mockCheckText(t)
  }
  return realCheckText(t)
}

function mockCheckText(t) {
  for (const p of FORBIDDEN_PATTERNS) {
    if (new RegExp(p, 'i').test(t)) {
      return { pass: false, reason: '内容含敏感词，请修改后重试' }
    }
  }
  return { pass: true }
}

/**
 * 真实文本审核（非 mock）
 *
 * ⚠️ 这里踩过一个致命的坑，别再踩回去：
 *    上一版调的是 wx.checkTextSecurity —— **小程序端根本没有这个 API**。
 *    结果真机上 typeof wx.checkTextSecurity === 'undefined' → 直接抛 TypeError
 *    → 被 catch 当成「审核服务不可用」→ fail-closed → **任何帖子都发不出去**。
 *    微信的文本审核只有两条路：云函数 cloud.openapi.security.msgSecCheck，
 *    或服务端 HTTP /wxa/msg_sec_check。前端直连是不存在的。
 *
 * 三级链路（从上到下，能用哪个用哪个）：
 *   1. 本地词库预筛  —— 命中直接拦，省一次网络往返，也让接口挂了时还有底线
 *   2. 微信端云函数 msgSecCheck（不用管 access_token，微信端首选）
 *   3. 自建后端 /security/text/check（支付宝 / APP / H5 端走这条）
 *
 * 降级口径（与后端 submitTextCheck 保持一致）：
 *   - 明确违规（risky）      → 拦
 *   - 接口报错               → 拦（提示重试，不让未审内容过）
 *   - 未配置微信审核（skipped）→ 放行（不能因为没配审核就不让人发帖）
 *   - 三条路全不通           → 以本地词库结论为准 + 标记 degraded 告警
 *     （前端可被绕过，硬关卡是服务端的那道二次校验，不是这里）
 */
async function realCheckText(t) {
  // ① 本地词库：命中直接拦，不必浪费一次网络请求
  const local = mockCheckText(t)
  if (!local.pass) return local

  // ② 微信端：云函数
  try {
    const viaCloud = await tryCloudTextCheck(t)
    if (viaCloud) return viaCloud
  } catch (e) {
    console.warn('[gds-security] 云函数文本审核异常：', e.message)
  }

  // ③ 其他端 / 云函数不可用：自建后端
  try {
    const r = await request({
      url: '/security/text/check',
      method: 'POST',
      data: { content: t, scene: 3 },
    })
    if (r && typeof r.pass === 'boolean') {
      if (r.pass) return { pass: true }
      // error=true 是「服务不可用」，其余是「内容有问题」，提示语要分开
      return {
        pass: false,
        reason: r.error
          ? '内容安全校验服务暂时不可用，请稍后重试'
          : `内容未通过安全审核${r.labelText ? '：' + r.labelText : ''}`,
      }
    }
  } catch (e) {
    console.warn('[gds-security] 后端文本审核不可用：', e.message)
  }

  // ④ 全不通：本地词库已经过了，放行但留痕
  console.warn('[gds-security] 文本机审全链路不可用，已按本地词库结论放行（服务端仍会二次校验）')
  return { pass: true, degraded: true }
}

/**
 * 云函数通道
 * @returns {Promise<{pass, reason?}|null>} null = 不可用，交给下一级
 */
async function tryCloudTextCheck(t) {
  if (typeof wx === 'undefined' || !wx.cloud) return null
  try {
    const { cloudCall } = await import('@/utils/cloud')
    const r = await cloudCall('msgSecCheck', { content: t, scene: 3 })
    const d = (r && r.data) || {}
    if (typeof d.pass !== 'boolean') return null
    if (d.pass) return { pass: true }
    return {
      pass: false,
      reason: d.error
        ? '内容安全校验服务暂时不可用，请稍后重试'
        : `内容未通过安全审核${d.labelText ? '：' + d.labelText : ''}`,
    }
  } catch (e) {
    // 云函数不存在 / 没权限 / 网络挂了 —— 都算「不可用」，降级到后端
    console.warn('[gds-security] 云函数 msgSecCheck 不可用：', e.message)
    return null
  }
}

/**
 * 图片本地预检（同步，不做内容判违规）
 *
 * ⚠️ 为什么这里不判断「图片是否违规」：微信没有同步的图片审核接口。
 *    文本能同步审（云函数 msgSecCheck），图片只能走 mediaCheckAsync（异步回调）。
 *    所以本函数只做「值不值得送审」的前置过滤，真正的违规判定在
 *    submitMediaAudit() → 微信回调。
 *
 * @param {string} imagePath 本地路径或网络 URL
 * @returns {Promise<{pass: boolean, reason?: string}>}
 */
export const checkImage = async (imagePath) => {
  if (!imagePath || typeof imagePath !== 'string') return { pass: false, reason: '图片路径无效' }
  // 过小的文件多半是坏图或空白图，送审没意义还会占额度
  if (imagePath.length < 8) return { pass: false, reason: '图片路径异常' }
  return { pass: true }
}

/* ================================================================== *
 * 图片 / 音频异步审核（先存后检）
 * ================================================================== */

/**
 * 提交媒体审核。三种结果都算「调用成功」：
 *   pass    → 无媒体文件，无需审核
 *   pending → 已提交，等回调
 *   review  → 转人工（未配审核 / 提交失败 / 模型给不出结论）
 *
 * ⚠️ 本函数不抛异常、不返回失败 —— 审核是兜底手段，不是发布的前置阻塞。
 *    提交失败也只是降级成 review，用户那边照常发布成功。
 *
 * @param {object} opts
 * @param {string} opts.targetType 'post' | 'goods' | 'yard' | 'review' | 'avatar'
 * @param {string} opts.targetId   业务对象 id
 * @param {Array}  opts.items      [{ fileKey?, url?, mediaType: 'image'|'audio' }]
 * @param {string} opts.openid     内容所属用户 openid（微信侧要求）
 * @returns {Promise<{ok: boolean, auditStatus: string, mode: string, tasks?: Array}>}
 */
export async function submitMediaAudit({ targetType = '', targetId = '', items = [], openid = '' } = {}) {
  if (!targetType || !targetId) {
    return { ok: false, auditStatus: 'pass', mode: 'skipped', message: '缺少 targetType / targetId' }
  }
  const list = (items || []).filter((it) => it && (it.fileKey || it.url || it.mediaUrl))
  if (!list.length) {
    return { ok: true, auditStatus: 'pass', mode: 'skipped', message: '无媒体文件，无需机审' }
  }

  const payload = {
    targetType,
    targetId,
    openid,
    items: list.map((it) => ({
      fileKey: it.fileKey || '',
      mediaUrl: it.url || it.mediaUrl || '',
      mediaType: it.mediaType || 'image',
    })),
  }

  // mock 阶段：走统一 request（被 mockDispatch 拦截，模拟审核流转）
  if (USE_MOCK) {
    try {
      const r = await request({ url: '/security/media/submit', method: 'POST', data: payload })
      return { ok: true, ...r }
    } catch (e) {
      return { ok: true, auditStatus: 'review', mode: 'fallback', message: '审核提交失败，已转人工' }
    }
  }

  // 微信端：优先云函数 —— 云函数调 openapi 不需要自己管 access_token，
  // 也不要求回调域名已备案，是微信端最省事的上线路径
  const viaCloud = await tryCloudMediaCheck(payload)
  if (viaCloud) return viaCloud

  // 支付宝 / APP / H5，或云函数不可用 → 回落自建后端
  try {
    const r = await request({ url: '/security/media/submit', method: 'POST', data: payload })
    return { ok: true, ...r }
  } catch (e) {
    console.warn('[gds-security] 审核提交失败，转人工：', e.message)
    return { ok: true, auditStatus: 'review', mode: 'fallback', message: '审核提交失败，已转人工审核' }
  }
}

/**
 * 云函数通道。失败返回 null，由调用方回落后端 —— 不在这里抛错
 */
async function tryCloudMediaCheck(payload) {
  if (!USE_UPLOAD) return null
  if (typeof wx === 'undefined' || !wx.cloud) return null
  try {
    const { cloudCall } = await import('@/utils/cloud')
    const { buildUrl } = await import('@/utils/upload')
    const r = await cloudCall('mediaCheck', {
      items: payload.items.map((it) => ({
        mediaUrl: it.mediaUrl || (it.fileKey ? buildUrl(it.fileKey) : ''),
        mediaType: it.mediaType,
      })),
    })
    const tasks = (r && r.data && r.data.tasks) || []
    const okTasks = tasks.filter((t) => t.ok && t.traceId)

    // 关键一步：微信回调统一推给后端，后端必须知道 trace_id 对应哪条内容，
    // 所以把云函数拿到的 traceId 回传登记一次。登记失败不影响发布。
    if (okTasks.length) {
      const byUrl = new Map(payload.items.map((it) => [it.mediaUrl, it]))
      try {
        await request({
          url: '/security/media/register',
          method: 'POST',
          data: {
            targetType: payload.targetType,
            targetId: payload.targetId,
            traces: okTasks.map((t) => {
              const src = byUrl.get(t.mediaUrl) || {}
              return {
                traceId: t.traceId,
                fileKey: src.fileKey || '',
                mediaType: src.mediaType || 'image',
              }
            }),
          },
        })
      } catch (e) {
        console.warn('[gds-security] 审核任务登记失败（回调可能对不上号）：', e.message)
      }
    }

    return {
      ok: true,
      auditStatus: (r && r.data && r.data.auditStatus) || 'pending',
      mode: 'cloud',
      tasks,
    }
  } catch (e) {
    console.warn('[gds-security] 云函数审核提交失败，回落后端：', e.message)
    return null
  }
}

/**
 * 查询某个业务对象的聚合审核状态
 * 查不到视为放行 —— 宁可漏拦一次，也不要因为接口抖动把正常内容藏了
 * @param {string} targetType
 * @param {string} targetId
 * @returns {Promise<{status: string, labels?: string[]}>}
 */
export async function queryAuditStatus(targetType, targetId) {
  if (!targetType || !targetId) return { status: 'pass' }
  try {
    const r = await request({ url: `/security/target/${targetType}/${targetId}`, method: 'GET' })
    return r && r.status ? r : { status: 'pass' }
  } catch (e) {
    return { status: 'pass' }
  }
}

/**
 * 从一组业务数据里收集要送审的媒体
 * 帖子的 images + audio 形态不一，这里统一成 { fileKey, url, mediaType }
 * @param {{images?: string[], audio?: object}} source
 */
export function collectMedia(source = {}) {
  const out = []
  for (const img of source.images || []) {
    if (typeof img === 'string' && img) out.push({ url: img, mediaType: 'image' })
  }
  const a = source.audio
  if (a && (a.url || a.fileKey)) {
    out.push({ url: a.url || '', fileKey: a.fileKey || '', mediaType: 'audio' })
  }
  return out
}
