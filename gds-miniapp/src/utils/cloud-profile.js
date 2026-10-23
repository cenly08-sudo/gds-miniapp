/**
 * 个人资料云端读写（wx.cloud 直连 userProfile 云函数）
 *
 * 为什么单独一层：
 *   骨架期 PUT /users/me 落到前端 mock 内存里，重启即丢 —— 表现为「提示保存成功，
 *   重新进入又变回原样」。这里绕过 mock 直接写云数据库 users 集合。
 *
 * 设计：只做「尽力而为」，任何失败都返回 null，由调用方降级到本地 mock，
 *       保证支付宝 / H5 / 未开通云环境时功能不崩。
 */
export function cloudAvailable() {
  return typeof wx !== 'undefined' && wx.cloud && typeof wx.cloud.callFunction === 'function'
}

function call(action, patch) {
  return new Promise((resolve) => {
    if (!cloudAvailable()) {
      resolve(null)
      return
    }
    const data = { action }
    if (patch) data.patch = patch
    wx.cloud.callFunction({
      name: 'userProfile',
      data,
      success: (res) => {
        const r = res && res.result
        if (r && r.ok && r.user) resolve(r.user)
        else resolve(null)
      },
      fail: () => resolve(null),
    })
  })
}

/** 取云端档案（不存在会自动创建）；不可用返回 null */
export const cloudGetProfile = () => call('get')

/** 保存字段到云端（白名单在云函数侧）；成功返回合并后的档案，失败返回 null */
export const cloudSaveProfile = (patch) => call('save', patch)
