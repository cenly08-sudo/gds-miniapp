/**
 * 内容安全路由
 *
 *  /security/config            探活：微信审核是否已配置
 *  /security/media/submit      提交图片/音频异步审核（业务侧发布后调用）
 *  /security/callback/wechat   接收微信消息推送的审核结果（公网可达，配在小程序后台）
 *  /security/status/:traceId   查询单条任务状态（前端轮询用）
 *  /security/target/:type/:id  查询某个内容对象的聚合审核状态
 *  /security/review/:traceId   人工复核（后台用，覆盖机审结论）—— 需 admin
 *  /security/target/:type/:id/review  按内容批量复核 —— 需 admin
 *
 * 人工复核 = 决定内容放行/下架，属管理动作，必须服务端鉴权（auth + adminOnly）。
 *
 * ⚠️ 「先存后检」是本模块的骨架：
 *    发布接口不该等审核结果。提交审核是「尽力而为」——
 *    微信没配、网络挂了、接口报错，一律降级成 review（转人工），
 *    用户那边照常发布成功。审核是兜底手段，不是发布的前置阻塞条件。
 *
 * ⚠️ 存储：审核任务已落「云开发」数据库（audit_tasks / audit_target_state 两个集合），
 *    由 utils/cloud-db.js 负责。未配云开发密钥时自动回落内存 Map（仅开发期，重启即丢）。
 *    微信回调 / 后台复核 / 前端轮询 在任何机器、重启后都能读到同一份状态。
 */

const express = require('express')
const mc = require('../utils/media-check')
const { auth, adminOnly } = require('../middleware/auth')
const auditStore = require('../utils/cloud-db')
const { applyAuditResult } = require('../utils/audit-apply')

const router = express.Router()

/** XML 请求体解析（微信回调是 text/xml，express.json 不会碰它） */
const xmlBody = express.text({ type: ['text/xml', 'application/xml', '*/xml', 'text/plain'], limit: '256kb' })

/* ------------------------------------------------------------------ *
 * 任务表（落云开发数据库，见 utils/cloud-db.js；未配密钥时回落内存 Map）
 * 全部方法改为 async，因为云开发是网络调用。
 * ------------------------------------------------------------------ */

/** 记录提交结果（异步写云开发 / 内存） */
async function recordSubmit({ traceId, targetType, targetId, fileKey, mediaType, status, reason }) {
  const now = Date.now()
  const task = {
    traceId,
    targetType,
    targetId,
    fileKey,
    mediaType,
    status: status || mc.SUGGEST.REVIEW,
    label: '',
    labelText: reason || '',
    source: 'machine',
    createdAt: now,
    updatedAt: now,
  }
  await auditStore.saveTask(task)
  const state = await recomputeTarget(targetType, targetId)
  if (state) await applyAuditResult(targetType, targetId, state.status)
  return task
}

/** 记录审核结果（回调 / 人工复核都走这里） */
async function recordResult({ traceId, status, label, labelText, source }) {
  const t = await auditStore.getTask(traceId)
  if (!t) {
    console.warn('[gds-security] 回调的 trace_id 不在任务表里（可能重启丢了，或非本环境产生）:', traceId)
    return null
  }
  t.status = status
  t.label = label || t.label
  t.labelText = labelText || t.labelText
  t.source = source || 'machine'
  t.updatedAt = Date.now()
  await auditStore.saveTask(t)
  const state = await recomputeTarget(t.targetType, t.targetId)
  // 关键：把结论落到真实业务对象，否则「判定违规」只停在审核表里，内容仍公开可见。
  if (state) await applyAuditResult(t.targetType, t.targetId, state.status)
  return t
}

/**
 * 重算业务对象的聚合状态
 * 规则（按风险优先）：任一 risky → risky；任一 review → review；
 * 全部 pass 且无 pending → pass；否则 pending
 */
