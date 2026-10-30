/**
 * 团购 mock 引擎
 *
 * 为什么单独一个文件、而不是塞进 mock/index.js 的路由表：
 *   团购是「有状态的多集合业务」（团长 / 自提点 / 团期 / 跟单），
 *   路由表式的纯函数分发很难表达「限购校验 + 成团门槛 + 状态机」这类前后关联，
 *   所以这里做成一个内存数据库，和云函数 groupBuy 保持**同口径**，前端只认 api/group.js。
 *
 * ⚠️ 三条铁律（前后端口径必须一致）：
 *   1. 金额单位统一「分」，任何地方不得再乘 100
 *   2. 业务 id（groups.id / group_orders.id）与文档 _id 分开，前端只拿业务 id
 *   3. 写操作服务端（此处即本引擎）二次校验，前端传的价格/身份一律不采信
 *
 * 演示期持久化：写本地 storage，重进小程序还在，方便反复演示同一条链路。
 */
import mockFoods from './foods'
import { filterCompliant } from '../utils/compliance'

const STORE_KEY = 'gds_mock_group'
const ME = 'me' // mock 阶段的「当前用户」
const DEFAULT_COMMISSION_RATE = 5
const DAY = 86400000

const clone = (v) => JSON.parse(JSON.stringify(v))
const now = () => Date.now()
const genId = (prefix) =>
  `${prefix}${Date.now().toString(36).slice(-4)}${Math.random().toString(36).slice(2, 8).toUpperCase()}`

function fail(code, message, extra) {
  return Object.assign({ ok: false, code, message }, extra || {})
}

/** 按 foodId + skuId 组出团购条目（价格取源头商品，不允许前端传价） */
function itemFromFood(foodId, skuId) {
  const f = mockFoods.find((x) => x.id === foodId)
  if (!f) return null
  const sku = (f.skus || []).find((s) => s.id === skuId) || (f.skus || [])[0]
  const price = sku ? sku.price : f.price
  return {
    foodId: f.id,
    skuId: sku ? sku.id : '',
    name: `${f.name}${sku && sku.name ? ' · ' + sku.name : ''}`,
    cover: (f.images && f.images[0]) || '',
    unit: f.unit || '份',
    groupPrice: Math.round(price * 0.9), // 团购价：演示按售价 9 折
    originPrice: price,
    limit: 10,
    sold: 0,
  }
}

