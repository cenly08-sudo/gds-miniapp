import request from '@/utils/request'

/** 微信/支付宝登录：code 换自定义登录态 */
export const loginApi = (data) => request({ url: '/users/login', method: 'POST', data })

/** 获取当前用户资料 */
export const getUserProfile = () => request({ url: '/users/me' })

/** 更新用户资料（昵称 / 简介 / 头像） */
export const updateUserProfile = (data) => request({ url: '/users/me', method: 'PUT', data })

/** 我的帖子 */
export const getMyPosts = () => request({ url: '/users/me/posts' })

/* ---------------- 邀请 / 分享奖励 ---------------- */

/** 获取邀请信息（邀请码 + 邀请数 + 累计奖励 + 钱包） */
export const getInviteInfo = () => request({ url: '/users/me/invite' })

/** 绑定推荐人（一次性，未绑定时生效） */
export const bindInviter = (inviteCode) =>
  request({ url: '/users/me/bind-inviter', method: 'POST', data: { inviteCode } })

/** 提现申请（满 50 元） */
export const withdraw = (amount) =>
  request({ url: '/users/me/wallet/withdraw', method: 'POST', data: { amount } })

/* ---------------- 空间访客模式（公开他人空间） ---------------- */

/** 查看任意用户的公开空间档案：getSpaceOwner('u2001') → GET /users/u2001 */
export const getSpaceOwner = (id) => request({ url: `/users/${id}` })

/** 查看任意用户的帖子：getUserPosts('u2001') → GET /users/u2001/posts */
export const getUserPosts = (id) => request({ url: `/users/${id}/posts` })