async function recomputeTarget(targetType, targetId) {
  const list = await auditStore.listTasks(targetType, targetId)
  if (!list.length) return null

  let status = 'pass'
  const labels = []
  for (const t of list) {
    if (t.status === 'risky') status = 'risky'
    else if (t.status === 'review' && status !== 'risky') status = 'review'
    else if (t.status === 'pending' && status === 'pass') status = 'pending'
    if (t.labelText && t.labelText !== '正常') labels.push(t.labelText)
  }
  const state = { status, labels, count: list.length, updatedAt: Date.now() }
  await auditStore.setTarget(targetType, targetId, state)
  return state
}

async function getTargetState(targetType, targetId) {
  return (await auditStore.getTarget(targetType, targetId)) || null
}

/* ------------------------------------------------------------------ *
 * 探活
 * ------------------------------------------------------------------ */
router.get('/security/config', async (req, res) => {
  const cfg = mc.readConfig()
  const configured = mc.isConfigured(cfg)
  const taskCount = await auditStore.count()
  res.json({
    configured,
    appidTail: cfg.appid ? cfg.appid.slice(-6) : '',
    scene: cfg.scene,
    callbackTokenSet: Boolean(cfg.callbackToken),
    deleteOnRisky: cfg.deleteOnRisky,
    mode: configured ? 'wechat' : 'manual',
    store: auditStore.backend(),
    message: configured
      ? '已配置微信内容审核'
      : '未配置 WX_APPID / WX_SECRET —— 提交审核会降级为「转人工」，不影响发布',
    taskCount,
  })
})

/* ------------------------------------------------------------------ *
 * 提交审核
 * body: {
 *   targetType: 'post' | 'goods' | 'yard' | 'review' | 'avatar',
 *   targetId:   'p1101',
 *   openid:     'oXXXX',            // 内容所属用户，微信侧要求传
 *   items: [ { fileKey: 'ugc/img/xxx.jpg', mediaType: 'image' } ]
 * }
 * ------------------------------------------------------------------ */
router.post('/security/media/submit', async (req, res) => {
  const { targetType = '', targetId = '', openid = '', items = [] } = req.body || {}

  if (!targetType || !targetId) {
    return res.status(400).json({ code: 400, message: 'targetType 与 targetId 必填' })
  }
  if (!Array.isArray(items) || !items.length) {
    // 没带媒体文件（纯文字帖）→ 直接放行，不产生审核任务
    const state = { targetType, targetId, status: 'pass', labels: [], count: 0, updatedAt: Date.now() }
    await auditStore.setTarget(targetType, targetId, state)
    return res.json({ ok: true, mode: 'skipped', message: '无媒体文件，无需机审', auditStatus: 'pass', tasks: [] })
  }

  const cfg = mc.readConfig()

  // 未配置微信 → 降级为转人工。这是关键：绝不因为没配审核就让用户发不出去
  if (!mc.isConfigured(cfg)) {
    const fallback = await Promise.all(
      items.map(async (it, i) => {
        const traceId = `manual_${targetType}_${targetId}_${Date.now()}_${i}`
        await recordSubmit({
          traceId,
          targetType,
          targetId,
          fileKey: it.fileKey,
          mediaType: it.mediaType,
          status: mc.SUGGEST.REVIEW,
          reason: '未配置微信审核，转人工',
        })
        return { fileKey: it.fileKey, traceId, ok: true, status: 'review' }
      })
    )
    return res.json({
      ok: true,
      mode: 'manual',
      message: '微信审核未配置，已转人工审核（不影响发布）',
      auditStatus: 'review',
      tasks: fallback,
    })
  }

  const results = await mc.submitBatch(
    items.map((it) => ({ mediaUrl: mc.buildMediaUrl(it.fileKey), mediaType: it.mediaType || 'image' })),
    { openid, scene: cfg.scene, cfg }
  )

  const out = await Promise.all(
    results.map(async (r, i) => {
      const fileKey = items[i].fileKey
      if (!r.ok) {
        // 提交失败不阻断：转人工
        const traceId = `failed_${targetType}_${targetId}_${Date.now()}_${i}`
        await recordSubmit({
          traceId,
          targetType,
          targetId,
          fileKey,
          mediaType: items[i].mediaType,
          status: mc.SUGGEST.REVIEW,
          reason: `提交失败：${r.error}`,
        })
        return { fileKey, traceId, ok: false, status: 'review', error: r.error }
      }
      await recordSubmit({
        traceId: r.traceId,
        targetType,
        targetId,
        fileKey,
        mediaType: items[i].mediaType,
        status: 'pending',
      })
      return { fileKey, traceId: r.traceId, ok: true, status: 'pending' }
    })
  )

  const state = await getTargetState(targetType, targetId)
  res.json({
    ok: true,
    mode: 'wechat',
    message: '已提交微信审核，结果 30 分钟内回调',
    auditStatus: (state && state.status) || 'pending',
    tasks: out,
  })
})

