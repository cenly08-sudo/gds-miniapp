// 转接人工客服（企微 · 微信客服）
import { CS_CONFIG } from '@/config/customer-service'
import { getStorage } from '@/utils/storage'

/**
 * 转接人工客服
 * - 已配置 WECHAT_KF_URL：拉起 wx.openCustomerServiceChat，由企微指定接待人接收（用户无需加好友）
 * - 未配置 / 调用失败：兜底展示企微号，引导用户复制后去微信添加
 * @param {{ context?: string }} [opts] 可选业务上下文（如订单号），预留给客服侧识别
 */
export function transferToHuman(opts = {}) {
  const { WEWORK_CORP_ID, WECHAT_KF_URL, CS_AGENT_WEWORK_ID, CS_AGENT_NAME } = CS_CONFIG

  if (WECHAT_KF_URL && typeof wx !== 'undefined' && wx.openCustomerServiceChat) {
    wx.openCustomerServiceChat({
      corpId: WEWORK_CORP_ID,
      extInfo: { url: WECHAT_KF_URL },
      success: () => {
        console.log('[cs] 已拉起微信客服会话')
      },
      fail: (err) => {
        console.warn('[cs] 微信客服拉起失败，走兜底', err)
        fallbackHuman(CS_AGENT_NAME, CS_AGENT_WEWORK_ID)
      },
    })
    return
  }
  // 未配置微信客服：兜底展示企微号
  fallbackHuman(CS_AGENT_NAME, CS_AGENT_WEWORK_ID)
}

function fallbackHuman(name, id) {
  if (!id) {
    uni.showToast({ title: '暂未配置人工客服', icon: 'none' })
    return
  }
  uni.showModal({
    title: '转人工客服',
    content: `人工客服「${name}」的企微号为：${id}\n可复制后前往微信添加好友咨询～`,
    confirmText: '复制企微号',
    cancelText: '稍后',
    success: (r) => {
      if (r.confirm) {
        uni.setClipboardData({
          data: id,
          success: () => uni.showToast({ title: '企微号已复制', icon: 'success' }),
        })
      }
    },
  })
}

/** 读取本地咨询记录条数（用于 FAB 展示「上次咨询 N 条」，证明记录已留存） */
export function getCsHistoryCount() {
  const saved = getStorage('gds_cs_chat_history')
  return Array.isArray(saved) ? saved.length : 0
}
