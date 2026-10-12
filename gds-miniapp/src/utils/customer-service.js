// 转接人工客服：微信客服（官方）优先，失败/未配置 → 真人客服兜底（有序列表）
import { CS_CONFIG } from '@/config/customer-service'
import { openHumanAgents } from '@/store/cs'
import { getStorage } from '@/utils/storage'

/**
 * 转接人工客服
 * - 已配置 WECHAT_KF_URL：拉起 wx.openCustomerServiceChat，由企微指定接待人接收（用户无需加好友）
 * - 未配置 / 调用失败：真人客服兜底，按 CS_CONFIG.HUMAN_AGENTS 顺序展示（尹志辉=首选，岑德东=备选）
 */
export function transferToHuman() {
  const { WEWORK_CORP_ID, WECHAT_KF_URL } = CS_CONFIG

  if (WECHAT_KF_URL && typeof wx !== 'undefined' && wx.openCustomerServiceChat) {
    wx.openCustomerServiceChat({
      corpId: WEWORK_CORP_ID,
      extInfo: { url: WECHAT_KF_URL },
      success: () => {
        console.log('[cs] 已拉起微信客服会话')
      },
      fail: (err) => {
        console.warn('[cs] 微信客服拉起失败，转真人客服兜底', err)
        openHumanAgents()
      },
    })
    return
  }
  // 未配置微信客服：直接走真人客服兜底
  openHumanAgents()
}

/** 读取本地咨询记录条数（用于 FAB 展示「上次咨询 N 条」，证明记录已留存） */
export function getCsHistoryCount() {
  const saved = getStorage('gds_cs_chat_history')
  return Array.isArray(saved) ? saved.length : 0
}
