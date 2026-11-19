// 跨端 tab / 普通页跳转工具
// 背景：H5 端把「我的空间」也作为 tabBar 页（共 6 个）；
//       小程序端受微信 tabBar 上限（5 个）约束，「我的空间」不是 tab（共 5 个）。
// 因此同一个页面（/pages/space/space）在两端一个是 tab、一个不是，
// 且 tabBar 页不能带参数跳转，参数需经 storage 中转。

const TAB_MP = [
  '/pages/index/index',
  '/pages/plaza/plaza',
  '/pages/food/index/food-index',
  '/pages/yard/index/yard-index',
  '/pages/mine/mine',
]
const TAB_H5 = [...TAB_MP, '/pages/space/space']
const IS_H5 = process.env.UNI_PLATFORM === 'h5'

const STORAGE_KEY = 'tab_nav_params'

export function isTabPage(url) {
  return (IS_H5 ? TAB_H5 : TAB_MP).includes(url)
}

/** 跳转彻底失败：别静默，给提示 + 可定位日志 */
function reportJumpFail(url, err) {
  console.error('[gds] 页面跳转失败', url, err)
  uni.showToast({ title: '页面打开失败，请重试', icon: 'none' })
}

// 跳转：目标是 tabBar 页则用 switchTab（参数经 storage 中转），否则 navigateTo
// ⚠️ 同一页面在两端可能一个是 tab、一个不是（如「我的空间」H5 是 tab，小程序不是），
//    所以两个方向都做一次反向兜底，避免平台差异导致点击「毫无反应」。
export function openTab(url, params) {
  const qs =
    params && Object.keys(params).length
      ? '?' +
        Object.entries(params)
          .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
          .join('&')
      : ''

  const asTab = isTabPage(url)
  // 诊断埋点：区分「没进 openTab」与「进了但跳转失败」（排查完可删）
  console.log('[gds] openTab →', url, asTab ? 'switchTab' : 'navigateTo')

  if (asTab) {
    if (params && Object.keys(params).length) {
      uni.setStorageSync(STORAGE_KEY, { url, params })
    }
    uni.switchTab({
      url,
      success: () => console.log('[gds] switchTab OK', url),
      fail: (err) => {
        console.warn('[gds] switchTab 失败，回退 navigateTo', url, err)
        uni.navigateTo({ url: url + qs, fail: (e2) => reportJumpFail(url, e2) })
      },
    })
  } else {
    uni.navigateTo({
      url: url + qs,
      success: () => console.log('[gds] navigateTo OK', url),
      fail: (err) => {
        // switchTab 不能带 query，参数经 storage 中转
        console.warn('[gds] navigateTo 失败，回退 switchTab', url, err)
        if (params && Object.keys(params).length) {
          uni.setStorageSync(STORAGE_KEY, { url, params })
        }
        uni.switchTab({ url, fail: (e2) => reportJumpFail(url, e2) })
      },
    })
  }
}

// 在 tabBar 页的 onShow 中调用，消费 openTab 中转的参数（返回 params 或 null）
export function consumeTabParam(url) {
  const p = uni.getStorageSync(STORAGE_KEY)
  if (p && p.url === url) {
    uni.removeStorageSync(STORAGE_KEY)
    return p.params || null
  }
  return null
}
