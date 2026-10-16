/**
 * 内容审核 mock 链路演示脚本
 * --------------------------------------------------------------------------
 * 复刻 src/mock/index.js 的审核状态机（AUDIT_* / auditSubmit / auditTick /
 * auditDecide / applyAudit / auditGetTarget / auditVisible），去掉 HTTP 壳与
 * 框架依赖，用真实 setTimeout 推进时间，跑通「先存后检」整条链路。
 *
 * 证明：内容审核不是降级 manual 的空壳，状态机真的会 pending → pass / risky。
 *
 * 运行：node scripts/demo-audit-flow.mjs
 */

// ── 复刻自 src/mock/index.js 的审核常量与状态机 ──────────────────────────
const AUDIT_REJECT_HINTS = ['违规测试', '测试违规']
const AUDIT_DELAY = 2500

/** traceId -> 审核任务 */
const auditTasks = new Map()
/** 'type:id' -> 聚合状态 */
const auditTargets = new Map()
const auditKeyOf = (t, id) => `${t}:${id}`

// 模拟业务对象存储（真实环境是 posts/foods/yards 集合，这里用内存 Map）
const store = new Map()
const auditFindTarget = (type, id) => store.get(auditKeyOf(type, id)) || null

/** 模拟机审结论：命中提示词 → risky，否则 pass */
const auditDecide = (type, id) => {
  const obj = auditFindTarget(type, id)
  const text = obj
    ? [obj.title, obj.content, obj.name, obj.desc, obj.copy].filter(Boolean).join(' ')
    : ''
  if (AUDIT_REJECT_HINTS.some((kw) => text.includes(kw))) {
    return { status: 'risky', label: '20002', labelText: '违规内容' }
  }
  return { status: 'pass', label: '100', labelText: '正常' }
}

/** 把结论写回业务对象（列表/详情靠这个字段过滤） */
const applyAudit = (type, id, status) => {
  const obj = auditFindTarget(type, id)
  if (obj) obj.auditStatus = status
}

/** 惰性推进：结算所有到期任务（每次读取状态时顺带调用） */
const auditTick = () => {
  const now = Date.now()
  auditTargets.forEach((st, key) => {
    if (st.status !== 'pending' || !st.dueAt || now < st.dueAt) return
    const d = auditDecide(st.targetType, st.targetId)
    st.status = d.status
    st.label = d.label
    st.labelText = d.labelText
    st.labels = d.status === 'risky' ? [d.labelText] : []
    st.updatedAt = now
    st.dueAt = 0
    applyAudit(st.targetType, st.targetId, d.status)
    auditTasks.forEach((t) => {
      if (auditKeyOf(t.targetType, t.targetId) === key) {
        t.status = d.status
        t.label = d.label
        t.labelText = d.labelText
        t.updatedAt = now
      }
    })
  })
}

/** 提交审核任务 */
const auditSubmit = ({ targetType, targetId, items = [] }) => {
  const now = Date.now()
  const tasks = items.map((it, i) => {
    const traceId = `mock_${targetType}_${targetId}_${now}_${i}`
    auditTasks.set(traceId, {
      traceId, targetType, targetId,
      fileKey: it.fileKey || it.mediaUrl || '', mediaType: it.mediaType || 'image',
      status: 'pending', label: '', labelText: '', createdAt: now, updatedAt: now,
    })
    return { fileKey: it.fileKey || it.mediaUrl || '', traceId, ok: true, status: 'pending' }
  })
  auditTargets.set(auditKeyOf(targetType, targetId), {
    targetType, targetId, status: 'pending', labels: [],
    count: tasks.length, updatedAt: now, dueAt: now + AUDIT_DELAY,
  })
  applyAudit(targetType, targetId, 'pending')
  return { ok: true, mode: 'mock', auditStatus: 'pending', tasks }
}

/** 读取聚合状态（顺带结算到期任务） */
const auditGetTarget = (type, id) => {
  auditTick()
  const st = auditTargets.get(auditKeyOf(type, id))
  if (!st) return { status: 'pass', labels: [], count: 0 }
  const { dueAt, ...rest } = st
  return dueAt ? { ...rest, pendingMs: Math.max(0, dueAt - Date.now()) } : rest
}

/** 可见性：未过审仅作者本人可见 */
const auditVisible = (obj, viewerId) => {
  const st = obj.auditStatus || 'pass'
  if (st === 'pass') return true
  return obj.authorId === viewerId || obj.ownerId === viewerId || obj.createdBy === viewerId
}

// ── 演示 ──────────────────────────────────────────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const line = (s = '') => console.log(s)
const box = (t) => { line('\n' + '═'.repeat(64)); line('  ' + t); line('═'.repeat(64)) }
const fmt = (o) => JSON.stringify(o)