function buildSeed() {
  const t = now()
  const leaders = [
    {
      id: 'L1001', openid: 'u2001', nickname: '志辉', phone: '13800138001',
      area: '荔城街道', address: '增城区荔城街道中心花园', reason: '社区便利店业主，愿意承接收发',
      status: 'approved', commissionRate: 5, auditAt: t - 20 * DAY,
      stats: { groups: 2, orders: 0, amount: 0 }, createdAt: t - 20 * DAY, updatedAt: t - 20 * DAY,
    },
    {
      id: 'L1002', openid: 'u2002', nickname: '阿元', phone: '13800138002',
      area: '增江街道', address: '增江街道华夏广场 1 层', reason: '想给邻居搞点靠谱的菜',
      status: 'pending', commissionRate: 5,
      stats: { groups: 0, orders: 0, amount: 0 }, createdAt: t - 2 * DAY, updatedAt: t - 2 * DAY,
    },
  ]

  const pickups = [
    {
      id: 'P1001', leaderId: 'u2001', leaderName: '志辉', name: '荔城街道中心自提点',
      address: '增城区荔城街道中心花园 3 栋架空层', contact: '13800138001',
      openHours: '16:00 - 20:00', status: 'active', createdAt: t - 19 * DAY,
    },
    {
      id: 'P1002', leaderId: 'u2001', leaderName: '志辉', name: '华夏广场自提点',
      address: '增江街道华夏广场 B1 快递驿站旁', contact: '13800138002',
      openHours: '17:00 - 21:00', status: 'active', createdAt: t - 15 * DAY,
    },
  ]

  const mk = (id, opts) => ({
    id,
    leaderId: 'u2001',
    leaderName: '志辉',
    leaderAvatar: '',
    desc: '',
    cover: '',
    status: 'recruiting',
    stats: { members: 0, qty: 0, amount: 0 },
    seedMark: 'gds-demo-2026',
    createdAt: t - DAY,
    updatedAt: t - DAY,
    ...opts,
  })

/**
 * 按 [foodId, skuId, limit] 清单组装团购条目。
 * ⚠️ 商品可能被合规词库软下架（药材/滋补类），缺席时自动跳过并降级补齐，
 *    保证演示种子数据永远不为空 —— 否则 `Object.assign(null, …)` 直接崩。
 */
function ensureItems(list, fallbackN = 2) {
  const out = []
  list.forEach(([fid, sid, limit]) => {
    const it = itemFromFood(fid, sid)
    if (it) out.push(Object.assign(it, { limit }))
  })
  if (out.length) return out
  return mockFoods.slice(0, fallbackN).map((f) => {
    const sku = (f.skus || [])[0]
    const it = itemFromFood(f.id, sku ? sku.id : '')
    return it ? Object.assign(it, { limit: 5 }) : null
  }).filter(Boolean)
}

const groups = [
  mk('GD1001', {
    title: '增城荔城 · 时令蔬菜周团',
    desc: '每周三截单，周五下午到社区自提点取货。菜是当天早上从共港基地采的，不隔夜。',
    pickupId: 'P1001',
    pickupName: '荔城街道中心自提点',
    pickupAt: t + 3 * DAY,
    endAt: t + 2 * DAY,
    minAmount: 80000, // 800 元成团
    minQty: 0,
    items: ensureItems([['f3001', 'f3001-s1', 5], ['f6011', 'f6011-s1', 5]], 2),
  }),
  mk('GD1002', {
    title: '亳州杂粮 · 社区拼箱',
    desc: '拼满 5 件即成团，团长统一收货分装，运费摊薄之后比单买便宜三成。',
    pickupId: 'P1002',
    pickupName: '华夏广场自提点',
    pickupAt: t + 5 * DAY,
    endAt: t + 4 * DAY,
    minAmount: 0,
    minQty: 5,
    items: ensureItems([['f3003', 'f3003-s2', 3], ['f3004', 'f3004-s1', 5]], 2),
  }),
  mk('GD1003', {
    title: '秋冬暖饮 · 时令拼团',
    desc: '已截单，等总部配送到自提点，到货后群里通知大家来取。',
    pickupId: 'P1001',
    pickupName: '荔城街道中心自提点',
    pickupAt: t + DAY,
    endAt: t - DAY,
    minAmount: 0,
    minQty: 3,
    status: 'locked',
    stats: { members: 4, qty: 6, amount: 33600 },
    items: ensureItems([['f3002', 'f3002-s2', 5]], 1),
  }),
]

/* 演示跟单：直接从 GD1003 的条目派生，价格口径与团期保持一致 */
function orderItem(qty) {
  const base = (groups[2].items && groups[2].items[0]) || ensureItems([], 1)[0]
  return Object.assign(clone(base), { price: base.groupPrice, qty, subAmount: base.groupPrice * qty })
}

const orders = [
  {
    id: 'GO1001', groupId: 'GD1003', groupTitle: '秋冬暖饮 · 时令拼团', openid: 'u2003',
    nickname: '小满', avatar: '', remark: '下班后来取',
    items: [orderItem(1)], qty: 1, amount: orderItem(1).subAmount, commission: Math.round(orderItem(1).subAmount * 0.05), status: 'paid',
    createdAt: t - 2 * DAY, updatedAt: t - 2 * DAY,
  },
  {
    id: 'GO1002', groupId: 'GD1003', groupTitle: '秋冬暖饮 · 时令拼团', openid: 'u2004',
    nickname: '陈老师', avatar: '', remark: '',
    items: [orderItem(2)], qty: 2, amount: orderItem(2).subAmount, commission: Math.round(orderItem(2).subAmount * 0.05), status: 'paid',
    createdAt: t - 2 * DAY, updatedAt: t - 2 * DAY,
  },
]

  return {
    leaders,
    pickups,
    groups: filterCompliant(groups, ['title', 'desc']),
    orders: filterCompliant(orders, ['groupTitle', 'remark']),
  }
}

/* ---------------- 状态容器（storage 持久化） ---------------- */

let db = null

function load() {
  if (db) return db
  db = buildSeed()
  try {
    if (typeof uni !== 'undefined') {
      const cached = uni.getStorageSync(STORE_KEY)
      if (cached && cached.groups) db = cached
    }
  } catch (e) {
    /* storage 不可用时退回种子数据 */
  }
  return db
}

