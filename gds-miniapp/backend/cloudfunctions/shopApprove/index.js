/**
 * 微信云函数：店铺申请审核
 * 入参：{ applicationId, action: 'approve' | 'reject', reason?: '资质不符' }
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { applicationId, action, reason } = event || {}

  // 鉴权：仅 admin
  const meRes = await db.collection('users').where({ openid: OPENID }).limit(1).get()
  if (!meRes.data.length || meRes.data[0].role !== 'admin') {
    return { ok: false, code: 403, message: '需要 admin 权限' }
  }
  const admin = meRes.data[0]
  const now = Date.now()

  const appRes = await db.collection('shop_applications').doc(applicationId).get()
  if (!appRes.data) return { ok: false, code: 404, message: '申请不存在' }
  if (appRes.data.status !== 'pending') return { ok: false, code: 409, message: '该申请已处理' }

  if (action === 'approve') {
    await db.collection('shop_applications').doc(applicationId).update({
      data: { status: 'approved', approved_at: now },
    })
    await db.collection('users').where({ _id: appRes.data.user_id }).update({
      data: { shop_status: 'open', updated_at: now },
    })
    await pushLog(admin, '审核通过店铺申请', appRes.data.name)
    return { ok: true, message: '已通过' }
  }

  if (action === 'reject') {
    await db.collection('shop_applications').doc(applicationId).update({
      data: { status: 'rejected', reject_reason: reason || '资质不符', rejected_at: now },
    })
    await db.collection('users').where({ _id: appRes.data.user_id }).update({
      data: { shop_status: 'rejected', updated_at: now },
    })
    await pushLog(admin, '拒绝店铺申请', appRes.data.name)
    return { ok: true, message: '已拒绝' }
  }

  return { ok: false, code: 400, message: 'action 必须为 approve 或 reject' }
}

async function pushLog(admin, action, target) {
  await db.collection('admin_logs').add({
    data: {
      _id: 'l' + Date.now() + Math.floor(Math.random() * 1000),
      actor_id: admin._id,
      actor_name: admin.nickname,
      action,
      target: target || '',
      created_at: Date.now(),
    },
  })
}