/* ------------------------------------------------------------------ *
 * 登记外部提交的审核任务
 *
 * 微信云函数 mediaCheck 提交审核后拿到 trace_id，但微信的回调是统一推给
 * 后端 /security/callback/wechat 的。后端必须知道「这个 trace_id 属于哪条内容」，
 * 所以前端把云函数返回的 traceId 回传登记一次。
 *
 * body: { targetType, targetId, traces: [{ traceId, fileKey, mediaType }] }
 * ------------------------------------------------------------------ */
router.post('/security/media/register', async (req, res) => {
  const { targetType = '', targetId = '', traces = [] } = req.body || {}
  if (!targetType || !targetId) {
    return res.status(400).json({ code: 400, message: 'targetType 与 targetId 必填' })
  }
  if (!Array.isArray(traces) || !traces.length) {
    return res.status(400).json({ code: 400, message: 'traces 不能为空' })
  }
  const registered = []
  for (const t of traces) {
    if (!t || !t.traceId) continue
    await recordSubmit({
      traceId: t.traceId,
      targetType,
      targetId,
      fileKey: t.fileKey || '',
      mediaType: t.mediaType || 'image',
      status: 'pending',
    })
    registered.push(t.traceId)
  }
  const state = await getTargetState(targetType, targetId)
  res.json({
    ok: true,
    registered,
    auditStatus: (state && state.status) || 'pending',
  })
})

/* ------------------------------------------------------------------ *
 * 微信回调（配在小程序后台「开发管理 → 消息推送」）
 * 必须选「明文模式」，否则收到的是加密 XML，需要自行 AES 解密
 * ------------------------------------------------------------------ */
router.post('/security/callback/wechat', xmlBody, async (req, res) => {
  const cfg = mc.readConfig()
  const { signature, timestamp, nonce } = req.query

  // 1) 签名校验（没配 WX_CALLBACK_TOKEN 时跳过，方便开发期调试）
  const sig = mc.verifyCallbackSignature({
    signature,
    timestamp,
    nonce,
    token: cfg.callbackToken,
  })
  if (!sig.ok) {
    console.warn('[gds-security] 回调签名校验失败:', sig.reason)
    return res.status(403).send('invalid signature')
  }

  // 2) 先回 200 —— 微信超时会重试，别让它等我们的处理逻辑
  res.send('success')

  // 3) 再处理
  try {
    const xml = typeof req.body === 'string' ? req.body : (req.body && req.body.toString()) || ''
    if (!xml) return
    const r = mc.parseCallback(xml)
    if (!r.traceId) {
      console.warn('[gds-security] 回调缺少 trace_id，忽略')
      return
    }
    const t = await recordResult({
      traceId: r.traceId,
      status: r.suggest,
      label: r.label,
      labelText: r.labelText,
      source: 'machine',
    })
    if (t) {
      console.log(
        `[gds-security] 审核回调 ${r.traceId} → ${r.suggest}` +
          `${r.labelText ? '(' + r.labelText + ')' : ''} ` +
          `[${t.targetType}:${t.targetId}]`
      )
      // 业务对象状态已由 recordResult → applyAuditResult 回写：
      // risky 下架内容，review/pending 仅作者可见，pass 恢复公开。
      // 对象存储文件删除仍需运营确认后再启用，避免误删证据。
    }
  } catch (e) {
    console.error('[gds-security] 回调处理异常:', e.message)
  }
})

