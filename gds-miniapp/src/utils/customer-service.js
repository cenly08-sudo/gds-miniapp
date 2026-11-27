// 转接人工客服：微信客服（官方）优先，失败/未配置 → 真人客服兜底（有序列表）
import { CS_CONFIG } from '@/config/customer-service'
import { openHumanAgents, agentSheetMounted } from '@/store/cs'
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

  // 原生 modal 保底：App.vue 的全局组件在小程序端不渲染，部分页面没挂 <gds-cs-agents>。
  // 客服页已挂弹层组件会响应 showHumanAgents；这里再弹 modal 会双弹，故用标记让组件接管时跳过。
  const agents = CS_CONFIG.HUMAN_AGENTS || []
  const configured = agents.filter((a) => a.weixin || a.wework)
  if (!configured.length) {
    uni.showModal({ title: '人工客服', content: '客服联系方式待配置，请稍后再试。', showCancel: false })
    return
  }
  const lines = configured.map(
    (a, i) => `${i === 0 ? '【首选】' : '【备选】'}${a.name}\n微信：${a.weixin || '未配置'}\n企微：${a.wework || '未配置'}`
  )
  // 标记已弹组件：客服页组件 onMounted 时置 true，这里延迟判断，避免客服页双弹
  setTimeout(() => {
    if (agentSheetMounted.value) return
    uni.showModal({
      title: '人工客服联系方式',
      content: lines.join('\n\n') + '\n\n（复制号码后到微信搜索添加即可咨询）',
      showCancel: false,
      confirmText: '知道了',
    })
  }, 350)
}

/** 读取本地咨询记录条数（用于 FAB 展示「上次咨询 N 条」，证明记录已留存） */
export function getCsHistoryCount() {
  const saved = getStorage('gds_cs_chat_history')
  return Array.isArray(saved) ? saved.length : 0
}
