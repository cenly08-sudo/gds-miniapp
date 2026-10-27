/**
 * mock 路由分发
 * 请求格式与 utils/request.js 一致：{ url, method, data }
 * 返回：业务数据（成功） 或 { __error: true, code, message }（失败）
 */

import mockPosts, { commentSeed } from './posts'
import mockFoods from './foods'
import mockYards from './yards'
import { mockUser, mockMyPosts, mockVisitors } from './user'
import { buildReviews, summarizeReviews } from './food-reviews'
import { PLAZA_THRESHOLD } from '@/constants'

/** 提现门槛（分）— 50 元 */
const WITHDRAW_THRESHOLD = 5000

// 本地占位图池（随包拷贝，模拟器/真机稳定可见）
const MOCK_POOL = Array.from({ length: 40 }, (_, i) => `/static/mock/ph-${String(i + 1).padStart(2, '0')}.jpg`)
const seedHash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }
const mockImg = (seed) => MOCK_POOL[seedHash(seed) % MOCK_POOL.length]

/** 计算单笔分享奖励：商家让利比例 × 30%，商家未让利则返回 0（依用户需求） */
const calcShareRebate = (food) => {
  if (!food || !food.shareRebateRate || food.shareRebateRate <= 0) return 0
  // 按商品总价计算（而非单件单价），需要总价作为参数
  return Math.floor(food.subtotal * food.shareRebateRate * 0.3)
}

const clone = (v) => JSON.parse(JSON.stringify(v))

// 可变副本：让点赞、发帖等写操作在本次会话内"看起来是真的"
let posts = clone(mockPosts)
const foods = clone(mockFoods)
const yards = clone(mockYards)

/* 消息中心示例数据（mock 期；真实环境由 notifications 集合下发） */
const now0 = Date.now()
const mockNotifications = [
  { id: 'n1', type: 'like', title: '阿元 赞了你的帖子', content: '《院里的柿子熟了》', relatedType: 'post', relatedId: 'p1001', isRead: false, createdAt: now0 - 8 * 60 * 1000 },
  { id: 'n2', type: 'comment', title: '小满 评论了你的帖子', content: '“这个做法我也要试试！”', relatedType: 'post', relatedId: 'p1002', isRead: false, createdAt: now0 - 52 * 60 * 1000 },
  { id: 'n3', type: 'follow', title: '新粉丝关注了你', content: '耕读小白 关注了你', relatedType: 'user', relatedId: 'u9021', isRead: false, createdAt: now0 - 3 * 3600 * 1000 },
  { id: 'n4', type: 'order', title: '订单已支付', content: '订单 No.20261013001 已支付 ¥118.00', relatedType: 'order', relatedId: 'o20261013001', isRead: true, createdAt: now0 - 6 * 3600 * 1000 },
  { id: 'n5', type: 'rebate', title: '分享返利到账', content: '好友通过你的分享下单，奖励 ¥3.54 已入账', relatedType: null, relatedId: null, isRead: false, createdAt: now0 - 9 * 3600 * 1000 },
  { id: 'n6', type: 'system', title: '平台公告', content: '《耕读社内容公约》更新，请前往「设置」查阅', relatedType: null, relatedId: null, isRead: true, createdAt: now0 - 1 * 86400 * 1000 },
  { id: 'n7', type: 'like', title: '院主 赞了你的帖子', content: '《周末去摘杨梅》', relatedType: 'post', relatedId: 'p1003', isRead: false, createdAt: now0 - 26 * 3600 * 1000 },
  { id: 'n8', type: 'order', title: '订单待发货', content: '订单 No.20261012088 待商家发货', relatedType: 'order', relatedId: 'o20261012088', isRead: true, createdAt: now0 - 2 * 86400 * 1000 },
  { id: 'n9', type: 'comment', title: '阿元 回复了你的评论', content: '“下次一起来！”', relatedType: 'post', relatedId: 'p1001', isRead: false, createdAt: now0 - 30 * 60 * 1000 },
]
let notifications = clone(mockNotifications)
const comments = clone(commentSeed)

/* ---------------- 举报 / 屏蔽（演示期，随会话保持） ----------------
 * reports：帖子 / 评论 / 用户 三类举报
 * blocked：当前登录用户（mockUser）屏蔽的人 id 集合，用于 feed 与访客空间过滤
 */
const MOCK_REPORTS = [
  { id: 'rp1', reporterId: 'u1000', targetType: 'post', targetId: 'p1002', targetUserId: 'u2002', reason: '垃圾广告', detail: '疑似推销', status: 'pending', handlerId: '', handleAction: '', handleNote: '', createdAt: Date.now() - 3600000, handledAt: 0 },
  { id: 'rp2', reporterId: 'u1000', targetType: 'user', targetId: 'u2003', targetUserId: 'u2003', reason: '人身攻击', detail: '', status: 'resolved', handlerId: 'u1000', handleAction: 'warn', handleNote: '已警告', createdAt: Date.now() - 86400000, handledAt: Date.now() - 80000000 },
]
const blocked = new Set() // mockUser 屏蔽的用户 id

/* ---------------- 收藏体系（帖子 / 商品 / 房源 三合一） ---------------- */
const FAV_TYPES = ['post', 'food', 'yard']
// 以 `type:id` 为 key 的集合；预置几条演示数据，保证首次进入「我的收藏」不空
const favorites = new Set(['post:p1001', 'post:p1003', 'food:f3001', 'yard:y4001', 'yard:y4003'])

// 院子评论：以 yard id 为 key 的数组（种子来自各 yard.commentList）
const yardComments = {}
yards.forEach((y) => {
  yardComments[y.id] = clone(y.commentList || [])
})

// 食材全部归属到当前 mockUser 名下（演示用：所有商品都视为"我开的店"）
foods.forEach((f) => {
  f.createdBy = mockUser.id
  f.shopStatus = 'open'
})
// 院子归属：按 ownerType 把 ownerId 也填上（mock 阶段全部归 u1000，方便后台看自己院子）
yards.forEach((y) => {
  y.ownerId = y.ownerId || mockUser.id
})

/* ---------------- 扩展：店铺申请 / 操作日志 / 钱包流水 ---------------- */
// 店铺申请队列
const MOCK_SHOP_APPS = [
  { id: 'sa1', userId: 'u1002', name: '小李健康食材', category: '健康食材', contact: '13900001002', intro: '做云南野生菌的，想加入平台', licenseUrl: '', status: 'pending', createdAt: Date.now() - 2 * 86400000 },
  { id: 'sa2', userId: 'u1003', name: '王姐的米', category: '健康食材', contact: '13900001003', intro: '自家种的大米', licenseUrl: '', status: 'pending', createdAt: Date.now() - 1 * 86400000 },
]
// 操作日志（admin 端可见）
const MOCK_LOGS = [
  { id: 'l1', actor: 'u1000', actorName: '大卫哥哥', action: '审核通过帖子', target: 'p1003', createdAt: Date.now() - 5 * 3600000 },
  { id: 'l2', actor: 'u1000', actorName: '大卫哥哥', action: '上下架商品', target: 'f3002', createdAt: Date.now() - 4 * 3600000 },
  { id: 'l3', actor: 'u1000', actorName: '大卫哥哥', action: '发货', target: 'o1003', createdAt: Date.now() - 2 * 3600000 },
  { id: 'l4', actor: 'u1000', actorName: '大卫哥哥', action: '确认收货', target: 'o1002', createdAt: Date.now() - 1 * 3600000 },
]
// 钱包流水（按时间倒序显示）
const MOCK_WALLET_LEDGER = []

/** 记录操作日志（写入 MOCK_LOGS） */
const pushLog = (action, target = '') => {
  MOCK_LOGS.unshift({
    id: 'l' + Date.now() + Math.floor(Math.random() * 1000),
    actor: mockUser.id,
    actorName: mockUser.nickname,
    action,
    target,
    createdAt: Date.now(),
  })
  // 演示期保留 100 条
  if (MOCK_LOGS.length > 100) MOCK_LOGS.length = 100
}

/** 写一条钱包流水 + 更新余额（金额单位：分） */
const appendLedger = ({ type, amount, memo }) => {
  const before = mockUser.wallet.pending
  MOCK_WALLET_LEDGER.unshift({
    id: 'wl' + Date.now() + Math.floor(Math.random() * 1000),
    type,                              // reward / withdraw / refund
    amount,                            // 正数入账、负数出账
    before,
    after: Math.max(0, before + amount),
    memo,
    createdAt: Date.now(),
  })
  if (type === 'reward' || type === 'refund') {
    mockUser.wallet.pending = Math.max(0, before + amount)
    if (amount > 0) mockUser.wallet.total += amount
  } else if (type === 'withdraw') {
    mockUser.wallet.pending = Math.max(0, before + amount)
    if (amount < 0) mockUser.wallet.withdrawn += -amount
  }
  if (MOCK_WALLET_LEDGER.length > 200) MOCK_WALLET_LEDGER.length = 200
}
/* 预定单持久化到本地存储：mock 阶段重启小程序不丢单（真实云环境落库后不依赖此机制） */
const BOOKING_STORE_KEY = 'gds_mock_bookings'
let bookings = (() => {
  try {
    const saved = typeof uni !== 'undefined' ? uni.getStorageSync(BOOKING_STORE_KEY) : ''
    return Array.isArray(saved) ? saved : []
  } catch (e) {
    return []
  }
})()
const persistBookings = () => {
  try {
    if (typeof uni !== 'undefined') uni.setStorageSync(BOOKING_STORE_KEY, bookings)
  } catch (e) { /* 存储满/隐私模式忽略 */ }
}
let bookingSeq = (() => {
  const maxId = bookings.reduce((n, b) => {
    const m = /^b(\d+)$/.exec(String(b.id || ''))
    return m ? Math.max(n, Number(m[1])) : n
  }, 5000)
  return maxId + 1
})()