function save() {
  try {
    if (typeof uni !== 'undefined') uni.setStorageSync(STORE_KEY, db)
  } catch (e) {
    /* ignore */
  }
}

/** 重置演示数据（页面下拉或「重置演示」按钮） */
export function resetSeed() {
  db = buildSeed()
  save()
  return true
}

const delay = (ms = 120) => new Promise((r) => setTimeout(r, ms))

/* ---------------- 管理员视角（演示后台用） ----------------
 * 云函数那边是按 openid 查 users.role 判 admin（客户端伪造不了），
 * mock 没有真实登录态，所以由后台页面进入时显式声明。
 * 不声明 → 与普通用户同口径，归属校验照常拦，避免「演示里权限比线上松」的错觉。
 */
let ADMIN_MODE = false
export function setAdminMode(v) {
  ADMIN_MODE = !!v
}
export function isAdminMode() {
  return ADMIN_MODE
}

/* ---------------- 读侧 ---------------- */

export async function bootstrap() {
  await delay()
  const d = load()
  const leader = d.leaders.find((l) => l.openid === ME && l.status === 'approved') || null
  const pending = d.leaders.find((l) => l.openid === ME && l.status === 'pending') || null
  const rejected = d.leaders.find((l) => l.openid === ME && l.status === 'rejected') || null
  return {
    ok: true,
    isLeader: !!leader,
    leader: clone(leader),
    pendingApply: clone(pending),
    rejectedApply: clone(rejected),
  }
}

export async function listPickups(p = {}) {
  await delay()
  const d = load()
  let list = d.pickups.filter((x) => x.status !== 'disabled')
  // mine=true → 只返回「我名下」的自提点（服务端才知道 openid，前端传 leaderId 不可信）
  if (p.mine === true) list = list.filter((x) => x.leaderId === ME)
  else if (p.leaderId) list = list.filter((x) => x.leaderId === p.leaderId)
  return { ok: true, list: clone(list) }
}

export async function listGroups(p = {}) {
  await delay()
  const d = load()
  let list = d.groups.slice()
  if (p.status) {
    const wanted = String(p.status).split(',')
    list = list.filter((g) => wanted.includes(g.status))
  }
  if (p.pickupId) list = list.filter((g) => g.pickupId === p.pickupId)
  if (p.leaderId) list = list.filter((g) => g.leaderId === p.leaderId)
  if (p.keyword) {
    const k = String(p.keyword).toLowerCase()
    list = list.filter((g) => String(g.title || '').toLowerCase().includes(k))
  }
  list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
  return { ok: true, list: clone(list) }
}

export async function groupDetail(p = {}) {
  const groupId = p.groupId
  await delay()
  const d = load()
  const g = d.groups.find((x) => x.id === groupId)
  if (!g) return fail(404, '团期不存在或已下架')
  const orders = d.orders
    .filter((o) => o.groupId === groupId)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
  return { ok: true, group: clone(g), orders: clone(orders), isMine: g.leaderId === ME }
}

export async function myGroups() {
  await delay()
  const d = load()
  const myOrders = d.orders.filter((o) => o.openid === ME)
  const groupIds = Array.from(new Set(myOrders.map((o) => o.groupId)))
  const joined = d.groups.filter((g) => groupIds.includes(g.id))
  const led = d.groups.filter((g) => g.leaderId === ME)
  return { ok: true, joined: clone(joined), myOrders: clone(myOrders), led: clone(led) }
}

export async function listLeaders(p = {}) {
  await delay()
  const d = load()
  let list = d.leaders.slice()
  if (p.status) list = list.filter((l) => l.status === p.status)
  return { ok: true, list: clone(list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))) }
}

export async function listGroupOrders(p = {}) {
  const groupId = p.groupId
  await delay()
  const d = load()
  const g = d.groups.find((x) => x.id === groupId)
  if (!g) return fail(404, '团期不存在')
  if (g.leaderId !== ME && !ADMIN_MODE) return fail(403, '无权查看他人团期的跟单')
  return { ok: true, group: clone(g), list: clone(d.orders.filter((o) => o.groupId === groupId)) }
}

/* ---------------- 团长申请 / 审核 ---------------- */

