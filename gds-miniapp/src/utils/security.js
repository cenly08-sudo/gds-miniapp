/**
 * 内容安全（提审前必接，微信 UGC 类目硬要求）
 *
 * - 真实环境：企业主体可直接调 wx.checkTextSecurity（前端调用，有调用额度）；
 *              个人/敏感场景推荐走云函数 msgSecCheck。
 * - 骨架期（USE_MOCK=true）：本地关键词黑名单 + 长度限制做兜底，方便流程跑通。
 *
 * 关键点：
 * 1. 调用失败默认通过（避免误杀——后端还有人工审核兜底）
 * 2. 不阻断 UI，只返回 {pass, reason}，由业务方决定 toast 还是降级提示
 * 3. 真实环境建议在后端二次校验（防前端绕过）
 */

import { USE_MOCK } from '@/env'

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

function realCheckText(t) {
  return new Promise((resolve) => {
    try {
      wx.checkTextSecurity({
        content: t,
        success: (res) => {
          if (res && res.result && res.result.label === 100) {
            // label 100 = 正常
            resolve({ pass: true })
          } else if (res && res.result && res.result.label === 200) {
            resolve({ pass: false, reason: '内容含违规信息，请修改' })
          } else if (res && res.result && res.result.label === 300) {
            resolve({ pass: false, reason: '内容存在安全风险，请修改' })
          } else {
            // 未知 label 视作疑似
            resolve({ pass: false, reason: '内容需进一步审核' })
          }
        },
        fail: (err) => {
          // 失败不阻断（避免误杀，后端还有人工审核兜底）
          console.warn('[gds-security] checkTextSecurity 失败，降级放行：', err)
          resolve({ pass: true })
        },
      })
    } catch (e) {
      console.warn('[gds-security] checkTextSecurity 异常，降级放行：', e)
      resolve({ pass: true })
    }
  })
}

/**
 * 检测图片（骨架期 stub，接云函数前可降级为人工审核）
 * @param {string} imagePath 本地路径或网络 URL
 */
export const checkImage = async (imagePath) => {
  if (!imagePath) return { pass: false, reason: '图片路径无效' }
  if (USE_MOCK) {
    // mock 阶段：默认通过，由 mgmt-posts 后台人工审核兜底
    return { pass: true }
  }
  return new Promise((resolve) => {
    try {
      wx.checkImageSecurity({
        imagePath,
        success: (res) => {
          if (res && res.result && res.result.label === 100) resolve({ pass: true })
          else resolve({ pass: false, reason: '图片含违规信息' })
        },
        fail: (err) => {
          console.warn('[gds-security] checkImageSecurity 失败，降级放行：', err)
          resolve({ pass: true })
        },
      })
    } catch (e) {
      resolve({ pass: true })
    }
  })
}
