/**
 * 云开发环境共享鉴权函数（资源方必需，官方示例标准实现）
 * 调用方小程序 wx.cloud.init 访问共享环境时，会先调用本函数鉴权并取得权限。
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

exports.main = async (event, context) => {
  const { OPENID, APPID, UNIONID } = cloud.getWXContext()

  // 权限：数据库读写 / 存储 / 云函数 / 云调用 全开（内部团队环境，按需收紧）
  const permission = {
    read: true,
    write: true,
    storage: true,
    function: true,
    openapi: [],
  }

  return {
    userInfo: {
      openid: OPENID || '',
      appid: APPID || '',
      unionid: UNIONID || '',
    },
    permission,
  }
}
