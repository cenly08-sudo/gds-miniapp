/**
 * 内容安全 API 层（业务入口）
 *
 * 分工：
 *   utils/security.js —— 能力层：文本同步检测 + 媒体异步送审 + 状态查询
 *   api/security.js   —— 业务语义：从「帖子 / 商品 / 院子」对象里挑出要送审的媒体
 *
 * 页面里通常只需要一行：
 *   const post = await createPost(form)
 *   auditPost(post)          // 不 await —— 送审是后台的事，别让用户等
 */

import {
  AUDIT_STATUS,
  AUDIT_STATUS_META,
  auditMeta,
  isVisibleToOthers,
  isAuditInFlight,
  auditSelfTip,
} from '@/constants'
import { submitMediaAudit, queryAuditStatus, collectMedia } from '@/utils/security'

/* 常量透传：页面从 api 层 import 一处即可 */
export {
  AUDIT_STATUS,
  AUDIT_STATUS_META,
  auditMeta,
  isVisibleToOthers,
  isAuditInFlight,
  auditSelfTip,
}

/**
 * 帖子送审（图片 + 背景音乐）
 * 不 await 也安全：内部已做全链路兜底，最差不放行也只是转人工
 * @param {{id: string, images?: string[], audio?: object}} post
 */
export async function auditPost(post) {
  if (!post || !post.id) return { ok: false, auditStatus: AUDIT_STATUS.PASS, message: '缺少帖子 id' }
  return submitMediaAudit({
    targetType: 'post',
    targetId: post.id,
    items: collectMedia(post),
  })
}

/**
 * 商品送审（主图 + 详情图）
 * @param {{id: string, images?: string[]}} goods
 */
export async function auditGoods(goods) {
  if (!goods || !goods.id) return { ok: false, auditStatus: AUDIT_STATUS.PASS, message: '缺少商品 id' }
  return submitMediaAudit({
    targetType: 'goods',
    targetId: goods.id,
    items: collectMedia({ images: goods.images }),
  })
}

/**
 * 院子送审（封面 + 图集 + 背景音乐）
 * @param {{id: string, images?: string[], cover?: string, bgm?: string}} yard
 */
export async function auditYard(yard) {
  if (!yard || !yard.id) return { ok: false, auditStatus: AUDIT_STATUS.PASS, message: '缺少院子 id' }
  const images = (yard.images && yard.images.length ? yard.images : [yard.cover]).filter(Boolean)
  return submitMediaAudit({
    targetType: 'yard',
    targetId: yard.id,
    items: collectMedia({ images, audio: yard.bgm ? { url: yard.bgm } : null }),
  })
}

/**
 * 用户资料送审（头像 / 空间背景图）
 * @param {string} userId
 * @param {{avatar?: string, spaceBg?: string}} profile
 */
export async function auditProfile(userId, profile = {}) {
  if (!userId) return { ok: false, auditStatus: AUDIT_STATUS.PASS, message: '缺少用户 id' }
  const images = [profile.avatar, profile.spaceBg].filter(Boolean)
  return submitMediaAudit({
    targetType: 'avatar',
    targetId: userId,
    items: collectMedia({ images }),
  })
}

/** 查询聚合审核状态 */
export const fetchAuditStatus = queryAuditStatus

export default {
  auditPost,
  auditGoods,
  auditYard,
  auditProfile,
  fetchAuditStatus,
  AUDIT_STATUS,
  AUDIT_STATUS_META,
  auditMeta,
  isVisibleToOthers,
  isAuditInFlight,
  auditSelfTip,
}