/* ---------------- 内容审核（机审模拟） ----------------
 * 真实环境：微信 mediaCheckAsync 提交后 30 分钟内回调，后端 /security/* 接收并落库。
 * mock 阶段：提交后 2.5 秒自动出结论，采用「惰性推进」——
 *   不依赖 setTimeout（页面切走就丢了），每次读取审核状态时顺带结算到期任务。
 *
 * 演示「审核不通过」：帖子标题或正文里带上「违规测试」四个字即可。
 */
const AUDIT_REJECT_HINTS = ['违规测试', '测试违规']
const AUDIT_DELAY = 2500

/** traceId -> 审核任务 */
const auditTasks = new Map()
/** 'type:id' -> 聚合状态 */
const auditTargets = new Map()

const auditKeyOf = (t, id) => `${t}:${id}`

/** 查业务对象（决定 machine 审核结论时用） */
const auditFindTarget = (targetType, targetId) => {
  if (targetType === 'post') return posts.find((x) => x.id === targetId)
  if (targetType === 'goods') return foods.find((x) => x.id === targetId)
  if (targetType === 'yard') return yards.find((x) => x.id === targetId)
  return null
}

/** 模拟机审结论：命中提示词 → risky，否则 pass */
const auditDecide = (targetType, targetId) => {
  const obj = auditFindTarget(targetType, targetId)
  const text = obj ? [obj.title, obj.content, obj.name, obj.desc, obj.copy].filter(Boolean).join(' ') : ''
  if (AUDIT_REJECT_HINTS.some((kw) => text.includes(kw))) {
    return { status: 'risky', label: '20002', labelText: '违规内容' }
  }
  return { status: 'pass', label: '100', labelText: '正常' }
}

/** 把审核结论写回业务对象（列表/详情靠这个字段过滤） */
const applyAudit = (targetType, targetId, status) => {
  const obj = auditFindTarget(targetType, targetId)
  if (obj) obj.auditStatus = status
}

/** 结算所有到期任务 */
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
      traceId,
      targetType,
      targetId,
      fileKey: it.fileKey || it.mediaUrl || '',
      mediaType: it.mediaType || 'image',
      status: 'pending',
      label: '',
      labelText: '',
      createdAt: now,
      updatedAt: now,
    })
    return { fileKey: it.fileKey || it.mediaUrl || '', traceId, ok: true, status: 'pending' }
  })

  auditTargets.set(auditKeyOf(targetType, targetId), {
    targetType,
    targetId,
    status: 'pending',
    labels: [],
    count: tasks.length,
    updatedAt: now,
    dueAt: now + AUDIT_DELAY,
  })
  applyAudit(targetType, targetId, 'pending')

  return {
    ok: true,
    mode: 'mock',
    message: `已提交自动审核，约 ${AUDIT_DELAY / 1000} 秒出结果（mock 模拟微信异步回调）`,
    auditStatus: 'pending',
    tasks,
  }
}

const auditGetTarget = (targetType, targetId) => {
  auditTick()
  const st = auditTargets.get(auditKeyOf(targetType, targetId))
  if (!st) return { targetType, targetId, status: 'pass', labels: [], count: 0 }
  const { dueAt, ...rest } = st
  // 未到时给前端一个剩余毫秒数，方便页面显示「审核中…」
  return dueAt ? { ...rest, pendingMs: Math.max(0, dueAt - Date.now()) } : rest
}

/**
 * 可见性过滤：未过审的内容只对作者本人可见
 * 列表/详情都要过这一道，否则「先存后检」就白做了
 */
const auditVisible = (obj) => {
  const st = obj.auditStatus || 'pass'
  if (st === 'pass') return true
  return obj.authorId === mockUser.id || obj.ownerId === mockUser.id || obj.createdBy === mockUser.id
}


// 订单（健康食材电商）：状态机 unpaid → paid(待发货) → shipped(已发货/待收货) → done(已完成) → closed(已关闭)
let orders = []
let orderSeq = 8000

function paginate(list, { page = 1, pageSize = 10 } = {}) {
  const p = Number(page) || 1
  const size = Number(pageSize) || 10
  const start = (p - 1) * size
  const slice = list.slice(start, start + size)
  return {
    list: slice,
    page: p,
    pageSize: size,
    total: list.length,
    hasMore: start + size < list.length,
  }
}

/** 帖子热度：浏览 + 点赞 + 分享（用于排序，仅展示用） */
const heatOf = (p) => p.views + p.likes * 2 + p.shares * 3

/** 入池判定：任一指标 ≥ 阈值 */
const qualifyPlaza = (p) =>
  p.likes >= PLAZA_THRESHOLD || p.shares >= PLAZA_THRESHOLD || p.views >= PLAZA_THRESHOLD

/** 管理后台演示数据：成员 / 用户 */
const MOCK_MEMBERS = [
  { id: 'u1001', name: '耕读小院·青山', role: 'owner', community: '青山社区', joinedAt: Date.now() - 86400000 * 40, posts: 12, status: '正常' },
  { id: 'u1002', name: '社员小李', role: 'member', community: '青山社区', joinedAt: Date.now() - 86400000 * 20, posts: 3, status: '正常' },
  { id: 'u1003', name: '社员王姐', role: 'member', community: '书院社区', joinedAt: Date.now() - 86400000 * 12, posts: 5, status: '正常' },
  { id: 'u1004', name: '待审申请人', role: 'member', community: '—', joinedAt: Date.now() - 86400000 * 2, posts: 0, status: '待审核' },
]
const MOCK_USERS = [
  { id: 'u1000', name: '大卫哥哥', role: 'admin', phone: '138****0000', posts: 8, banned: false },
  ...MOCK_MEMBERS.map((m) => ({ id: m.id, name: m.name, role: m.role, phone: '139****' + m.id.slice(-4), posts: m.posts, banned: false })),
]