export async function applyLeader(payload = {}) {
  const form = payload.form || {}
  await delay(260)
  const d = load()
  const f = {
    nickname: String(form.nickname || '').slice(0, 24),
    phone: String(form.phone || '').slice(0, 20),
    area: String(form.area || '').slice(0, 60),
    address: String(form.address || '').slice(0, 120),
    reason: String(form.reason || '').slice(0, 200),
  }
  if (!f.nickname || !f.phone || !f.area) return fail(400, '请填写姓名、手机号与所在社区')

  const exist = d.leaders.find((l) => l.openid === ME)
  if (exist && exist.status === 'approved') return fail(409, '你已是团长，无需重复申请')
  if (exist && exist.status === 'pending') return fail(409, '已有申请在审核中，请耐心等待')

  // 已存在但被驳回 / 早期失败记录 → 复用同一条改回 pending，避免一个人堆出多条申请
  const update = Object.assign({ status: 'pending', updatedAt: now() }, f)
  if (exist) {
    Object.assign(exist, update)
    save()
    return { ok: true, leader: clone(exist) }
  }

  const doc = Object.assign(
    { id: genId('L'), openid: ME, commissionRate: DEFAULT_COMMISSION_RATE, stats: { groups: 0, orders: 0, amount: 0 }, createdAt: now(), updatedAt: now(), status: 'pending' },
    f,
  )
  d.leaders.push(doc)
  save()
  return { ok: true, leader: clone(doc), created: true }
}

export async function auditLeader(p = {}) {
  await delay(240)
  const d = load()
  const l = d.leaders.find((x) => x.id === p.leaderId)
  if (!l) return fail(404, '申请记录不存在')
  l.status = p.approve ? 'approved' : 'rejected'
  l.auditAt = now()
  l.updatedAt = now()
  if (p.approve) {
    const rate = Number(p.commissionRate)
    l.commissionRate = isNaN(rate) ? DEFAULT_COMMISSION_RATE : Math.max(0, Math.min(30, rate))
  } else {
    l.rejectReason = String(p.rejectReason || '').slice(0, 200)
  }

  // 通过后把「社区 + 地址」落成默认自提点，省得团长再填一遍
  if (p.approve && l.area) {
    const has = d.pickups.find((x) => x.leaderId === l.openid)
    if (!has) {
      d.pickups.push({
        id: genId('P'), leaderId: l.openid, leaderName: l.nickname || '',
        name: `${l.area}自提点`, address: l.address || l.area, contact: l.phone || '',
        openHours: '16:00 - 20:00', status: 'active', createdAt: now(),
      })
    }
  }
  save()
  return { ok: true, leader: clone(l) }
}

/** 仅演示环境：把自己最新一条待审申请直接通过（真实环境走管理后台审核） */
export async function devApproveLeader() {
  await delay(200)
  const d = load()
  const l = d.leaders.find((x) => x.openid === ME && x.status === 'pending')
  if (!l) return fail(404, '没有待审核的申请')
  return auditLeader({ leaderId: l.id, approve: true, commissionRate: 5 })
}

/* ---------------- 自提点 ---------------- */

export async function upsertPickup(payload = {}) {
  const raw = payload.pickup || {}
  await delay(200)
  const d = load()
  const leader = d.leaders.find((l) => l.openid === ME && l.status === 'approved')
  if (!leader) return fail(403, '请先成为团长')

  const doc = {
    name: String(raw.name || '').slice(0, 40),
    address: String(raw.address || '').slice(0, 120),
    contact: String(raw.contact || '').slice(0, 20),
    openHours: String(raw.openHours || '').slice(0, 40),
    updatedAt: now(),
  }
  if (!doc.name || !doc.address) return fail(400, '自提点名称与地址必填')

  if (raw.id) {
    const exist = d.pickups.find((p) => p.id === raw.id && p.leaderId === ME)
    if (!exist) return fail(404, '自提点不存在或不属于你')
    Object.assign(exist, doc)
    save()
    return { ok: true, pickup: clone(exist) }
  }
  const created = Object.assign(
    { id: genId('P'), leaderId: ME, leaderName: leader.nickname || '', status: 'active', createdAt: now() },
    doc,
  )
  d.pickups.push(created)
  save()
  return { ok: true, pickup: clone(created), isNew: true }
}

export async function removePickup(p = {}) {
  const id = p.id
  await delay(160)
  const d = load()
  const i = d.pickups.findIndex((p) => p.id === id && p.leaderId === ME)
  if (i < 0) return fail(404, '自提点不存在或不属于你')
  d.pickups[i].status = 'disabled'
  save()
  return { ok: true, removed: true }
}

/* ---------------- 团期 ---------------- */

