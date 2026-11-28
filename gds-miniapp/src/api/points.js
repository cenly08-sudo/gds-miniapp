/**
 * 工分体系 API（一期·累积版）
 * 工分 = 积分非币，只累积不兑换、不返利、不提现。全部走 points 云函数。
 */
import { cloudCall } from '@/utils/cloud'
import { hasCloud } from '@/utils/cloud-query'

/** 云端是否可用（非微信端返回 false，页面据此降级显示） */
export const pointsAvailable = hasCloud

/** 取账户 + 流水 + 规则 */
export const getPoints = (limit = 30) =>
  hasCloud() ? cloudCall('points', { action: 'get', limit }) : Promise.resolve(defaultResult())

/** 每日签到 */
export const checkin = () =>
  hasCloud() ? cloudCall('points', { action: 'checkin' }) : Promise.resolve({ ok: false, message: '当前环境暂不支持签到' })

/** 事件发放（预留：帖子/评论已在云函数服务端发放，前端无需调用；小院预定等后续启用） */
export const grantPoints = (type, bizId) =>
  hasCloud() ? cloudCall('points', { action: 'grant', type, bizId }) : Promise.resolve({ ok: false })

function defaultResult() {
  return {
    ok: true,
    account: { balance: 0, totalEarned: 0, level: 'new' },
    list: [],
    rules: {},
  }
}