const routes = [
  /* ---------------- 用户 ---------------- */
  {
    method: 'POST',
    pattern: /^\/users\/login$/,
    handler: () => ({
      token: 'mock_token_' + Date.now(),
      userInfo: clone(mockUser),
    }),
  },
  {
    method: 'GET',
    pattern: /^\/users\/me$/,
    handler: () => clone(mockUser),
  },
  {
    method: 'PUT',
    pattern: /^\/users\/me$/,
    handler: ({ data }) => Object.assign(mockUser, data, { id: mockUser.id }),
  },
  /* 访客模式：查看任意用户的公开空间档案（GET /users/:id，me 已在前面精确匹配） */
  {
    method: 'GET',
    pattern: /^\/users\/([^/]+)$/,
    handler: ({ params }) => {
      const id = params[0]
      if (id === 'me') return clone(mockUser)
      const found = mockVisitors.find((u) => u.id === id)
      if (found) return clone(found)
      // 兜底：未知 id 也返回一份公开档案，避免访客空间空白报错
      return clone({
        id,
        role: 'member',
        nickname: '耕读伙伴' + id.slice(-4),
        avatar: mockImg(id),
        bio: '这个人很低调，还没有填写简介～',
        level: '普通用户',
        levelName: '普通用户',
        gender: 0,
        city: '',
        stats: { posts: 0, likes: 0, favorites: 0, bookings: 0 },
        spaceBg: '',
      })
    },
  },
  /* 访客模式 + 我的帖子：GET /users/:id/posts（id 为 me 时即当前登录用户）
     注意：本路由是通配的，注册顺序在 /users/me/posts 之前，因此必须自己处理 me，
     否则请求会落到这里、把 me 当成普通 userId，导致「我的空间 · 我的帖子」永远为空。 */
  {
    method: 'GET',
    pattern: /^\/users\/([^/]+)\/posts$/,
    handler: ({ params }) => {
      const raw = params[0]
      const id = raw === 'me' ? mockUser.id : raw
      // 访客若屏蔽了空间主人，整页不展示其帖子
      if (id !== mockUser.id && blocked.has(id)) return []
      let list = posts.filter((p) => p.authorId === id).map(clone)
      if (!list.length && id !== mockUser.id) {
        // 访客用户暂无专属帖子：从其公开帖子里虚拟归属几篇，保证"TA的空间"非空
        list = posts
          .filter((p) => p.isInPlaza)
          .slice(0, 4)
          .map((p) => ({ ...clone(p), authorId: id, authorName: 'TA', authorAvatar: mockImg(id), liked: false }))
      }
      list.sort((a, b) => b.createdAt - a.createdAt)
      return list
    },
  },
  /* 邀请信息：邀请码 + 已邀请人数 + 累计奖励（统计历史订单 shareRebateAmount） */
  {
    method: 'GET',
    pattern: /^\/users\/me\/invite$/,
    handler: () => {
      const totalInviteReward = orders
        .filter((o) => o.shareRebateAmount > 0)
        .reduce((s, o) => s + o.shareRebateAmount, 0)
      return {
        inviteCode: mockUser.inviteCode,
        inviteUrl: `pages/index/index?inviter=${mockUser.inviteCode}`,
        inviterId: mockUser.inviterId || '',
        invitedCount: mockMyPosts.length, // mock 演示用真实字段：已邀请人=自己发帖被浏览的次数无意义，这里借代 0
        // 真实环境：另建 MOCK_INVITED 数组记录被邀请的 user id
        totalInviteReward,
        wallet: clone(mockUser.wallet || { pending: 0, total: 0, withdrawn: 0 }),
      }
    },
  },
  /* 绑定推荐人（一次性） */
  {
    method: 'POST',
    pattern: /^\/users\/me\/bind-inviter$/,
    handler: ({ data }) => {
      if (mockUser.inviterId) {
        return { __error: true, code: 409, message: '已绑定过推荐人，不可更换' }
      }
      const code = (data && data.inviteCode) || ''
      if (!code) return { __error: true, code: 400, message: '邀请码不能为空' }
      if (code === mockUser.inviteCode) {
        return { __error: true, code: 400, message: '不能填写自己的邀请码' }
      }
      // mock 阶段：直接记为 inviterId（真实环境应调 GET /users?inviteCode=code 拿 user id）
      mockUser.inviterId = `inviter-of-${code}`
      return clone({ inviterId: mockUser.inviterId })
    },
  },
  /* 提现申请（满 50 元） */
  {
    method: 'POST',
    pattern: /^\/users\/me\/wallet\/withdraw$/,
    handler: ({ data = {} }) => {
      const amount = Math.max(0, Number(data.amount) || 0)
      if (amount < WITHDRAW_THRESHOLD) {
        return { __error: true, code: 400, message: `提现金额需满 ${WITHDRAW_THRESHOLD / 100} 元` }
      }
      const pending = (mockUser.wallet && mockUser.wallet.pending) || 0
      if (amount > pending) {
        return { __error: true, code: 400, message: '可提现余额不足' }
      }
      // 模拟扣减 + 累计
      mockUser.wallet.pending -= amount
      mockUser.wallet.withdrawn = (mockUser.wallet.withdrawn || 0) + amount
      return {
        success: true,
        withdrawAmount: amount,
        pending: mockUser.wallet.pending,
        withdrawn: mockUser.wallet.withdrawn,
        message: '已提交提现申请，预计 1-3 个工作日到账',
      }
    },
  },
  /* 说明：GET /users/me/posts 由上方通配路由 /users/:id/posts 统一处理（已内建 me 分支），
     此处不再重复注册，避免被通配路由遮蔽形成死代码。 */

  /* ---------------- 帖子 ---------------- */
  {
    method: 'GET',
    pattern: /^\/posts$/,
    handler: ({ data = {} }) => {
      const { sort = 'new', topic, keyword, plaza, authorId, page, pageSize } = data
      auditTick()
      let list = posts.slice()
      // 未过审的内容只有作者本人能看到（先存后检的可见性规则）
      list = list.filter(auditVisible)
      // 屏蔽过滤：当前用户屏蔽的人，其帖子不在 feed 出现
      if (blocked.size) list = list.filter((p) => !blocked.has(p.authorId))
      if (plaza) list = list.filter(qualifyPlaza)
      if (topic && topic !== 'all') list = list.filter((p) => p.topicKey === topic)
      if (authorId) list = list.filter((p) => p.authorId === authorId)
      if (keyword) {
        const kw = String(keyword).trim()
        list = list.filter((p) => (p.title + p.content).includes(kw))
      }
      // 标注是否已入池
      list = list.map((p) => ({ ...p, isInPlaza: qualifyPlaza(p) }))
      list.sort((a, b) => (sort === 'hot' ? heatOf(b) - heatOf(a) : b.createdAt - a.createdAt))
      return paginate(list, { page, pageSize })
    },
  },
  {
    method: 'GET',
    pattern: /^\/posts\/([^/]+)$/,
    handler: ({ params }) => {
      auditTick()
      const p = posts.find((x) => x.id === params[0])
      if (!p) return { __error: true, code: 404, message: '帖子不存在或已删除' }
      const st = p.auditStatus || 'pass'
      // 未过审且不是自己的 → 对外不可见（作者本人仍能预览自己审核中的内容）
      if (st !== 'pass' && !auditVisible(p)) {
        return { __error: true, code: 404, message: '内容审核中，暂不可见' }
      }
      p.views += 1 // 浏览 +1
      return { ...clone(p), isInPlaza: qualifyPlaza(p), visibleToOthers: st === 'pass' }
    },
  },
  {
    method: 'POST',
    pattern: /^\/posts$/,
    handler: ({ data }) => {
      const now = Date.now()
      const post = {
        id: 'p' + (postSeq++),
        authorId: mockUser.id,
        authorName: mockUser.nickname,
        authorAvatar: mockUser.avatar,
        authorLevel: mockUser.level,
        topicKey: data.topicKey || 'tianyuan',
        title: data.title || '',
        content: data.content || '',
        images: data.images || [],
        audio: data.audio || null,
        likes: 0,
        comments: 0,
        shares: 0,
        views: 0,
        isInPlaza: false,
        // 有图/有音频 → 先标待审，前端随后调 /security/media/submit 提交；
        // 纯文字帖直接放行（文本已在发布前同步检测过）
        auditStatus: (data.images && data.images.length) || data.audio ? 'pending' : 'pass',
        linkedGoods: data.linkedGoods || null,
        linkedYard: data.linkedYard || null,
        createdAt: now,
        liked: false,
      }
      posts.unshift(post)
      if (!mockMyPosts.includes(post.id)) mockMyPosts.unshift(post.id)
      return clone(post)
    },
  },
  /* 编辑已发布帖子（只允许改内容类字段） */
  {
    method: 'PUT',
    pattern: /^\/posts\/([^/]+)$/,
    handler: ({ params, data = {} }) => {
      const p = posts.find((x) => x.id === params[0])
      if (!p) return { __error: true, code: 404, message: '帖子不存在' }
      if (p.authorId !== mockUser.id) return { __error: true, code: 403, message: '只能编辑自己的帖子' }

      const EDITABLE = ['title', 'content', 'images', 'topicKey', 'audio', 'linkedGoods', 'linkedYard']
      EDITABLE.forEach((k) => {
        if (k in data) p[k] = data[k]
      })
      // 换了图片 / 音乐 → 重新送审；纯改文字不动审核结论，避免正常编辑被反复下架
      const mediaChanged = 'images' in data || 'audio' in data
      if (mediaChanged) {
        const hasMedia = (p.images && p.images.length) || p.audio
        p.auditStatus = hasMedia ? 'pending' : 'pass'
      }
      p.updatedAt = Date.now()
      return clone(p)
    },
  },
  {
    method: 'POST',
    pattern: /^\/posts\/([^/]+)\/like$/,
    handler: ({ params }) => {
      const p = posts.find((x) => x.id === params[0])
      if (!p) return { __error: true, code: 404, message: '帖子不存在' }
      p.liked = !p.liked
      p.likes += p.liked ? 1 : -1
      if (p.likes < 0) p.likes = 0
      return { id: p.id, liked: p.liked, likes: p.likes, isInPlaza: qualifyPlaza(p) }
    },
  },
  {
    method: 'POST',
    pattern: /^\/posts\/([^/]+)\/share$/,
    handler: ({ params }) => {
      const p = posts.find((x) => x.id === params[0])
      if (!p) return { __error: true, code: 404, message: '帖子不存在' }
      p.shares += 1
      return { id: p.id, shares: p.shares, isInPlaza: qualifyPlaza(p) }
    },
  },
  {
    method: 'GET',
    pattern: /^\/posts\/([^/]+)\/comments$/,
    handler: ({ params }) => (comments[params[0]] || []).filter((c) => !blocked.has(c.userId)),
  },
  {
    method: 'POST',
    pattern: /^\/posts\/([^/]+)\/comments$/,
    handler: ({ params, data }) => {
      const id = params[0]
      const list = comments[id] || (comments[id] = [])
      const item = {
        id: 'c' + Date.now(),
        userId: mockUser.id,
        userName: mockUser.nickname,
        avatar: mockUser.avatar,
        content: data.content || '',
        createdAt: Date.now(),
      }
      list.unshift(item)
      const p = posts.find((x) => x.id === id)
      if (p) p.comments += 1
      return item
    },
  },

  /* ---------------- 食材 ---------------- */
  {
    method: 'GET',
    pattern: /^\/foods$/,
    handler: ({ data = {} }) => {
      const { category, keyword, sort = 'default', page, pageSize } = data
      auditTick()
      let list = foods.slice()
      list = list.filter(auditVisible)
      if (category && category !== 'all') list = list.filter((f) => f.category === category)
      if (keyword) {
        const kw = String(keyword).trim()
        list = list.filter((f) => (f.name + (f.tags || []).join('')).includes(kw))
      }
      if (sort === 'sales') list.sort((a, b) => b.sales - a.sales)
      else if (sort === 'priceAsc') list.sort((a, b) => a.price - b.price)
      else if (sort === 'priceDesc') list.sort((a, b) => b.price - a.price)
      return paginate(list.map(clone), { page, pageSize: pageSize || 20 })
    },
  },
  {
    method: 'GET',
    pattern: /^\/foods\/([^/]+)$/,
    handler: ({ params }) => {
      const f = foods.find((x) => x.id === params[0])
      if (!f) return { __error: true, code: 404, message: '商品不存在' }
      return clone(f)
    },
  },
  /* 商品评价 / 晒单（确定性生成，无需预存全量数据） */
  {
    method: 'GET',
    pattern: /^\/foods\/([^/]+)\/reviews$/,
    handler: ({ params, data = {} }) => {
      const f = foods.find((x) => x.id === params[0])
      if (!f) return { __error: true, code: 404, message: '商品不存在' }
      let list = buildReviews(f.id)
      // 支持「只看有图」
      if (data.filter === 'image') list = list.filter((r) => (r.images || []).length)
      const summary = summarizeReviews(buildReviews(f.id))
      return { list: clone(list), summary }
    },
  },
  /* 提交评价（演示：仅回成功，不落库） */
  {
    method: 'POST',
    pattern: /^\/foods\/([^/]+)\/reviews$/,
    handler: ({ data = {} }) => {
      const rating = Math.min(5, Math.max(1, Number(data.rating) || 5))
      return {
        ok: true,
        id: 'rv' + Date.now(),
        rating,
        content: data.content || '',
        createdAt: Date.now(),
        __log: '评价已提交（mock 演示，未落库）',
      }
    },
  },

  /* ---------------- 订单（健康食材电商） ---------------- */
  {
    method: 'POST',
    pattern: /^\/orders$/,
    handler: ({ data = {} }) => {
      const items = (data.items || []).map((it) => {
        const f = foods.find((x) => x.id === it.foodId)
        const sku = f && (f.skus || []).find((s) => s.id === it.skuId)
        const price = sku ? sku.price : f ? f.price : 0
        const qty = Math.max(1, Number(it.qty) || 1)
        const subtotal = price * qty
        return {
          foodId: it.foodId,
          name: f ? f.name : '商品',
          image: f ? (f.images && f.images[0]) || '' : '',
          skuId: it.skuId || '',
          skuName: sku ? sku.name : '',
          price,
          qty,
          subtotal,
          // 分享奖励：商家让利 × 30%，无让利=0
          shareRebate: f ? calcShareRebate({ ...f, subtotal }) : 0,
        }
      })
      const totalAmount = items.reduce((s, it) => s + it.subtotal, 0)
      // 整单累计分享奖励（邀请者实际到账金额）
      const totalShareRebate = items.reduce((s, it) => s + (it.shareRebate || 0), 0)
      if (!items.length) return { __error: true, code: 400, message: '订单中没有商品' }

      // 库存校验（防超卖）：同一 SKU 数量累加后不得超过库存
      const qtyBySku = {}
      data.items.forEach((it, i) => {
        const k = `${it.foodId}::${it.skuId || ''}`
        qtyBySku[k] = (qtyBySku[k] || 0) + Math.max(1, Number(it.qty) || 1)
      })
      for (const [k, qty] of Object.entries(qtyBySku)) {
        const [foodId, skuId] = k.split('::')
        const f = foods.find((x) => x.id === foodId)
        const sku = f && (f.skus || []).find((s) => s.id === skuId)
        const stock = sku ? Number(sku.stock) || 0 : f ? Number(f.stock) || 0 : 0
        if (stock > 0 && qty > stock) {
          return { __error: true, code: 400, message: `${f ? f.name : '商品'} 库存不足（仅剩 ${stock}）` }
        }
      }

      // 订单 owner：取本单第一件商品的创建人作为店铺主
      const firstFood = foods.find((x) => x.id === data.items[0].foodId)
      const ownerId = firstFood ? firstFood.createdBy : mockUser.id

      // 推荐关系：取本次请求的 inviterId（如有）作为本次订单的邀请人
      // 一次性绑定：mockUser.inviterId 未设置时才生效
      let inviterId = data.inviterId || ''
      if (inviterId && !mockUser.inviterId) {
        mockUser.inviterId = inviterId
      }
      // 实际订单上的邀请人：取已绑定的
      const effectiveInviter = mockUser.inviterId || inviterId || ''

      const order = {
        id: 'o' + orderSeq++,
        orderNo: 'GD' + Date.now(),
        items,
        totalAmount,
        ownerId,                              // 店铺主 userId（决定哪个 owner 能在后台看到这单）
        inviterId: effectiveInviter,          // 邀请人 user id（用于结算）
        shareRebateAmount: totalShareRebate,  // 实际分享奖励金额（分）
        address: data.address || { name: '', phone: '', detail: '' },
        remark: data.remark || '',
        payMethod: data.payMethod || 'wechat',
        status: 'unpaid',
        createdAt: Date.now(),
      }
      orders.unshift(order)
      return clone(order)
    },
  },
  {
    method: 'GET',
    pattern: /^\/orders$/,
    handler: ({ data = {} }) => {
      let list = orders.slice()
      if (data.status) list = list.filter((o) => o.status === data.status)
      return list.map(clone).sort((a, b) => b.createdAt - a.createdAt)
    },
  },
  {
    method: 'GET',
    pattern: /^\/orders\/([^/]+)$/,
    handler: ({ params }) => {
      const o = orders.find((x) => x.id === params[0])
      if (!o) return { __error: true, code: 404, message: '订单不存在' }
      return clone(o)
    },
  },
  {
    method: 'POST',
    pattern: /^\/orders\/([^/]+)\/pay$/,
    handler: ({ params }) => {
      const o = orders.find((x) => x.id === params[0])
      if (!o) return { __error: true, code: 404, message: '订单不存在' }
      if (o.status !== 'unpaid') return { __error: true, code: 409, message: '订单状态异常，无法支付' }
      o.status = 'paid'
      o.paidAt = Date.now()
      // 分享奖励入账（统一走 appendLedger，方便流水页展示）
      if (o.shareRebateAmount && o.shareRebateAmount > 0) {
        appendLedger({ type: 'reward', amount: o.shareRebateAmount, memo: `订单 ${o.orderNo} 分享奖励` })
      }
      pushLog('支付订单', o.orderNo)
      return clone(o)
    },
  },
  {
    method: 'POST',
    pattern: /^\/orders\/([^/]+)\/cancel$/,
    handler: ({ params }) => {
      const o = orders.find((x) => x.id === params[0])
      if (!o) return { __error: true, code: 404, message: '订单不存在' }
      if (o.status === 'done' || o.status === 'shipped') return { __error: true, code: 409, message: '该订单当前不可取消' }
      o.status = 'closed'
      o.closedAt = Date.now()
      return clone(o)
    },
  },
  {
    method: 'POST',
    pattern: /^\/orders\/([^/]+)\/ship$/,
    handler: ({ params, data = {} }) => {
      const o = orders.find((x) => x.id === params[0])
      if (!o) return { __error: true, code: 404, message: '订单不存在' }
      if (o.status !== 'paid') return { __error: true, code: 409, message: '仅「待发货」订单可发货' }
      o.status = 'shipped'
      o.shippedAt = Date.now()
      o.expressCompany = data.expressCompany || '顺丰速运'
      o.expressNo = data.expressNo || ('SF' + Math.floor(100000000 + Math.random() * 899999999))
      pushLog('发货', o.orderNo)
      return clone(o)
    },
  },
  {
    method: 'POST',
    pattern: /^\/orders\/([^/]+)\/confirm-receive$/,
    handler: ({ params }) => {
      const o = orders.find((x) => x.id === params[0])
      if (!o) return { __error: true, code: 404, message: '订单不存在' }
      if (o.status !== 'shipped') return { __error: true, code: 409, message: '订单尚未发货，无法确认收货' }
      o.status = 'done'
      o.doneAt = Date.now()
      pushLog('确认收货', o.orderNo)
      return clone(o)
    },
  },

  /* ---------------- 小院 ---------------- */
  {
    method: 'GET',
    pattern: /^\/yards$/,
    handler: ({ data = {} }) => {
      const { type, keyword, sort = 'default', page, pageSize } = data
      auditTick()
      let list = yards.slice()
      list = list.filter(auditVisible)
      if (type && type !== 'all') list = list.filter((y) => y.type === type)
      if (keyword) {
        const kw = String(keyword).trim()
        list = list.filter((y) => (y.name + y.city + (y.tags || []).join('')).includes(kw))
      }
      if (sort === 'rating') list.sort((a, b) => b.rating - a.rating)
      else if (sort === 'booked') list.sort((a, b) => b.bookedCount - a.bookedCount)
      return paginate(list.map(clone), { page, pageSize: pageSize || 20 })
    },
  },
  {
    method: 'GET',
    pattern: /^\/yards\/([^/]+)$/,
    handler: ({ params }) => {
      const y = yards.find((x) => x.id === params[0])
      if (!y) return { __error: true, code: 404, message: '院子不存在' }
      return clone(y)
    },
  },
  {
    method: 'POST',
    pattern: /^\/yards\/([^/]+)\/availability$/,
    handler: ({ params, data = {} }) => {
      const y = yards.find((x) => x.id === params[0])
      if (!y) return { __error: true, code: 404, message: '院子不存在' }
      return {
        yardId: y.id,
        period: data.period || 'month',
        available: true,
        price: data.period === 'week' ? y.priceWeek : data.period === 'year' ? y.priceYear : y.priceMonth,
        note: '该时段可预定',
      }
    },
  },
  {
    method: 'POST',
    pattern: /^\/yards\/([^/]+)\/like$/,
    handler: ({ params }) => {
      const y = yards.find((x) => x.id === params[0])
      if (!y) return { __error: true, code: 404, message: '院子不存在' }
      y.liked = !y.liked
      y.likeCount = (y.likeCount || 0) + (y.liked ? 1 : -1)
      if (y.likeCount < 0) y.likeCount = 0
      return { id: y.id, liked: y.liked, likes: y.likeCount }
    },
  },
  {
    method: 'POST',
    pattern: /^\/yards\/([^/]+)\/share$/,
    handler: ({ params }) => {
      const y = yards.find((x) => x.id === params[0])
      if (!y) return { __error: true, code: 404, message: '院子不存在' }
      y.shareCount = (y.shareCount || 0) + 1
      return { id: y.id, shares: y.shareCount }
    },
  },
  {
    method: 'GET',
    pattern: /^\/yards\/([^/]+)\/comments$/,
    handler: ({ params }) => clone(yardComments[params[0]] || []),
  },
  {
    method: 'POST',
    pattern: /^\/yards\/([^/]+)\/comments$/,
    handler: ({ params, data }) => {
      const id = params[0]
      const list = yardComments[id] || (yardComments[id] = [])
      const item = {
        id: 'yc' + Date.now(),
        userName: mockUser.nickname,
        avatar: mockUser.avatar,
        content: data.content || '',
        createdAt: Date.now(),
      }
      list.unshift(item)
      const y = yards.find((x) => x.id === id)
      if (y) y.commentCount = (y.commentCount || 0) + 1
      return item
    },
  },

  /* ---------------- 预定 ---------------- */
  {
    method: 'POST',
    pattern: /^\/bookings$/,
    handler: ({ data = {} }) => {
      const y = yards.find((x) => x.id === data.yardId)
      if (!y) return { __error: true, code: 404, message: '院子不存在' }
      // 院满/下架的不可下单（与页面「已订满」角标一致）
      if (y.available === false) return { __error: true, code: 409, message: '该院子已订满，请更换院子或时段' }
      const booking = {
        id: 'b' + bookingSeq++,
        yardId: y.id,
        yardName: y.name,
        cover: y.cover,
        ownerId: y.ownerId,                          // 院主 userId（决定哪个 owner 在后台看这单）
        period: data.period || 'month',
        // ⚠️ 院子房费只算给房东，平台不代收代付、不抽佣、不押押金：
        //    金额 = 单价 × 期数，落库存 unitPrice / periods 便于房东对账。
        unitPrice:
          data.period === 'week' ? y.priceWeek : data.period === 'year' ? y.priceYear : y.priceMonth,
        periods:
          data.period === 'week'
            ? 1
            : Math.max(1, Math.min(data.period === 'year' ? 5 : 24, Math.round(Number(data.months) || 1))),
        startDate: data.startDate || '',
        months:
          data.period === 'week'
            ? 1
            : Math.max(1, Math.min(data.period === 'year' ? 5 : 24, Math.round(Number(data.months) || 1))),
        guestName: data.guestName || '',
        guestPhone: data.guestPhone || '',
        remark: data.remark || '',
        amount:
          (data.period === 'week' ? y.priceWeek : data.period === 'year' ? y.priceYear : y.priceMonth) *
          (data.period === 'week'
            ? 1
            : Math.max(1, Math.min(data.period === 'year' ? 5 : 24, Math.round(Number(data.months) || 1)))),
        status: 'pending', // 一期线下收款，后台人工确认
        createdAt: Date.now(),
      }
      bookings.unshift(booking)
      persistBookings()
      return clone(booking)
    },
  },
  {
    method: 'GET',
    pattern: /^\/bookings$/,
    handler: () => bookings.map(clone),
  },
  /* 房态日历：返回某院子未来 N 天的可预定状态
   * - 依据 id + 日期 的稳定哈希生成「已预定」日（保证同一院子每次查询一致）
   * - 叠加真实 bookings 中该院子的占用区间 → 「已满」
   * 状态：available | booked（他人已订）| full（不可订）
   */
  {
    method: 'GET',
    pattern: /^\/yards\/([^/]+)\/calendar$/,
    handler: ({ params, data = {} }) => {
      const yardId = params[0]
      const y = yards.find((x) => x.id === yardId)
      if (!y) return { __error: true, code: 404, message: '院子不存在' }
      const days = Math.min(Math.max(Number(data.days) || 60, 14), 180)
      const start = new Date()
      start.setHours(0, 0, 0, 0)
      const today = start.getTime()
      const DAY = 86400000

      // 真实预定占用区间（pending / confirmed 都算占用）
      const occupied = bookings
        .filter((b) => b.yardId === yardId && b.status !== 'cancelled' && b.startDate)
        .map((b) => {
          const s = new Date(b.startDate).getTime()
          const unitDays = b.period === 'week' ? 7 : b.period === 'year' ? 365 : 30
          const span = (b.months || 1) * unitDays
          return [s, s + span * DAY]
        })

      const list = []
      for (let i = 0; i < days; i++) {
        const t = today + i * DAY
        const d = new Date(t)
        const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        let status = 'available'

        // 1) 已过今天 = 不可选
        if (i === 0) status = 'past'
        // 2) 真实占用
        else if (occupied.some(([s, e]) => t >= s && t < e)) status = 'full'
        // 3) 稳定伪随机：约 22% 的日子被订走
        else {
          const h = seedHash(yardId + dateStr)
          if (h % 100 < 22) status = 'booked'
        }

        list.push({ date: dateStr, ts: t, status, weekday: d.getDay() })
      }

      return { yardId, yardName: y.name, today, days: list }
    },
  },

  /* ---------------- 管理后台 ---------------- */
  {
    method: 'GET',
    pattern: /^\/mgmt\/posts$/,
    handler: ({ data = {} }) => {
      const { status } = data
      auditTick()
      let list = posts.map((p) => ({ ...clone(p), status: p.status || 'pending' }))
      if (status && status !== 'all') list = list.filter((p) => (p.status || 'pending') === status)
      return list.sort((a, b) => b.createdAt - a.createdAt)
    },
  },
  {
    method: 'POST',
    pattern: /^\/mgmt\/posts\/([^/]+)\/approve$/,
    handler: ({ params }) => {
      const p = posts.find((x) => x.id === params[0])
      if (!p) return { __error: true, code: 404, message: '帖子不存在' }
      p.status = 'approved'
      p.pinned = false
      return { id: p.id, status: p.status }
    },
  },
  {
    method: 'POST',
    pattern: /^\/mgmt\/posts\/([^/]+)\/reject$/,
    handler: ({ params }) => {
      const p = posts.find((x) => x.id === params[0])
      if (!p) return { __error: true, code: 404, message: '帖子不存在' }
      p.status = 'rejected'
      return { id: p.id, status: p.status }
    },
  },
  {
    method: 'POST',
    pattern: /^\/mgmt\/posts\/([^/]+)\/pin$/,
    handler: ({ params }) => {
      const p = posts.find((x) => x.id === params[0])
      if (!p) return { __error: true, code: 404, message: '帖子不存在' }
      p.pinned = !p.pinned
      return { id: p.id, pinned: p.pinned }
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/mgmt\/posts\/([^/]+)$/,
    handler: ({ params }) => {
      const i = posts.findIndex((x) => x.id === params[0])
      if (i < 0) return { __error: true, code: 404, message: '帖子不存在' }
      posts.splice(i, 1)
      return { id: params[0] }
    },
  },
  {
    method: 'GET',
    pattern: /^\/mgmt\/yards$/,
    handler: () => yards.map((y) => ({ ...clone(y), onShelf: y.onShelf !== false })),
  },
  {
    method: 'POST',
    pattern: /^\/mgmt\/yards\/([^/]+)\/toggle-shelf$/,
    handler: ({ params }) => {
      const y = yards.find((x) => x.id === params[0])
      if (!y) return { __error: true, code: 404, message: '院子不存在' }
      y.onShelf = y.onShelf === false
      return { id: y.id, onShelf: y.onShelf }
    },
  },
  {
    method: 'GET',
    pattern: /^\/mgmt\/goods$/,
    handler: () => foods.filter((f) => !f.deleted).map((f) => ({ ...clone(f), onShelf: f.onShelf !== false })),
  },
  {
    method: 'POST',
    pattern: /^\/mgmt\/goods\/([^/]+)\/toggle-shelf$/,
    handler: ({ params }) => {
      const f = foods.find((x) => x.id === params[0])
      if (!f) return { __error: true, code: 404, message: '商品不存在' }
      f.onShelf = f.onShelf === false
      pushLog(f.onShelf ? '上架商品' : '下架商品', f.name)
      return { id: f.id, onShelf: f.onShelf }
    },
  },
  /* 商品管理：详情 / 更新 / 新建（后台独立接口，便于将来权限分离） */
  {
    method: 'GET',
    pattern: /^\/mgmt\/goods\/([^/]+)$/,
    handler: ({ params }) => {
      const f = foods.find((x) => x.id === params[0] && !x.deleted)
      if (!f) return { __error: true, code: 404, message: '商品不存在' }
      return clone(f)
    },
  },
  {
    method: 'PUT',
    pattern: /^\/mgmt\/goods\/([^/]+)$/,
    handler: ({ params, data = {} }) => {
      const f = foods.find((x) => x.id === params[0])
      if (!f) return { __error: true, code: 404, message: '商品不存在' }
      const allow = [
        'name', 'category', 'price', 'originPrice', 'unit', 'stock', 'stockWarn',
        'origin', 'spec', 'tags', 'desc', 'onShelf', 'isGroup', 'groupPrice', 'groupMin',
        'images', 'skus', 'reports',
      ]
      allow.forEach((k) => {
        if (data[k] !== undefined) f[k] = data[k]
      })
      if (typeof data.cover === 'string' && data.cover) {
        f.images = [data.cover, ...((f.images || []).slice(1))]
      }
      return clone(f)
    },
  },
  /* 删除：软删（真实云函数同口径），保留历史订单对商品的引用 */
  {
    method: 'DELETE',
    pattern: /^\/mgmt\/goods\/([^/]+)$/,
    handler: ({ params }) => {
      const f = foods.find((x) => x.id === params[0])
      if (!f) return { __error: true, code: 404, message: '商品不存在' }
      f.deleted = true
      f.onSale = false
      f.onShelf = false
      pushLog('删除商品', f.name)
      return { ok: true, id: f.id, deleted: true }
    },
  },
  {
    method: 'POST',
    pattern: /^\/mgmt\/goods$/,
    handler: ({ data = {} }) => {
      const id = 'f' + (4000 + foods.length)
      const f = {
        id,
        name: data.name || '新商品',
        category: data.category || 'gonggang',
        price: Number(data.price) || 0,
        originPrice: Number(data.originPrice) || 0,
        unit: data.unit || '份',
        stock: Number(data.stock) || 0,
        stockWarn: data.stockWarn === undefined ? 10 : Number(data.stockWarn) || 0,
        ownerId: data.ownerId || 'local',
        origin: data.origin || '',
        spec: data.spec || '',
        images: Array.isArray(data.images) && data.images.length
          ? data.images.slice(0, 8)
          : data.cover ? [data.cover] : [mockImg(id)],
        tags: data.tags || [],
        cert: { org: '勤邦检测', reportNo: '', items: '' },
        reports: Array.isArray(data.reports) && data.reports.length
          ? data.reports.slice(0, 5)
          : data.testReport
            ? [{ title: '勤邦检测', org: '勤邦检测', reportNo: '', date: '', result: '合格', items: data.testReport }]
            : [],
        skus: Array.isArray(data.skus) && data.skus.length
          ? data.skus.slice(0, 20).map((s, i) => ({
              id: s.id || id + '-s' + (i + 1),
              name: s.name || '默认规格',
              price: Number(s.price) || 0,
              stock: Number(s.stock) || 0,
            }))
          : [],
        isGroup: !!data.isGroup,
        groupPrice: Number(data.groupPrice) || 0,
        groupMin: Number(data.groupMin) || 0,
        desc: data.desc || '',
        onShelf: data.onShelf !== false,
        sales: 0,
      }
      foods.unshift(f)
      return clone(f)
    },
  },
  {
    method: 'GET',
    pattern: /^\/mgmt\/members$/,
    handler: () => clone(MOCK_MEMBERS),
  },
  {
    method: 'POST',
    pattern: /^\/mgmt\/members\/([^/]+)\/role$/,
    handler: ({ params, data }) => {
      const m = MOCK_MEMBERS.find((x) => x.id === params[0])
      if (!m) return { __error: true, code: 404, message: '成员不存在' }
      m.role = data.role || m.role
      return clone(m)
    },
  },
  {
    method: 'GET',
    pattern: /^\/mgmt\/dashboard$/,
    handler: () => ({
      posts: posts.length,
      yards: yards.length,
      goods: foods.length,
      orders: orders.length,
      bookings: bookings.length,
      gmv: orders.filter((o) => o.status !== 'closed').reduce((s, o) => s + (o.totalAmount || 0), 0),
      pendingBookings: bookings.filter((b) => b.status === 'pending').length,
      pendingOrders: orders.filter((o) => o.status === 'paid').length,
      pendingPosts: posts.filter((p) => (p.status || 'pending') === 'pending').length,
      pendingShopApps: MOCK_SHOP_APPS.filter((a) => a.status === 'pending').length,
    }),
  },
  {
    method: 'GET',
    pattern: /^\/mgmt\/users$/,
    handler: () => clone(MOCK_USERS),
  },
  {
    method: 'POST',
    pattern: /^\/mgmt\/users\/([^/]+)\/ban$/,
    handler: ({ params }) => {
      const u = MOCK_USERS.find((x) => x.id === params[0])
      if (!u) return { __error: true, code: 404, message: '用户不存在' }
      u.banned = !u.banned
      return clone(u)
    },
  },
  /* ---------------- 后台订单管理 ---------------- */
  {
    method: 'GET',
    pattern: /^\/mgmt\/orders$/,
    handler: ({ data = {} }) => {
      let list = orders.slice()
      if (data.status) list = list.filter((o) => o.status === data.status)
      // scope=self：owner/member 仅看自己店铺+院子的订单
      // （mock 阶段所有商品的 ownerId 都是 u1000，所以 self 几乎等于全部；admin 看全量）
      if (data.scope === 'self' && mockUser.role !== 'admin') {
        list = list.filter((o) => o.ownerId === mockUser.id)
      }
      return list.map(clone).sort((a, b) => b.createdAt - a.createdAt)
    },
  },
  {
    method: 'POST',
    pattern: /^\/mgmt\/orders\/([^/]+)\/ship$/,
    handler: ({ params, data = {} }) => {
      const o = orders.find((x) => x.id === params[0])
      if (!o) return { __error: true, code: 404, message: '订单不存在' }
      if (o.status !== 'paid') return { __error: true, code: 409, message: '仅「待发货」订单可发货' }
      o.status = 'shipped'
      o.shippedAt = Date.now()
      o.expressCompany = data.expressCompany || '顺丰速运'
      o.expressNo = data.expressNo || ('SF' + Math.floor(100000000 + Math.random() * 899999999))
      return clone(o)
    },
  },
  {
    method: 'POST',
    pattern: /^\/mgmt\/orders\/([^/]+)\/confirm-receive$/,
    handler: ({ params }) => {
      const o = orders.find((x) => x.id === params[0])
      if (!o) return { __error: true, code: 404, message: '订单不存在' }
      if (o.status !== 'shipped') return { __error: true, code: 409, message: '订单尚未发货，无法确认收货' }
      o.status = 'done'
      o.doneAt = Date.now()
      return clone(o)
    },
  },
  {
    method: 'POST',
    pattern: /^\/mgmt\/orders\/([^/]+)\/close$/,
    handler: ({ params }) => {
      const o = orders.find((x) => x.id === params[0])
      if (!o) return { __error: true, code: 404, message: '订单不存在' }
      if (o.status !== 'unpaid') return { __error: true, code: 409, message: '仅「待支付」订单可关闭' }
      o.status = 'closed'
      o.closedAt = Date.now()
      pushLog('关闭订单', o.orderNo)
      return clone(o)
    },
  },

  /* ---------------- admin：店铺申请审核 ---------------- */
  {
    method: 'GET',
    pattern: /^\/admin\/shop-apps$/,
    handler: ({ data = {} }) => {
      let list = MOCK_SHOP_APPS.slice()
      if (data.status) list = list.filter((a) => a.status === data.status)
      return list.map(clone)
    },
  },
  {
    method: 'POST',
    pattern: /^\/admin\/shop-apps\/([^/]+)\/approve$/,
    handler: ({ params }) => {
      const a = MOCK_SHOP_APPS.find((x) => x.id === params[0])
      if (!a) return { __error: true, code: 404, message: '申请不存在' }
      if (a.status !== 'pending') return { __error: true, code: 409, message: '该申请已处理' }
      a.status = 'approved'
      a.approvedAt = Date.now()
      // 把通过申请的用户店铺状态改成 open
      const u = MOCK_USERS.find((x) => x.id === a.userId)
      if (u) u.shopStatus = 'open'
      pushLog('审核通过店铺申请', a.name)
      return clone(a)
    },
  },
  {
    method: 'POST',
    pattern: /^\/admin\/shop-apps\/([^/]+)\/reject$/,
    handler: ({ params, data = {} }) => {
      const a = MOCK_SHOP_APPS.find((x) => x.id === params[0])
      if (!a) return { __error: true, code: 404, message: '申请不存在' }
      if (a.status !== 'pending') return { __error: true, code: 409, message: '该申请已处理' }
      a.status = 'rejected'
      a.rejectedAt = Date.now()
      a.rejectReason = data.reason || '资质不符'
      const u = MOCK_USERS.find((x) => x.id === a.userId)
      if (u) u.shopStatus = 'rejected'
      pushLog('拒绝店铺申请', a.name)
      return clone(a)
    },
  },

  /* ---------------- 店铺申请（普通用户提交） ---------------- */
  {
    method: 'POST',
    pattern: /^\/users\/me\/shop-apply$/,
    handler: ({ data = {} }) => {
      if (mockUser.shopStatus === 'pending') return { __error: true, code: 409, message: '你已有待审申请，请等待审核' }
      if (mockUser.shopStatus === 'open') return { __error: true, code: 409, message: '你已开通店铺' }
      const app = {
        id: 'sa' + Date.now(),
        userId: mockUser.id,
        name: data.name || mockUser.nickname + '的店',
        category: data.category || '健康食材',
        contact: data.contact || '',
        intro: data.intro || '',
        licenseUrl: data.licenseUrl || '',
        status: 'pending',
        createdAt: Date.now(),
      }
      MOCK_SHOP_APPS.unshift(app)
      mockUser.shopStatus = 'pending'
      mockUser.shopInfo = { ...(mockUser.shopInfo || {}), ...data }
      pushLog('提交店铺申请', app.name)
      return clone(app)
    },
  },

  /* ---------------- 钱包流水 ---------------- */
  {
    method: 'GET',
    pattern: /^\/wallet\/ledger$/,
    handler: () => MOCK_WALLET_LEDGER.map(clone),
  },

  /* ---------------- admin：操作日志 ---------------- */
  {
    method: 'GET',
    pattern: /^\/admin\/logs$/,
    handler: () => MOCK_LOGS.map(clone),
  },

  /* ---------------- admin：订单导出 ---------------- */
  {
    method: 'GET',
    pattern: /^\/admin\/orders\/export$/,
    handler: ({ data = {} }) => {
      pushLog('导出订单数据', data.range || 'all')
      // mock：返回下载元数据（真实环境会返回 xlsx URL）
      return {
        url: '',
        filename: `耕读社订单_${data.range || 'all'}_${new Date().toISOString().slice(0, 10)}.xlsx`,
        count: orders.length,
        generatedAt: Date.now(),
        note: '后端就绪后此处返回真实 xlsx 下载链接（mock 仅占位）',
      }
    },
  },

  /* ---------------- mgmt：院子 CRUD（admin 也能用） ---------------- */
  {
    method: 'GET',
    pattern: /^\/mgmt\/yards$/,
    handler: ({ data = {} }) => {
      let list = yards.slice()
      if (data.scope === 'self') list = list.filter((y) => y.ownerId === mockUser.id)
      return list.map(clone)
    },
  },
  {
    method: 'GET',
    pattern: /^\/mgmt\/yards\/([^/]+)$/,
    handler: ({ params }) => {
      const y = yards.find((x) => x.id === params[0])
      if (!y) return { __error: true, code: 404, message: '院子不存在' }
      return clone(y)
    },
  },
  {
    method: 'POST',
    pattern: /^\/mgmt\/yards$/,
    handler: ({ data = {} }) => {
      const id = 'y' + (2000 + yards.length)
      const y = {
        id,
        name: data.name || '新院子',
        type: data.type || 'villa',
        city: data.city || '',
        area: data.area || '',
        cover: data.cover || mockImg(id),
        images: data.images || [data.cover || mockImg(id)],
        tags: data.tags || [],
        priceWeek: Number(data.priceWeek) || 0,
        priceMonth: Number(data.priceMonth) || 0,
        priceYear: Number(data.priceYear) || 0,
        ownerType: data.ownerType || '园主',
        ownerId: mockUser.id,
        copy: data.copy || '',
        bgm: data.bgm || '',
        onShelf: data.onShelf !== false,
        available: true,
        likes: 0,
        shares: 0,
        comments: 0,
        liked: false,
        createdAt: Date.now(),
      }
      yards.unshift(y)
      pushLog('上架院子', y.name)
      return clone(y)
    },
  },
  {
    method: 'PUT',
    pattern: /^\/mgmt\/yards\/([^/]+)$/,
    handler: ({ params, data = {} }) => {
      const y = yards.find((x) => x.id === params[0])
      if (!y) return { __error: true, code: 404, message: '院子不存在' }
      Object.assign(y, data, { id: y.id, ownerId: y.ownerId })
      pushLog('编辑院子', y.name)
      return clone(y)
    },
  },
  {
    method: 'POST',
    pattern: /^\/mgmt\/yards\/([^/]+)\/toggle-shelf$/,
    handler: ({ params }) => {
      const y = yards.find((x) => x.id === params[0])
      if (!y) return { __error: true, code: 404, message: '院子不存在' }
      y.onShelf = y.onShelf === false
      pushLog(y.onShelf ? '上架院子' : '下架院子', y.name)
      return { id: y.id, onShelf: y.onShelf }
    },
  },
  /* ---------------- 耕读榜单（帖子/作者/院子 TOP 排行） ---------------- */
  {
    method: 'GET',
    pattern: /^\/rankings$/,
    handler: () => {
      const postRank = posts
        .slice()
        .sort((a, b) => heatOf(b) - heatOf(a))
        .map((x, i) => ({ ...clone(x), rank: i + 1, heat: heatOf(x) }))

      const amap = {}
      posts.forEach((x) => {
        const k = x.authorId
        if (!amap[k]) {
          amap[k] = {
            authorId: k,
            authorName: x.authorName,
            authorAvatar: x.authorAvatar,
            authorLevel: x.authorLevel,
            heat: 0,
            likes: 0,
            posts: 0,
          }
        }
        amap[k].heat += heatOf(x)
        amap[k].likes += x.likes || 0
        amap[k].posts += 1
      })
      const authorRank = Object.values(amap)
        .sort((a, b) => b.heat - a.heat)
        .map((x, i) => ({ ...x, rank: i + 1 }))

      const yHeat = (y) => (y.likeCount || 0) + (y.shareCount || 0) * 2 + (y.commentCount || 0) * 5
      const yardRank = yards
        .slice()
        .sort((a, b) => yHeat(b) - yHeat(a))
        .map((x, i) => ({ ...clone(x), rank: i + 1, heat: yHeat(x) }))

      return { posts: postRank, authors: authorRank, yards: yardRank }
    },
  },
  /* ---------------- 消息中心 ---------------- */
  {
    method: 'GET',
    pattern: /^\/notifications$/,
    handler: ({ data = {} }) => {
      const { page, pageSize } = data
      return paginate(notifications.map(clone), { page, pageSize: pageSize || 50 })
    },
  },
  {
    method: 'GET',
    pattern: /^\/notifications\/unread-count$/,
    handler: () => ({ count: notifications.filter((n) => !n.isRead).length }),
  },
  {
    method: 'POST',
    pattern: /^\/notifications\/([^/]+)\/read$/,
    handler: ({ params }) => {
      const n = notifications.find((x) => x.id === params[0])
      if (n) n.isRead = true
      return { id: params[0], isRead: true }
    },
  },
  {
    method: 'POST',
    pattern: /^\/notifications\/read-all$/,
    handler: () => {
      notifications.forEach((n) => (n.isRead = true))
      return { ok: true }
    },
  },
  /* ---------------- 内容审核（模拟微信异步回调） ---------------- */
  {
    method: 'POST',
    pattern: /^\/security\/media\/submit$/,
    handler: ({ data = {} }) => {
      const { targetType = '', targetId = '', items = [] } = data
      if (!targetType || !targetId) return { __error: true, code: 400, message: 'targetType 与 targetId 必填' }
      if (!items.length) {
        applyAudit(targetType, targetId, 'pass')
        return { ok: true, mode: 'skipped', message: '无媒体文件，无需机审', auditStatus: 'pass', tasks: [] }
      }
      return auditSubmit({ targetType, targetId, items })
    },
  },
  /* 云函数提交后回传 traceId 登记（保证微信回调能对上号） */
  {
    method: 'POST',
    pattern: /^\/security\/media\/register$/,
    handler: ({ data = {} }) => {
      const { targetType = '', targetId = '', traces = [] } = data
      if (!targetType || !targetId) return { __error: true, code: 400, message: 'targetType 与 targetId 必填' }
      if (!traces.length) return { __error: true, code: 400, message: 'traces 不能为空' }
      const now = Date.now()
      traces.forEach((t) => {
        if (!t || !t.traceId) return
        auditTasks.set(t.traceId, {
          traceId: t.traceId,
          targetType,
          targetId,
          fileKey: t.fileKey || '',
          mediaType: t.mediaType || 'image',
          status: 'pending',
          label: '',
          labelText: '',
          createdAt: now,
          updatedAt: now,
        })
      })
      auditTargets.set(auditKeyOf(targetType, targetId), {
        targetType,
        targetId,
        status: 'pending',
        labels: [],
        count: traces.length,
        updatedAt: now,
        dueAt: now + AUDIT_DELAY,
      })
      applyAudit(targetType, targetId, 'pending')
      return { ok: true, registered: traces.map((t) => t.traceId), auditStatus: 'pending' }
    },
  },
  {
    method: 'GET',
    pattern: /^\/security\/config$/,
    handler: () => ({
      configured: false,
      mode: 'mock',
      message: 'mock 模式：提交后 2.5 秒自动出结论；正文含「违规测试」会判不通过',
      taskCount: auditTasks.size,
    }),
  },
  {
    method: 'GET',
    pattern: /^\/security\/target\/([^/]+)\/([^/]+)$/,
    handler: ({ params }) => {
      const st = auditGetTarget(params[0], params[1])
      const traceIds = [...auditTasks.values()]
        .filter((t) => t.targetType === params[0] && t.targetId === params[1])
        .map((t) => t.traceId)
      return { ...st, traceIds }
    },
  },
  /* 按内容批量复核（后台一键放行 / 下架） */
  {
    method: 'POST',
    pattern: /^\/security\/target\/([^/]+)\/([^/]+)\/review$/,
    handler: ({ params, data = {} }) => {
      auditTick()
      const [targetType, targetId] = params
      const status = data.status
      if (!['pass', 'risky', 'review'].includes(status)) {
        return { __error: true, code: 400, message: 'status 只能是 pass / risky / review' }
      }
      const hit = [...auditTasks.values()].filter(
        (t) => t.targetType === targetType && t.targetId === targetId
      )
      if (!hit.length) return { __error: true, code: 404, message: '该内容没有审核任务' }
      const text = status === 'pass' ? '人工放行' : status === 'risky' ? '人工判定违规' : '人工转复核'
      hit.forEach((t) => {
        t.status = status
        t.labelText = text
        t.source = 'manual'
        t.updatedAt = Date.now()
      })
      const st = auditTargets.get(auditKeyOf(targetType, targetId))
      if (st) {
        st.status = status
        st.labels = status === 'pass' ? [] : [text]
        st.dueAt = 0
        st.updatedAt = Date.now()
      }
      applyAudit(targetType, targetId, status)
      return { ok: true, updated: hit.length, target: auditGetTarget(targetType, targetId) }
    },
  },
  {
    method: 'GET',
    pattern: /^\/security\/status\/([^/]+)$/,
    handler: ({ params }) => {
      auditTick()
      const t = auditTasks.get(params[0])
      if (!t) return { __error: true, code: 404, message: '审核任务不存在' }
      return clone(t)
    },
  },
  {
    method: 'POST',
    pattern: /^\/security\/review\/([^/]+)$/,
    handler: ({ params, data = {} }) => {
      auditTick()
      const t = auditTasks.get(params[0])
      if (!t) return { __error: true, code: 404, message: '审核任务不存在' }
      const status = data.status
      if (!['pass', 'risky', 'review'].includes(status)) {
        return { __error: true, code: 400, message: 'status 只能是 pass / risky / review' }
      }
      t.status = status
      t.labelText = status === 'pass' ? '人工放行' : '人工判定违规'
      t.source = 'manual'
      t.updatedAt = Date.now()
      const st = auditTargets.get(auditKeyOf(t.targetType, t.targetId))
      if (st) {
        st.status = status
        st.labels = status === 'pass' ? [] : [t.labelText]
        st.dueAt = 0
        st.updatedAt = Date.now()
      }
      applyAudit(t.targetType, t.targetId, status)
      return { ok: true, task: clone(t) }
    },
  },

  /* ---------------- 收藏体系（帖子 / 商品 / 房源 三合一） ----------------
   * 存储：以 `type:id` 为 key 的 Set，随会话保持；真实环境由 favorites 集合承载
   * type: 'post' | 'food' | 'yard'
   */
  {
    method: 'POST',
    pattern: /^\/favorites\/([^/]+)\/([^/]+)\/toggle$/,
    handler: ({ params }) => {
      const [type, id] = params
      if (!FAV_TYPES.includes(type)) return { __error: true, code: 400, message: '不支持的收藏类型' }
      const key = `${type}:${id}`
      const target =
        type === 'post' ? posts.find((x) => x.id === id)
        : type === 'food' ? foods.find((x) => x.id === id)
        : yards.find((x) => x.id === id)
      if (!target) return { __error: true, code: 404, message: '收藏对象不存在' }
      if (favorites.has(key)) favorites.delete(key)
      else favorites.add(key)
      const favorited = favorites.has(key)
      // 同步到目标对象的标记位，便于列表渲染
      target.favorited = favorited
      const list = target.favoriteCount
      target.favoriteCount = Math.max(0, (target.favoriteCount || 0) + (favorited ? 1 : -1))
      return { type, id, favorited, favoriteCount: target.favoriteCount }
    },
  },
  {
    method: 'GET',
    pattern: /^\/favorites$/,
    handler: ({ data = {} }) => {
      const type = data.type || 'all'
      const out = { posts: [], foods: [], yards: [], total: favorites.size }
      favorites.forEach((key) => {
        const [t, id] = key.split(':')
        if (t === 'post') {
          const p = posts.find((x) => x.id === id)
          if (p) out.posts.push({ ...clone(p), favorited: true })
        } else if (t === 'food') {
          const f = foods.find((x) => x.id === id)
          if (f) out.foods.push({ ...clone(f), favorited: true })
        } else if (t === 'yard') {
          const y = yards.find((x) => x.id === id)
          if (y) out.yards.push({ ...clone(y), favorited: true })
        }
      })
      if (type !== 'all') out.total = out[type === 'post' ? 'posts' : type === 'food' ? 'foods' : 'yards'].length
      return out
    },
  },
  /* ---------------- 全局搜索（聚合 posts/yards/foods） ---------------- */
  {
    method: 'GET',
    pattern: /^\/search$/,
    handler: ({ data = {} }) => {
      const kw = String((data.keyword || '').trim())
      if (!kw) return { posts: [], yards: [], foods: [] }
      const postHits = posts
        .filter((p) => ((p.title || '') + (p.content || '') + (p.authorName || '')).includes(kw))
        .slice(0, 8)
        .map(clone)
      const yardHits = yards
        .filter((y) => ((y.name || '') + (y.city || '') + (y.tags || []).join('')).includes(kw))
        .slice(0, 8)
        .map(clone)
      const foodHits = foods
        .filter((f) => ((f.name || '') + (f.tags || []).join('')).includes(kw))
        .slice(0, 8)
        .map(clone)
      return { posts: postHits, yards: yardHits, foods: foodHits }
    },
  },
  /* ---------------- 举报（帖子 / 评论 / 用户） ---------------- */
  {
    method: 'POST',
    pattern: /^\/reports$/,
    handler: ({ data = {} }) => {
      const { targetType, targetId, reason, detail, targetUserId } = data
      if (!['post', 'comment', 'user'].includes(targetType)) {
        return { __error: true, code: 400, message: 'targetType 只能是 post / comment / user' }
      }
      if (!targetId) return { __error: true, code: 400, message: 'targetId 必填' }
      const id = 'rp' + Date.now() + Math.floor(Math.random() * 1000)
      MOCK_REPORTS.unshift({
        id,
        reporterId: mockUser.id,
        targetType,
        targetId,
        targetUserId: targetUserId || (targetType === 'user' ? targetId : ''),
        reason,
        detail: (detail || '').slice(0, 500),
        status: 'pending',
        handlerId: '',
        handleAction: '',
        handleNote: '',
        createdAt: Date.now(),
        handledAt: 0,
      })
      return { id, status: 'pending', message: '举报已提交，平台将尽快核实处理' }
    },
  },
  {
    method: 'GET',
    pattern: /^\/reports$/,
    handler: ({ data = {} }) => {
      const { status = 'all', type = 'all' } = data
      let list = MOCK_REPORTS.slice()
      if (status && status !== 'all') list = list.filter((r) => r.status === status)
      if (type && type !== 'all') list = list.filter((r) => r.targetType === type)
      return list.sort((a, b) => b.createdAt - a.createdAt)
    },
  },
  {
    method: 'POST',
    pattern: /^\/reports\/([^/]+)\/handle$/,
    handler: ({ params, data = {} }) => {
      const r = MOCK_REPORTS.find((x) => x.id === params[0])
      if (!r) return { __error: true, code: 404, message: '举报记录不存在' }
      if (r.status !== 'pending') return { __error: true, code: 409, message: '该举报已处理' }
      const action = data.action
      if (!['dismiss', 'warn', 'hide', 'ban'].includes(action)) {
        return { __error: true, code: 400, message: 'action 只能是 dismiss / warn / hide / ban' }
      }
      if (action === 'hide' && r.targetType === 'post') {
        const p = posts.find((x) => x.id === r.targetId)
        if (p) p.status = 'rejected'
      }
      if (action === 'ban') {
        const uid = r.targetType === 'user' ? r.targetId : r.targetUserId
        const u = MOCK_USERS.find((x) => x.id === uid)
        if (u) { u.role = 'guest'; u.banned = true }
      }
      r.status = action === 'dismiss' ? 'rejected' : 'resolved'
      r.handlerId = mockUser.id
      r.handleAction = action
      r.handleNote = (data.note || '').slice(0, 500)
      r.handledAt = Date.now()
      return { id: r.id, status: r.status, handleAction: r.handleAction, message: action === 'dismiss' ? '已驳回举报' : '已受理举报' }
    },
  },
  /* ---------------- 用户屏蔽 ---------------- */
  {
    method: 'POST',
    pattern: /^\/users\/me\/block$/,
    handler: ({ data = {} }) => {
      const userId = data.userId
      if (!userId) return { __error: true, code: 400, message: 'userId 必填' }
      if (userId === mockUser.id) return { __error: true, code: 400, message: '不能屏蔽自己' }
      blocked.add(userId)
      return { ok: true, blocked: true, userId, message: '已屏蔽，对方内容将不再出现' }
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/users\/me\/block\/([^/]+)$/,
    handler: ({ params }) => {
      blocked.delete(params[0])
      return { ok: true, blocked: false, userId: params[0], message: '已取消屏蔽' }
    },
  },
  {
    method: 'GET',
    pattern: /^\/users\/me\/blocks$/,
    handler: () =>
      [...blocked].map((id) => {
        const u = MOCK_USERS.find((x) => x.id === id)
        return { userId: id, nickname: u ? u.name : '用户' + id.slice(-4), avatar: '', createdAt: Date.now() }
      }),
  },
]

let postSeq = 1100

export default function mockDispatch({ url, method = 'GET', data = {} }) {
  const m = String(method).toUpperCase()
  for (const r of routes) {
    if (r.method !== m) continue
    const match = r.pattern.exec(url)
    if (match) {
      const params = match.slice(1)
      return r.handler({ params, data, url })
    }
  }
  console.warn('[gds-mock] 未匹配到路由:', m, url)
  return { __error: true, code: 404, message: `mock 未实现的接口：${m} ${url}` }
}