/* ------------------------------------------------------------------ *
 * 查询
 * ------------------------------------------------------------------ */
router.get('/security/status/:traceId', async (req, res) => {
  const t = await auditStore.getTask(req.params.traceId)
  if (!t) return res.status(404).json({ code: 404, message: '审核任务不存在' })
  res.json({ ...t })
})

router.get('/security/target/:type/:id', async (req, res) => {
  const { type, id } = req.params
  const state = await getTargetState(type, id)
  if (!state) {
    // 没有任务 = 该内容没有媒体文件，视为放行
    return res.json({ targetType: type, targetId: id, status: 'pass', labels: [], count: 0 })
  }
  // 带上 traceId，方便后台做单条追溯
  const traceIds = (await auditStore.listTasks(type, id)).map((t) => t.traceId)
  res.json({ ...state, traceIds })
})

/**
 * 按内容批量复核（后台一键放行 / 下架）
 * 比逐条 traceId 复核好用：管理员看到的是「这条内容有问题」，而不是一堆 trace_id
 * body: { status: 'pass' | 'risky' }
 */
router.post('/security/target/:type/:id/review', auth, adminOnly, async (req, res) => {
  const { status } = req.body || {}
  if (!['pass', 'risky', 'review'].includes(status)) {
    return res.status(400).json({ code: 400, message: 'status 只能是 pass / risky / review' })
  }
  const { type, id } = req.params
  const hit = await auditStore.listTasks(type, id)
  if (!hit.length) {
    return res.status(404).json({ code: 404, message: '该内容没有审核任务' })
  }
  const text = status === 'pass' ? '人工放行' : status === 'risky' ? '人工判定违规' : '人工转复核'
  for (const t of hit) {
    await recordResult({ traceId: t.traceId, status, labelText: text, source: 'manual' })
  }
  res.json({ ok: true, updated: hit.length, target: await getTargetState(type, id) })
})

/* ------------------------------------------------------------------ *
 * 人工复核（后台用）：覆盖机审结论
 * body: { status: 'pass' | 'risky' }
 * ------------------------------------------------------------------ */
router.post('/security/review/:traceId', auth, adminOnly, async (req, res) => {
  const { status } = req.body || {}
  if (!['pass', 'risky', 'review'].includes(status)) {
    return res.status(400).json({ code: 400, message: 'status 只能是 pass / risky / review' })
  }
  const t = await recordResult({
    traceId: req.params.traceId,
    status,
    labelText: status === 'pass' ? '人工放行' : '人工判定违规',
    source: 'manual',
  })
  if (!t) return res.status(404).json({ code: 404, message: '审核任务不存在' })
  res.json({ ok: true, task: t, target: await getTargetState(t.targetType, t.targetId) })
})

/* ------------------------------------------------------------------ *
 * 文本同步审核（gap1：服务端 msgSecCheck 兜底）
 * body: { content, openid?, scene? }
 * ------------------------------------------------------------------ */
router.post('/security/text/check', async (req, res) => {
  const { content = '', openid = '', scene } = req.body || {}
  const r = await mc.submitTextCheck({ content, openid, scene })
  res.json({
    pass: r.pass,
    labelText: r.labelText || '',
    suggest: r.suggest || '',
    skipped: Boolean(r.skipped),
    error: Boolean(r.error),
    reason: r.reason || '',
  })
})

module.exports = router
module.exports._internals = { auditStore, getTargetState, recomputeTarget, recordSubmit, recordResult }
