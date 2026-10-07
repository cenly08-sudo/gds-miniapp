import request from '@/utils/request'

/** 微信/支付宝登录：code 换自定义登录态 */
export const loginApi = (data) => request({ url: '/users/login', method: 'POST', data })

/** 获取当前用户资料 */
export const getUserProfile = () => request({ url: '/users/me' })

/** 更新用户资料（昵称 / 简介 / 头像） */
export const updateUserProfile = (data) => request({ url: '/users/me', method: 'PUT', data })

/** 我的帖子 */
export const getMyPosts = () => request({ url: '/users/me/posts' })
