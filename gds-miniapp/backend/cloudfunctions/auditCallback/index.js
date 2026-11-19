/**
 * 微信云函数：内容审核结果回调接收（路线 A · 云函数 URL 化）
 * ============================================================================
 * 为什么需要它
 * ----------------------------------------------------------------------------
 * mediaCheckAsync 是「提交后 30 分钟内回调」的异步审核：提交走云函数
 * `mediaCheck`（cloud.openapi），但微信的回调是统一推到小程序后台配置的
 * 「消息推送 URL」。真机上没有公网 Node 后端，所以回调此前落在 Node
 * 后端 /security/callback/wechat 的逻辑根本收不到 —— 审核闭环是断的。
 *
 * 本函数把那套回调逻辑搬进云函数，并开 HTTP 访问服务拿到腾讯云默认域名
 * （已备案、无需自有域名），填进小程序后台「消息推送」。
 *
 * 职责（对应 Node 后端 routes/security.js 的 callback + recordResult）：
 *   1. GET  —— 微信配置消息推送时的服务器验证：校验 signature，原样回 echostr
 *   2. POST —— 接收审核回调 XML，验签 → 解析 → 按 trace_id 找任务
 *              → 更新任务状态 → 重算聚合 → 回写业务对象（risky 下架）
 *
 * 铁律（沿用项目既定口径，勿改）：
 *   - 先回 success 再处理：HTTP 访问服务下先返回 200，业务用 waitUntil 之外的
 *     同步流程处理；微信超时会重推，所以处理必须幂等（同一 trace_id 不重复
 *     下架/放行）。
 *   - 未知结论一律 review（normalizeSuggest），绝不默认 pass。
 *   - 验签：WX_CALLBACK_TOKEN 必须与小程序后台消息推送填的 Token 完全一致。
 *     未配置时跳过校验（仅开发期）；生产务必配置。
 *
 * 集合（与 Node 后端 / auditAdmin 完全同源）
 *   audit_tasks         _id = traceId               单条媒体任务
 *   audit_target_state  _id = `${type}:${id}`       业务对象聚合状态
 *
 * 环境变量
 *   WX_CALLBACK_TOKEN   消息推送 Token（验签用，必配）
 */
const cloud = require('wx-server-sdk')
const crypto = require('crypto')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const TASK_COLLECTION = 'audit_tasks'
const STATE_COLLECTION = 'audit_target_state'
const MAX_LIMIT = 200

/** targetType → 业务集合 + 业务主键（与 audit-apply.js / auditAdmin 同口径） */
const TARGETS = {
  post: { cloud: 'posts', key: 'id' },
  goods: { cloud: 'foods', key: 'id' },
  yard: { cloud: 'yards', key: 'id' },
  review: { cloud: 'reviews', key: 'id' },
}

/* -------------------------------------------------------------------------- *
 * 内联自 media-check.js 的纯函数（云函数 zip 不带 backend/utils，无法 require）
 * -------------------------------------------------------------------------- */
const SUGGEST = { PASS: 'pass', RISKY: 'risky', REVIEW: 'review' }
const LABEL_TEXT = {
  100: '正常', 10001: '广告', 20001: '时政', 20002: '色情', 20003: '辱骂',
  20006: '违法犯罪', 20008: '欺诈', 20012: '低俗', 20013: '版权', 21000: '其他',
}

function normalizeSuggest(s) {
  if (s === SUGGEST.PASS || s === SUGGEST.RISKY || s === SUGGEST.REVIEW) return s
  return SUGGEST.REVIEW
}

function parseXml(xml, depth = 0) {
  const out = {}
  if (depth > 6 || typeof xml !== 'string') return out
  const re = /<([A-Za-z_][\w]*)>([\s\S]*?)<\/\1>/g
  let m
  while ((m = re.exec(xml))) {
    let val = m[2]
    const cdata = val.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/)
    if (cdata) val = cdata[1]
    else if (/<[A-Za-z_][\w]*>/.test(val)) {
      out[m[1]] = parseXml(val, depth + 1)
      continue
    }
    out[m[1]] = val
  }
  return out
}

function parseCallback(xml) {
  const root = parseXml(xml).xml || {}
  const detail = root.detail && typeof root.detail === 'object' ? root.detail : {}
  const result = root.result && typeof root.result === 'object' ? root.result : {}
  const suggest = String(detail.suggest || result.suggest || '').toLowerCase()
  const label = String(detail.label || result.label || '')
  const labelNum = Number(label) || 0
  return {
    traceId: root.trace_id || '',
    appid: root.appid || '',
    event: root.Event || '',
    suggest: normalizeSuggest(suggest),
    label,
    labelText: LABEL_TEXT[labelNum] || (labelNum ? '其他' : ''),
    errcode: Number(root.errcode || 0),
    errmsg: root.errmsg || '',
    detailErrcode: Number(detail.errcode || 0),
  }
}

function verifySignature({ signature, timestamp, nonce, token }) {
  if (!token) return { ok: true, skipped: true } // 未配 token 跳过（开发期）
  if (!signature || !timestamp || !nonce) return { ok: false, reason: '缺少签名参数' }
  const str = [token, String(timestamp), String(nonce)].sort().join('')
  const calc = crypto.createHash('sha1').update(str).digest('hex')
  return { ok: calc === signature, reason: calc === signature ? '' : '签名不匹配' }
}

/* -------------------------------------------------------------------------- *
 * 回写业务对象（复刻 audit-apply.js 云端段）
 * -------------------------------------------------------------------------- */