export async function createGroup(payload = {}) {
  const raw = payload.group || {}
  await delay(300)
  const d = load()
  const leader = d.leaders.find((l) => l.openid === ME && l.status === 'approved')
  if (!leader) return fail(403, '只有团长可以开团')

  const items = (raw.items || []).slice(0, 30)
  if (!items.length) return fail(400, '请至少选择一件团购商品')
  const endAt = Number(raw.endAt) || now() + 7 * DAY
  if (endAt <= now()) return fail(400, '截单时间必须晚于当前时间')

  const pickup = raw.pickupId ? d.pickups.find((p) => p.id === raw.pickupId) : null
  if (raw.pickupId && !pickup) return fail(404, '自提点不存在')
  if (pickup && pickup.leaderId !== ME) return fail(403, '该自提点不属于你')

  const doc = {
    id: genId('G'),
    leaderId: ME,
    leaderName: leader.nickname || '团长',
    leaderAvatar: leader.avatar || '',
    title: String(raw.title || '').slice(0, 40) || '本期团购',
    desc: String(raw.desc || '').slice(0, 200),
    cover: String(raw.cover || '').slice(0, 512),
    pickupId: pickup ? pickup.id : '',
    pickupName: pickup ? pickup.name : String(raw.pickupName || '').slice(0, 40),
    pickupAt: Number(raw.pickupAt) || endAt + DAY,
    endAt,
    minAmount: Math.max(0, Math.round(Number(raw.minAmount) || 0)),
    minQty: Math.max(0, Math.round(Number(raw.minQty) || 0)),
    items: items.map((it) => ({
      foodId: String(it.foodId || '').slice(0, 40),
      skuId: String(it.skuId || '').slice(0, 40),
      name: String(it.name || '').slice(0, 40),
      cover: String(it.cover || '').slice(0, 512),
      unit: String(it.unit || '份').slice(0, 8),
      groupPrice: Math.round(Number(it.groupPrice) || 0),
      originPrice: Math.round(Number(it.originPrice) || 0),
      limit: Math.max(1, Math.min(99, Number(it.limit) || 20)),
      sold: 0,
    })),
    status: 'recruiting',
    stats: { members: 0, qty: 0, amount: 0 },
    createdAt: now(),
    updatedAt: now(),
  }
  d.groups.push(doc)
  if (leader.stats) leader.stats.groups = (leader.stats.groups || 0) + 1
  save()
  return { ok: true, group: clone(doc) }
}

/** 重算团期统计：只认已付款 / 已提货的跟单（未付款不算成团进度） */
function refreshStats(groupId) {
  const d = load()
  const list = d.orders.filter((o) => o.groupId === groupId && (o.status === 'paid' || o.status === 'picked'))
  let qty = 0
  let amount = 0
  const members = new Set()
  list.forEach((o) => {
    qty += Number(o.qty) || 0
    amount += Number(o.amount) || 0
    if (o.openid) members.add(o.openid)
  })
  const g = d.groups.find((x) => x.id === groupId)
  if (g) g.stats = { members: members.size, qty, amount }
  return { members: members.size, qty, amount }
}

export async function joinGroup(p = {}) {
  await delay(320)
  const d = load()
  const items = Array.isArray(p.items) ? p.items : []
  if (!items.length) return fail(400, '请先选择要买的商品')

  const g = d.groups.find((x) => x.id === p.groupId)
  if (!g) return fail(404, '团期不存在')
  if (g.status !== 'recruiting') return fail(409, '该团已结束招募')
  if (g.endAt && g.endAt < now()) return fail(409, '已过截单时间')

  const priceMap = {}
  ;(g.items || []).forEach((it) => {
    priceMap[`${it.foodId}|${it.skuId}`] = it
  })

  let amount = 0
  let qty = 0
  const detail = []
  for (const raw of items) {
    const gi = priceMap[`${raw.foodId}|${raw.skuId}`]
    if (!gi) return fail(400, '团购中没有这件商品：' + (raw.name || ''))
    const n = Math.max(1, Math.min(gi.limit || 20, Math.round(Number(raw.qty) || 1)))
    const prev = d.orders
      .filter((o) => o.groupId === g.id && o.openid === ME && ['unpaid', 'paid', 'picked'].includes(o.status))
      .reduce((sum, o) => sum + (o.items || []).filter((it) => it.foodId === gi.foodId && it.skuId === gi.skuId).reduce((s, it) => s + (Number(it.qty) || 0), 0), 0)
    if (prev + n > (gi.limit || 20)) {
      return fail(409, `「${gi.name}」每人限购 ${gi.limit || 20} 件，你已订 ${prev} 件`)
    }
    const sub = gi.groupPrice * n
    amount += sub
    qty += n
    detail.push({
      foodId: gi.foodId, skuId: gi.skuId, name: gi.name, cover: gi.cover, unit: gi.unit,
      price: gi.groupPrice, qty: n, subAmount: sub,
    })
  }
  if (amount <= 0) return fail(400, '金额异常')

  const doc = {
    id: genId('GO'),
    groupId: g.id,
    groupTitle: g.title,
    openid: ME,
    nickname: String(p.nickname || '邻居').slice(0, 24),
    avatar: String(p.avatar || '').slice(0, 512),
    remark: String(p.remark || '').slice(0, 100),
    items: detail,
    qty,
    amount,
    commission: Math.round((amount * DEFAULT_COMMISSION_RATE) / 100),
    status: 'unpaid',
    createdAt: now(),
    updatedAt: now(),
  }
  d.orders.push(doc)
  save()
  return { ok: true, order: clone(doc), groupId: g.id }
}