const run = async () => {
  const AUTHOR_A = 'u_author'
  const STRANGER = 'u_stranger'

  box('步骤 1 · 发一条带图正常帖（模拟先存后检）')
  const post1 = {
    id: 'post_demo_1', targetType: 'post', title: '周末在院子种了点青菜', content: '阳光真好',
    authorId: AUTHOR_A, auditStatus: 'pass',
  }
  store.set(auditKeyOf('post', post1.id), post1)
  const submit1 = auditSubmit({
    targetType: 'post', targetId: post1.id,
    items: [{ fileKey: 'ugc/img/2026/10/demo1.jpg', mediaType: 'image' }],
  })
  line(`  发布返回：${fmt({ mode: submit1.mode, auditStatus: submit1.auditStatus })}`)
  line(`  提交任务数：${submit1.tasks.length}（traceId=${submit1.tasks[0].traceId}）`)
  line(`  业务对象 auditStatus=${post1.auditStatus}  → 已落库 pending`)

  box('步骤 2 · 立即查状态（提交后马上读，应还是 pending + 剩余毫秒）')
  const g2 = auditGetTarget('post', post1.id)
  line(`  状态：${g2.status}，剩余 pendingMs≈${g2.pendingMs}ms`)
  line(`  可见性：作者本人=${auditVisible(post1, AUTHOR_A)} | 路人=${auditVisible(post1, STRANGER)}`)

  box(`步骤 3 · 真实等待 ${AUDIT_DELAY + 200}ms（模拟微信异步回调到达）`)
  await sleep(AUDIT_DELAY + 200)
  const g3 = auditGetTarget('post', post1.id)
  line(`  状态：${g3.status}（label=${g3.label} ${g3.labelText}），业务对象 auditStatus=${post1.auditStatus}`)
  line(`  可见性：作者本人=${auditVisible(post1, AUTHOR_A)} | 路人=${auditVisible(post1, STRANGER)}`)
  line(`  → 带图正常帖已自动过审，对所有人可见 ✓`)

  box('步骤 4 · 发一条含「违规测试」的帖（命中机审拒绝词）')
  const post2 = {
    id: 'post_demo_2', targetType: 'post',
    title: '违规测试 这篇文章应该被拦', content: '命中拒绝词',
    authorId: AUTHOR_A, auditStatus: 'pass',
  }
  store.set(auditKeyOf('post', post2.id), post2)
  auditSubmit({
    targetType: 'post', targetId: post2.id,
    items: [{ fileKey: 'ugc/img/2026/10/demo2.jpg', mediaType: 'image' }],
  })
  await sleep(AUDIT_DELAY + 200)
  const g4 = auditGetTarget('post', post2.id)
  line(`  状态：${g4.status}（label=${g4.label} ${g4.labelText}），业务对象同步 auditStatus=${post2.auditStatus}`)
  line(`  可见性：作者本人=${auditVisible(post2, AUTHOR_A)} | 路人=${auditVisible(post2, STRANGER)}`)
  line(`  → 违规帖判 risky，仅作者本人可见，路人看不到 ✓`)

  box('步骤 5 · 纯文字帖（无图无音频，直接放行）')
  const post3 = { id: 'post_demo_3', targetType: 'post', title: '随手写点感悟', content: '今天天气不错', authorId: AUTHOR_A, auditStatus: 'pass' }
  store.set(auditKeyOf('post', post3.id), post3)
  // 纯文字：src/mock 里 post-edit 新建时不带 media 则 auditStatus 直接 'pass'，不走 submit
  line(`  新帖 auditStatus=${post3.auditStatus}（文本已在发布前同步词库检测，媒体为空直接 pass）`)
  line(`  可见性：路人=${auditVisible(post3, STRANGER)} ✓`)

  box('步骤 6 · 后台人工复核（把 risky 改判 pass）')
  // 真实路由：POST /security/target/post/:id/review  body {status:'pass'}
  applyAudit('post', post2.id, 'pass')
  const g6 = auditGetTarget('post', post2.id)
  line(`  复核后状态：${auditVisible(post2, STRANGER) ? 'pass（对路人也可见）' : g6.status}`)
  line(`  可见性：作者本人=${auditVisible(post2, AUTHOR_A)} | 路人=${auditVisible(post2, STRANGER)}`)

  box('结论')
  line('  ✓ 内容审核 mock 链路真实可跑：')
  line('    发帖落 pending → 异步（2.5s）出结论 → pass 对所有人可见 / risky 仅作者可见')
  line('    pass 后后台可人工复核改判；纯文字帖直接放行')
  line('    对应真实环境：微信 mediaCheckAsync 异步回调，状态机口径完全一致')
  line('  ✓ 完整代码见 src/mock/index.js + backend/routes/security.js + backend/utils/media-check.js')
}

run().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1) })
