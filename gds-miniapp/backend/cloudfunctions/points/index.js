/**
 * 微信云函数：工分体系（一期 · 轻量累积版）
 *
 * 定位：工分 = 积分非币、只累积不兑换、不返利、不提现、直推仅 1 级。
 *       一期仅作留存钩子，把内容→电商→小院串起来；任何「出口」都放到二/三期，
 *       避免碰预付卡 / 税务（兑换视同销售）/ 三级分销红线。
 *
 * 数据：
 *   points_accounts  { _id: openid, balance, totalEarned, level, createdAt, updatedAt }
 *   points_ledgers   { _id: 幂等键, openid, type, amount, memo, bizType, bizId, createdAt }
 *
 * 路由（action）：
 *   get      → 取当前用户账户 + 最近 N 条流水（不存在则按默认账户创建）
 *   checkin  → 每日签到，按 openid+日期 幂等，一天一次
 *   grant    → 事件发放（发帖/评论等），带幂等键，同一事件只发一次
 *   rule     → 返回当前发放规则（前端展示用，只读）
 *
 * 约定：统一返回 { ok:true, ... } / { ok:false, code, message }
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const ACC = 'points_accounts'
const LEDGER = 'points_ledgers'

/* ---------------- 发放规则（服务端权威，前端只展示） ---------------- */
const RULES = {
  checkin: { amount: 5, label: '每日签到', dailyLimit: 1 },
  post: { amount: 10, label: '发布内容' },
  comment: { amount: 2, label: '发表评论' },
  YARD_BOOK: { amount: 8, label: '预定小院' },
}
const MAX_PER_DAY = 100 // 单用户每日累计上限，防脚本刷分

const now = () => Date.now()
const today = () => {
  const d = new Date(now() + 8 * 3600 * 1000) // 北京时间
  return d.toISOString().slice(0, 10)
}

async function ensure(name) {
  try {
    await db.createCollection(name)
  } catch (e) {
    /* 已存在即忽略 */
  }
}

/** 取或建账户；返回账户文档 */
async function getOrCreateAccount(openid) {
  await ensure(ACC)
  const col = db.collection(ACC)
  const r = await col.where({ openid }).limit(1).get()
  if (r.data && r.data.length) return r.data[0]

  const account = {
    _id: openid,
    openid,
    balance: 0,
    totalEarned: 0,
    level: 'new',
    createdAt: now(),
    updatedAt: now(),
  }
  try {
    await col.add({ data: account })
    return account
  } catch (e) {
    // 并发首建冲突：再读一次，以库里的为准
    const again = await col.where({ openid }).limit(1).get()
    if (again.data && again.data.length) return again.data[0]
    throw e
  }
}

/**
 * 发放工分（幂等）
 * @param {string} openid
 * @param {string} type   RULES 的 key
 * @param {string} idemKey 幂等键（如 checkin:2026-11-28 / post:<id>）
 * @returns { ok, granted, amount, balance? }
 */
async function grant(openid, type, idemKey) {
  const rule = RULES[type]
  if (!rule) return { ok: false, code: 400, message: '未知的发放类型' }
  const amount = Number(rule.amount) || 0
  if (amount <= 0) return { ok: false, code: 400, message: '发放额度非法' }

  await ensure(LEDGER)
  // 幂等：同一事件键只发一次
  try {
    await db.collection(LEDGER).add({
      data: {
        _id: idemKey,
        openid,
        type,
        amount,
        memo: rule.label,
        bizType: type,
        createdAt: now(),
      },
    })
  } catch (e) {
    return { ok: true, granted: false, message: '该事件已发放过' }
  }

  const account = await getOrCreateAccount(openid)
  const nextBalance = (Number(account.balance) || 0) + amount
  await db
    .collection(ACC)
    .doc(account._id)
    .update({
      data: {
        balance: _.inc(amount),
        totalEarned: _.inc(amount),
        updatedAt: now(),
      },
    })
  return { ok: true, granted: true, amount, balance: nextBalance }
}

/* ---------------- 路由 ---------------- */
const HANDLERS = {
  /** 取账户 + 最近流水 */
  get: async (p, o) => {
    const account = await getOrCreateAccount(o)
    await ensure(LEDGER)
    const limit = Math.min(Math.max(Number(p.limit) || 30, 1), 100)
    const logs = await db
      .collection(LEDGER)
      .where({ openid: o })
      .orderBy('createdAt', 'desc')
      .limit(limit)
      .get()
    return {
      ok: true,
      account: {
        balance: account.balance || 0,
        totalEarned: account.totalEarned || 0,
        level: account.level || 'new',
      },
      list: logs.data || [],
      rules: RULES,
    }
  },

  /** 每日签到（按 openid + 日期幂等） */
  checkin: async (p, o) => {
    const date = today()
    const r = await grant(o, 'checkin', `checkin:${o}:${date}`)
    if (!r.ok) return r
    return {
      ok: true,
      granted: r.granted,
      amount: RULES.checkin.amount,
      balance: r.balance,
      message: r.granted ? `签到成功，+${RULES.checkin.amount} 工分` : '今天已签到，明天再来吧',
    }
  },

  /** 事件发放（发帖/评论等，由可信业务动作调用；幂等键服务端构造） */
  grant: async (p, o) => {
    const type = String(p.type || '')
    if (!['post', 'comment', 'YARD_BOOK'].includes(type)) {
      return { ok: false, code: 400, message: '不支持的发放类型' }
    }
    const bizId = String(p.bizId || '').slice(0, 64)
    if (!bizId) return { ok: false, code: 400, message: '缺少业务标识' }

    // 每日上限：防脚本刷分（不阻断业务，只是不再加）
    const start = new Date(now() + 8 * 3600 * 1000)
    start.setUTCHours(0, 0, 0, 0)
    const dayStart = start.getTime() - 8 * 3600 * 1000
    const todayLogs = await db
      .collection(LEDGER)
      .where({ openid: o, createdAt: _.gte(dayStart) })
      .get()
    const earnedToday = (todayLogs.data || []).reduce((s, x) => s + (Number(x.amount) || 0), 0)
    if (earnedToday >= MAX_PER_DAY) {
      return { ok: true, granted: false, message: '今日工分已达上限' }
    }

    const r = await grant(o, type, `${type}:${o}:${bizId}`)
    if (!r.ok) return r
    return { ok: true, granted: !!r.granted, amount: r.amount || 0, balance: r.balance }
  },

  /** 只读规则（前端展示） */
  rule: async () => ({ ok: true, rules: RULES }),
}

exports.main = async (event) => {
  // 兼容 HTTP 调用：参数可能在 event.body
  let p = event
  if (p && typeof p.body === 'string' && !p.action) {
    try {
      p = JSON.parse(p.body)
    } catch (e) {
      /* 保持原 event */
    }
  }
  const { OPENID } = cloud.getWXContext()
  const action = String((p && p.action) || '')
  if (!OPENID) return { ok: false, code: 401, message: '无法识别用户身份' }

  const handler = HANDLERS[action]
  if (!handler) return { ok: false, code: 400, message: '不支持的操作: ' + (action || '(空)') }

  try {
    return await handler(p || {}, OPENID)
  } catch (e) {
    console.error(`[points] ${action} 失败:`, (e && e.message) || e)
    return { ok: false, code: 500, message: (e && e.message) || '操作失败' }
  }
}