/** 跟单付款（演示：直接置为已付；真实环境走微信支付，闸门受 PAY_GATE_MODE 控制） */
export async function payGroupOrder(orderId) {
  await delay(300)
  const d = load()
  const o = d.orders.find((x) => x.id === orderId)
  if (!o) return fail(404, '跟单不存在')
  if (o.status === 'paid') return { ok: true, already: true }
  if (o.status !== 'unpaid') return fail(409, '该跟单不可支付')
  o.status = 'paid'
  o.paidAt = now()
  o.updatedAt = now()
  save()
  refreshStats(o.groupId)
  save()
  return { ok: true, paid: true }
}

export async function updateGroupStatus(p = {}) {
  await delay(240)
  const d = load()
  const g = d.groups.find((x) => x.id === p.groupId)
  if (!g) return fail(404, '团期不存在')
  if (g.leaderId !== ME && !ADMIN_MODE) return fail(403, '无权操作他人的团')

  const next = String(p.status || '')
  if (!['locked', 'delivering', 'done', 'closed'].includes(next)) return fail(400, '不支持的状态：' + next)

  let stats = refreshStats(g.id)
  if (next === 'locked') {
    const minAmount = Number(g.minAmount || 0)
    const minQty = Number(g.minQty || 0)
    const reached = (minAmount > 0 && stats.amount >= minAmount) || (minQty > 0 && stats.qty >= minQty)
    if (!reached) return fail(409, '未达成团门槛，若确认放弃请先流团', { stats })
  }
  g.status = next
  g.updatedAt = now()
  if (next === 'closed') {
    d.orders.filter((o) => o.groupId === g.id && o.status === 'paid').forEach((o) => {
      o.status = 'refunded'
      o.closedAt = now()
    })
  }
  save()
  return { ok: true, status: next, stats }
}

export async function pickupConfirm(p = {}) {
  const orderId = p.orderId
  await delay(200)
  const d = load()
  const o = d.orders.find((x) => x.id === orderId)
  if (!o) return fail(404, '跟单不存在')
  const g = d.groups.find((x) => x.id === o.groupId)
  if (!g) return fail(404, '团期不存在')
  if (g.leaderId !== ME && !ADMIN_MODE) return fail(403, '无权核销他人团期的跟单')
  if (o.status === 'picked') return { ok: true, already: true }
  if (o.status !== 'paid') return fail(409, '该跟单尚未付款，不能核销')
  o.status = 'picked'
  o.pickedAt = now()
  save()
  return { ok: true, picked: true }
}

/** 开团选品用：把商城商品转成可选的团购条目 */
export async function candidateFoods() {
  await delay(80)
  const list = []
  mockFoods.slice(0, 80).forEach((f) => {
    ;(f.skus || [{ id: '' }]).forEach((sku) => {
      list.push({
        foodId: f.id,
        skuId: sku.id,
        name: `${f.name}${sku.name ? ' · ' + sku.name : ''}`,
        cover: (f.images && f.images[0]) || '',
        unit: f.unit || '份',
        price: sku.price || f.price,
        origin: f.origin || '',
      })
    })
  })
  return { ok: true, list }
}
