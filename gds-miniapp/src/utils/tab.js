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

// 跳转：目标是 tabBar 页则用 switchTab（参数经 storage 中转），否则 navigateTo
export function openTab(url, params) {
  if (isTabPage(url)) {
    if (params && Object.keys(params).length) {
      uni.setStorageSync(STORAGE_KEY, { url, params })
    }
    uni.switchTab({ url })
  } else {
    const qs =
      params && Object.keys(params).length
        ? '?' +
          Object.entries(params)
            .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
            .join('&')
        : ''
    uni.navigateTo({ url: url + qs })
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