async function applyToBusiness(targetType, targetId, status) {
  const cfg = TARGETS[targetType]
  if (!cfg || !targetId) return { applied: false, reason: '不支持的对象或缺少 id' }
  if (!['pass', 'pending', 'review', 'risky'].includes(status)) {
    return { applied: false, reason: '未知状态: ' + status }
  }
  const risky = status === 'risky'
  const patch = { auditStatus: status, auditUpdatedAt: Date.now() }
  if (targetType === 'post') {
    patch.status = risky ? 'rejected' : status === 'pass' ? 'approved' : 'pending'
  }
  if (risky && targetType !== 'post') {
    patch.onSale = false
    patch.onShelf = false
    patch.on_shelf = false
    patch.status = 'rejected'
  }
  try {
    const r = await db.collection(cfg.cloud).where({ [cfg.key]: targetId }).update({ data: patch })
    return { applied: ((r && r.stats && r.stats.updated) || 0) > 0 }
  } catch (e) {
    console.warn('[auditCallback] 回写业务对象失败:', targetType, targetId, (e && e.message) || e)
    return { applied: false, reason: (e && e.message) || String(e) }
  }
}

/** 重算某对象的聚合状态（取最严结论），返回最终状态 */
async function recompute(targetType, targetId) {
  const r = await db.collection(TASK_COLLECTION)
    .where({ targetType, targetId })
    .limit(MAX_LIMIT)
    .get()
  const tasks = r.data || []
  let status = 'pass'
  const rank = { pass: 0, pending: 1, review: 2, risky: 3 }
  const labels = []
  tasks.forEach((t) => {
    const s = t.status || t.auditStatus || 'pass'
    if ((rank[s] || 0) > (rank[status] || 0)) status = s
    if (t.labelText && t.labelText !== '正常') labels.push(t.labelText)
  })
  const docId = `${targetType}:${targetId}`
  const data = {
    targetType, targetId, status,
    labels: [...new Set(labels)], count: tasks.length, updatedAt: Date.now(),
  }
  const exist = await db.collection(STATE_COLLECTION).doc(docId).get().catch(() => ({ data: null }))
  if (exist && exist.data) {
    await db.collection(STATE_COLLECTION).doc(docId).update({ data })
  } else {
    await db.collection(STATE_COLLECTION).add({ data: Object.assign({ _id: docId }, data) })
  }
  return status
}

/**
 * 记录回调结论 → 回写业务
 * 幂等：task 不存在（未登记/别处产生）时忽略并告警；重复回调 update 同值不产生副作用。
 */
async function recordResult({ traceId, status, label, labelText }) {
  const tRes = await db.collection(TASK_COLLECTION).doc(traceId).get().catch(() => ({ data: null }))
  const task = tRes && tRes.data
  if (!task) {
    console.warn('[auditCallback] trace_id 不在任务表（未登记或非本环境）:', traceId)
    return null
  }
  await db.collection(TASK_COLLECTION).doc(traceId).update({
    data: { status, label: label || task.label || '', labelText: labelText || task.labelText || '', source: 'machine', updatedAt: Date.now() },
  })
  const finalStatus = await recompute(task.targetType, task.targetId)
  const applied = await applyToBusiness(task.targetType, task.targetId, finalStatus)
  return { task, finalStatus, applied }
}

/* -------------------------------------------------------------------------- *
 * HTTP 响应封装（HTTP 访问服务要求 { statusCode, headers, body }）
 * -------------------------------------------------------------------------- */
function respond(statusCode, body, contentType) {
  return {
    statusCode,
    headers: {
      'Content-Type': contentType || 'text/plain; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
    },
    body,
  }
}

exports.main = async (event) => {
  const e = event || {}
  const method = String(e.httpMethod || 'GET').toUpperCase()
  const q = e.queryStringParameters || {}
  const token = process.env.WX_CALLBACK_TOKEN || ''

  // 1) 验签（GET 验证与 POST 回调都要验）
  const sig = verifySignature({
    signature: q.signature, timestamp: q.timestamp, nonce: q.nonce, token,
  })
  if (!sig.ok) {
    console.warn('[auditCallback] 验签失败:', sig.reason)
    return respond(403, 'invalid signature')
  }

  // 2) GET：配置消息推送时微信发来验证，原样回显 echostr
  if (method === 'GET') {
    return respond(200, q.echostr || '')
  }

  // 3) POST：接收审核结果。先回 success，业务处理放 finally 之前同步跑完；
  //    任何异常都不影响给微信的 200（避免重推），只记日志。
  if (method === 'POST') {
    try {
      let xml = typeof e.body === 'string' ? e.body : ''
      if (e.isBase64Encoded && xml) xml = Buffer.from(xml, 'base64').toString('utf8')
      const r = parseCallback(xml)
      if (!r.traceId) {
        console.warn('[auditCallback] 回调缺少 trace_id，忽略')
      } else {
        const out = await recordResult({
          traceId: r.traceId,
          status: r.suggest,
          label: r.label,
          labelText: r.labelText,
        })
        if (out) {
          console.log(
            `[auditCallback] ${r.traceId} → ${r.suggest}` +
            `${r.labelText ? '(' + r.labelText + ')' : ''} ` +
            `[${out.task.targetType}:${out.task.targetId}] 聚合=${out.finalStatus}`
          )
        }
      }
    } catch (err) {
      console.error('[auditCallback] 处理异常:', err && (err.stack || err.message))
    }
    return respond(200, 'success')
  }

  return respond(200, 'success')
}
