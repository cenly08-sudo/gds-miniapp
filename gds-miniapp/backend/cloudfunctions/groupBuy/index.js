/**
 * 微信云函数：社区团购（团长制）
 *
 * 角色关系：
 *   团长 group_leaders（需 admin 审核）
 *     └─ 自提点 group_pickups
 *          └─ 团期 groups
 *               └─ 跟单 group_orders
 *
 * ⚠️ 金额单位统一为「分」，任何环节不得再乘 100。
 * ⚠️ 所有写操作都在服务端二次校验身份与状态，前端传什么都不可信。
 *
 * actions:
 *   bootstrap                    当前用户的团长身份 + 汇总
 *   applyLeader   { form }       申请成为团长
 *   auditLeader   { leaderId, approve, rejectReason?, commissionRate? }   admin 审核
 *   listPickups                  自提点列表
 *   upsertPickup  { pickup }     团长维护自提点
 *   listGroups    { status?, pickupId?, leaderId?, keyword? }
 *   groupDetail   { groupId }   ⚠️ groupId 是业务 id（groups.id），不是文档 _id
 *   createGroup   { group }
 *   joinGroup     { groupId, items:[{foodId, skuId, qty}] }
 *   updateGroupStatus { groupId, status }
 *   myGroups                     我参与的 / 我发起的
 *   seed                         注入演示数据（幂等，按 mark 去重）
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const DEFAULT_COMMISSION_RATE = 5
const SEED_MARK = 'gds-demo-2026'

/** 统一的错误返回，便于前端按 code 分流 */
function fail(code, message, extra) {
  return Object.assign({ ok: false, code, message }, extra || {})
}

function now() {
  return Date.now()
}

/** 十位短 id，够用且可读 */
function genId(prefix) {
  const n = Math.random().toString(36).slice(2, 8).toUpperCase()
  return `${prefix}${Date.now().toString(36).slice(-4)}${n}`
}

async function getDoc(col, where) {
  const r = await db.collection(col).where(where).limit(1).get()
  return (r.data && r.data[0]) || null
}

/** 取当前用户是不是 admin（角色以服务端 users 为准，防止客户端伪造） */
async function isAdmin(openid) {
  const u = await getDoc('users', { openid })
  return !!(u && u.role === 'admin')
}

/** 取当前用户的团长档案（必须是已通过状态） */
async function getLeader(openid) {
  return getDoc('group_leaders', { openid, status: 'approved' })
}

/** 收窄团期写入字段 */
function sanitizeGroup(raw) {
  const g = raw || {}
  const items = Array.isArray(g.items)
    ? g.items.slice(0, 30).map((it) => ({
        foodId: String(it.foodId || '').slice(0, 40),
        skuId: String(it.skuId || '').slice(0, 40),
        name: String(it.name || '').slice(0, 40),
        cover: String(it.cover || '').slice(0, 512),
        unit: String(it.unit || '份').slice(0, 8),
        groupPrice: Math.round(Number(it.groupPrice) || 0), // 分
        originPrice: Math.round(Number(it.originPrice) || 0),
        limit: Math.max(1, Math.min(99, Number(it.limit) || 20)),
        sold: 0,
      }))
    : []

  const endAt = Number(g.endAt) || now() + 7 * 86400000
  return {
    title: String(g.title || '').slice(0, 40) || '本期团购',
    desc: String(g.desc || '').slice(0, 200),
    cover: String(g.cover || '').slice(0, 512),
    pickupId: String(g.pickupId || '').slice(0, 40),
    pickupName: String(g.pickupName || '').slice(0, 40),
    pickupAt: Number(g.pickupAt) || endAt + 86400000,
    endAt,
    minAmount: Math.max(0, Math.round(Number(g.minAmount) || 0)), // 分，0 表示不设金额门槛
    minQty: Math.max(0, Math.round(Number(g.minQty) || 0)),
    items,
  }
}

/**
 * 重算团期统计（成员数 / 件数 / 金额）
 *
 * ⚠️ 两个 id 别混：
 *    groupId  —— 业务 id（groups.id），group_orders 里存的是它
 *    docId    —— 云数据库文档 _id，只有 groups.doc(docId).update() 时才用
 *    早期踩过的坑：把 _id 当 groupId 去查跟单，结果永远查不到，统计恒为 0，
 *    表现为「明明金额够了却怎么都截不了单」。
 *
 * @param {string} groupId 业务 id
 * @param {string} docId 文档 _id
 */
async function refreshStats(groupId, docId) {
  try {
    // 只统计已付款与已提货的跟单 —— 未付款的不算进成团进度
    //
    // ⚠️ 这里刻意不在 where 里用 status: _.in([...])：多条件复合查询在部分版本会抛，
    //    一旦抛错统计就会静默变成 0，成团判定永远通不过（踩过这个坑）。
    //    按团拉全量再在本地过滤，团规模有限，代价可忽略且行为可预测。
    const r = await db.collection('group_orders').where({ groupId }).limit(200).get()
    const list = (r.data || []).filter((o) => o.status === 'paid' || o.status === 'picked')
    let qty = 0
    let amount = 0
    const members = new Set()
    list.forEach((o) => {
      qty += Number(o.qty) || 0
      amount += Number(o.amount) || 0
      if (o.openid) members.add(o.openid)
    })
    await db.collection('groups').doc(docId).update({
      data: { stats: { members: members.size, qty, amount }, updatedAt: now() },
    })
    return { members: members.size, qty, amount }
  } catch (e) {
    return null
  }
}

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) return fail(401, '无法获取用户身份')
  const action = (event && event.action) || ''
  const p = event || {}

  try {
    /* ---------------- 读侧 ---------------- */

    if (action === 'bootstrap') {
      const [leader, apply, rejected] = await Promise.all([
        getLeader(OPENID),
        getDoc('group_leaders', { openid: OPENID, status: 'pending' }),
        // 被驳回的记录也要回：否则申请人看不到驳回原因，也不知道该改哪里再提
        getDoc('group_leaders', { openid: OPENID, status: 'rejected' }),
      ])
      return {
        ok: true,
        isLeader: !!leader,
        leader: leader || null,
        pendingApply: apply || null,
        rejectedApply: rejected || null,
      }
    }

    if (action === 'listPickups') {
      // mine=true → 只返回「我名下」的自提点。openid 只有服务端知道，
      //            所以这个过滤必须由服务端做，前端传 leaderId 是不可信的。
      const mine = p.mine === true
      const where = mine ? { leaderId: OPENID } : { status: _.neq('disabled') }
      const r = await db
        .collection('group_pickups')
        .where(where)
        .orderBy('createdAt', 'desc')
        .limit(50)
        .get()
      return { ok: true, list: r.data || [] }
    }

    if (action === 'listGroups') {
      const where = {}
      if (p.status) where.status = p.status
      if (p.pickupId) where.pickupId = p.pickupId
      if (p.leaderId) where.leaderId = p.leaderId
      let q = db.collection('groups')
      if (p.keyword) {
        where.title = db.RegExp({ regexp: String(p.keyword).slice(0, 20), options: 'i' })
      }
      Object.keys(where).length && (q = q.where(where))
      const r = await q.orderBy('createdAt', 'desc').limit(Number(p.limit) || 50).get()
      return { ok: true, list: r.data || [] }
    }

    if (action === 'groupDetail') {
      if (!p.groupId) return fail(400, '缺少 groupId')
      // ⚠️ 按业务 id 查，不是按文档 _id —— 前端从列表拿到的永远是 groups.id，
      //    早年这里误用 doc(groupId) 导致详情永远 404。
      const g = await getDoc('groups', { id: p.groupId })
      if (!g) return fail(404, '团期不存在或已下架')
      const oRes = await db
        .collection('group_orders')
        .where({ groupId: p.groupId })
        .orderBy('createdAt', 'desc')
        .limit(200)
        .get()
      return { ok: true, group: g, orders: oRes.data || [], isMine: g.leaderId === OPENID }
    }

    if (action === 'myGroups') {
      const oRes = await db
        .collection('group_orders')
        .where({ openid: OPENID })
        .orderBy('createdAt', 'desc')
        .limit(200)
        .get()
      const orders = oRes.data || []
      const groupIds = Array.from(new Set(orders.map((o) => o.groupId).filter(Boolean)))
      let joinedGroups = []
      if (groupIds.length) {
        const gRes = await db.collection('groups').where({ id: _.in(groupIds) }).limit(100).get()
        joinedGroups = gRes.data || []
        // ⚠️ _.in 在部分版本会静默返回空，这里拉全量再过滤兜底，
        //    否则「我参与的团」永远是一片空白，且没有任何报错。
        if (!joinedGroups.length) {
          const all = await db.collection('groups').limit(100).get()
          joinedGroups = (all.data || []).filter((g) => groupIds.indexOf(g.id) >= 0)
        }
      }
      const lRes = await db
        .collection('groups')
        .where({ leaderId: OPENID })
        .orderBy('createdAt', 'desc')
        .limit(100)
        .get()
      return {
        ok: true,
        joined: joinedGroups,
        myOrders: orders,
        led: lRes.data || [],
      }
    }

    /* ---------------- 团长队列（管理后台） ---------------- */

    if (action === 'listLeaders') {
      if (!(await isAdmin(OPENID))) return fail(403, '只有管理员可以查看团长列表')
      const where = {}
      if (p.status) where.status = p.status
      let q = db.collection('group_leaders')
      if (Object.keys(where).length) q = q.where(where)
      const r = await q.orderBy('createdAt', 'desc').limit(Number(p.limit) || 100).get()
      return { ok: true, list: r.data || [] }
    }

    /* ---------------- 团长收货 / 自提核销 ---------------- */

    /** 某一团期的全部跟单（团长本人或 admin 可见） */
    if (action === 'listGroupOrders') {
      if (!p.groupId) return fail(400, '缺少 groupId')
      const g = await getDoc('groups', { id: p.groupId })
      if (!g) return fail(404, '团期不存在')
      if (g.leaderId !== OPENID && !(await isAdmin(OPENID))) return fail(403, '无权查看他人团期的跟单')
      const r = await db
        .collection('group_orders')
        .where({ groupId: p.groupId })
        .orderBy('createdAt', 'desc')
        .limit(200)
        .get()
      return { ok: true, group: g, list: r.data || [] }
    }

    /** 自提核销：仅已付款的跟单可核销 */
    if (action === 'pickupConfirm') {
      if (!p.orderId) return fail(400, '缺少 orderId')
      const o = await getDoc('group_orders', { id: p.orderId })
      if (!o) return fail(404, '跟单不存在')
      const g = await getDoc('groups', { id: o.groupId })
      if (!g) return fail(404, '团期不存在')
      if (g.leaderId !== OPENID && !(await isAdmin(OPENID))) return fail(403, '无权核销他人团期的跟单')
      if (o.status === 'picked') return { ok: true, already: true }
      if (o.status !== 'paid') return fail(409, '该跟单尚未付款，不能核销')
      await db.collection('group_orders').doc(o._id).update({
        data: { status: 'picked', pickedAt: now(), pickedBy: OPENID, updatedAt: now() },
      })
      return { ok: true, picked: true }
    }

    /* ---------------- 团长申请 / 审核 ---------------- */

    if (action === 'applyLeader') {
      const f = p.form || {}
      const form = {
        nickname: String(f.nickname || '').slice(0, 24),
        phone: String(f.phone || '').slice(0, 20),
        area: String(f.area || '').slice(0, 60),
        address: String(f.address || '').slice(0, 120),
        reason: String(f.reason || '').slice(0, 200),
      }
      if (!form.nickname || !form.phone || !form.area) {
        return fail(400, '请填写姓名、手机号与所在社区')
      }
      const approved = await getLeader(OPENID)
      if (approved) return fail(409, '你已是团长，无需重复申请')

      const exist = await getDoc('group_leaders', { openid: OPENID })
      const payload = Object.assign({}, form, {
        status: 'pending',
        updatedAt: now(),
      })
      if (exist) {
        if (exist.status === 'pending') return fail(409, '已有申请在审核中，请耐心等待')
        await db.collection('group_leaders').doc(exist._id).update({ data: payload })
        return { ok: true, leader: Object.assign({}, exist, payload) }
      }
      const doc = Object.assign(
        {
          openid: OPENID,
          id: genId('L'),
          commissionRate: DEFAULT_COMMISSION_RATE,
          stats: { groups: 0, orders: 0, amount: 0 },
          createdAt: now(),
        },
        form,
        payload,
      )
      await db.collection('group_leaders').add({ data: doc })
      return { ok: true, leader: doc, created: true }
    }

    if (action === 'auditLeader') {
      if (!(await isAdmin(OPENID))) return fail(403, '只有管理员可以审核团长')
      if (!p.leaderId) return fail(400, '缺少 leaderId')
      const leader = await getDoc('group_leaders', { id: p.leaderId })
      if (!leader) return fail(404, '申请记录不存在')

      const data = {
        status: p.approve ? 'approved' : 'rejected',
        auditAt: now(),
        auditor: OPENID,
        updatedAt: now(),
      }
      if (p.approve) {
        const rate = Number(p.commissionRate)
        data.commissionRate = isNaN(rate) ? DEFAULT_COMMISSION_RATE : Math.max(0, Math.min(30, rate))
      } else {
        data.rejectReason = String(p.rejectReason || '').slice(0, 200)
      }
      await db.collection('group_leaders').doc(leader._id).update({ data })

      // 审核通过后自动把「所在社区 + 地址」落成一个默认自提点，省得团长再填一遍
      if (p.approve && leader.area) {
        const hasPickup = await getDoc('group_pickups', { leaderId: OPENID })
        if (!hasPickup && leader.openid) {
          await db.collection('group_pickups').add({
            data: {
              id: genId('P'),
              leaderId: leader.openid,
              leaderName: leader.nickname || '',
              name: `${leader.area}自提点`,
              address: leader.address || leader.area,
              contact: leader.phone || '',
              status: 'active',
              createdAt: now(),
            },
          })
        }
      }
      return { ok: true, leader: Object.assign({}, leader, data) }
    }

    if (action === 'upsertPickup') {
      const leader = await getLeader(OPENID)
      if (!leader) return fail(403, '请先成为团长')
      const raw = p.pickup || {}
      const doc = {
        name: String(raw.name || '').slice(0, 40),
        address: String(raw.address || '').slice(0, 120),
        contact: String(raw.contact || '').slice(0, 20),
        openHours: String(raw.openHours || '').slice(0, 40),
        updatedAt: now(),
      }
      if (!doc.name || !doc.address) return fail(400, '自提点名称与地址必填')

      if (raw.id) {
        const exist = await getDoc('group_pickups', { id: raw.id, leaderId: OPENID })
        if (!exist) return fail(404, '自提点不存在或不属于你')
        await db.collection('group_pickups').doc(exist._id).update({ data: doc })
        return { ok: true, pickup: Object.assign({}, exist, doc) }
      }
      const created = Object.assign(
        {
          id: genId('P'),
          leaderId: OPENID,
          leaderName: leader.nickname || '',
          status: 'active',
          createdAt: now(),
        },
        doc,
      )
      await db.collection('group_pickups').add({ data: created })
      return { ok: true, pickup: created, isNew: true }
    }

    /* ---------------- 团期 ---------------- */

    if (action === 'createGroup') {
      const leader = await getLeader(OPENID)
      if (!leader) return fail(403, '只有团长可以开团')
      const body = sanitizeGroup(p.group)
      if (!body.items.length) return fail(400, '请至少选择一件团购商品')
      if (body.endAt <= now()) return fail(400, '截单时间必须晚于当前时间')

      const pickup = body.pickupId ? await getDoc('group_pickups', { id: body.pickupId }) : null
      if (body.pickupId && !pickup) return fail(404, '自提点不存在')
      // 自提点归属校验：不能挂在别人名下
      if (pickup && pickup.leaderId !== OPENID) return fail(403, '该自提点不属于你')

      const doc = Object.assign(
        {
          id: genId('G'),
          leaderId: OPENID,
          leaderName: leader.nickname || '团长',
          leaderAvatar: leader.avatar || '',
          pickupName: pickup ? pickup.name : body.pickupName,
          status: 'recruiting',
          stats: { members: 0, qty: 0, amount: 0 },
          createdAt: now(),
          updatedAt: now(),
        },
        body,
      )
      const addRes = await db.collection('groups').add({ data: doc })
      return { ok: true, group: doc, _id: addRes._id }
    }

    if (action === 'joinGroup') {
      if (!p.groupId) return fail(400, '缺少 groupId')
      const items = Array.isArray(p.items) ? p.items : []
      if (!items.length) return fail(400, '请先选择要买的商品')

      const g = await getDoc('groups', { id: p.groupId })
      if (!g) return fail(404, '团期不存在')
      if (g.status !== 'recruiting') return fail(409, '该团已结束招募')
      if (g.endAt && g.endAt < now()) return fail(409, '已过截单时间')

      // 用服务端的价格重算金额 —— 前端传的价格一律不采信
      const priceMap = {}
      ;(g.items || []).forEach((it) => {
        const key = `${it.foodId}|${it.skuId}`
        priceMap[key] = it
      })

      let amount = 0
      let qty = 0
      const detail = []
      for (const raw of items) {
        const key = `${raw.foodId}|${raw.skuId}`
        const gi = priceMap[key]
        if (!gi) return fail(400, '团购中没有这件商品：' + (raw.name || key))
        const n = Math.max(1, Math.min(gi.limit || 20, Math.round(Number(raw.qty) || 1)))
        // 校验该商品累计件数不超过限购（同样避免复合条件查询）
        const already = await db
          .collection('group_orders')
          .where({ groupId: g.id, openid: OPENID })
          .limit(100)
          .get()
        let prevQty = 0
        ;(already.data || [])
          .filter((o) => ['unpaid', 'paid', 'picked'].indexOf(o.status) >= 0)
          .forEach((o) => {
          ;(o.items || []).forEach((it) => {
            if (it.foodId === gi.foodId && it.skuId === gi.skuId) prevQty += Number(it.qty) || 0
          })
        })
        if (prevQty + n > (gi.limit || 20)) {
          return fail(409, `「${gi.name}」每人限购 ${gi.limit || 20} 件，你已订 ${prevQty} 件`)
        }
        const sub = gi.groupPrice * n
        amount += sub
        qty += n
        detail.push({
          foodId: gi.foodId,
          skuId: gi.skuId,
          name: gi.name,
          cover: gi.cover,
          unit: gi.unit,
          price: gi.groupPrice, // 分
          qty: n,
          subAmount: sub, // 分
        })
      }
      if (amount <= 0) return fail(400, '金额异常')

      const orderId = genId('GO')
      const doc = {
        id: orderId,
        groupId: g.id,
        groupTitle: g.title,
        openid: OPENID,
        nickname: String(p.nickname || '邻居').slice(0, 24),
        avatar: String(p.avatar || '').slice(0, 512),
        remark: String(p.remark || '').slice(0, 100),
        items: detail,
        qty,
        amount, // 分
        commission: Math.round((amount * (Number(p.commissionRate) || DEFAULT_COMMISSION_RATE)) / 100),
        status: 'unpaid',
        createdAt: now(),
        updatedAt: now(),
      }
      await db.collection('group_orders').add({ data: doc })

      // 未付款不计入成团进度，所以这里不刷 stats（refreshStats 只统计 paid/picked）
      return { ok: true, order: doc, groupId: g.id }
    }

    if (action === 'updateGroupStatus') {
      const g = await getDoc('groups', { id: p.groupId })
      if (!g) return fail(404, '团期不存在')
      const admin = await isAdmin(OPENID)
      if (g.leaderId !== OPENID && !admin) return fail(403, '无权操作他人的团')

      const next = String(p.status || '')
      if (!['locked', 'delivering', 'done', 'closed'].includes(next)) {
        return fail(400, '不支持的状态：' + next)
      }

      let stats = g.stats || { members: 0, qty: 0, amount: 0 }
      if (next === 'locked') {
        // 截单前重算一次成团进度，避免展示与库内不一致
        const fresh = await refreshStats(g.id, g._id)
        if (fresh) stats = fresh
        const minAmount = Number(g.minAmount || 0)
        const minQty = Number(g.minQty || 0)
        const reached =
          (minAmount > 0 && stats.amount >= minAmount) || (minQty > 0 && stats.qty >= minQty)
        if (!reached) {
          return fail(409, '未达成团门槛，若确认放弃请先流团', { stats })
        }
      }

      await db.collection('groups').doc(g._id).update({
        data: { status: next, updatedAt: now(), stats },
      })

      // 流团：把已付款的跟单一并标记退款（真实退款待支付解禁后对接）
      if (next === 'closed') {
        try {
          await db
            .collection('group_orders')
            .where({ groupId: g.id, status: 'paid' })
            .update({ data: { status: 'refunded', closedAt: now() } })
        } catch (e) {
          /* 无匹配记录时 update 会抛，忽略 */
        }
      }
      return { ok: true, status: next, stats }
    }

    /* ---------------- 演示数据 ---------------- */

    if (action === 'seed') {
      // 幂等：已有 demo 团就不再灌
      const exist = await db.collection('groups').where({ seedMark: SEED_MARK }).limit(1).get()
      if (exist.data && exist.data.length) {
        return { ok: true, seeded: false, count: exist.data.length }
      }
      const demos = [
        {
          id: 'GD1001',
          title: '增城荔城 · 时令蔬菜周团',
          desc: '每周三截单，周五下午到社区自提点取货。',
          pickupName: '荔城街道中心自提点',
          pickupAt: now() + 3 * 86400000,
          endAt: now() + 2 * 86400000,
          minAmount: 80000, // 800 元成团
          minQty: 0,
          items: [
            {
              foodId: 'f9001', skuId: '', name: '测试鲜蔬 · 支付联调专用（1元）',
              cover: '', unit: '份', groupPrice: 100, originPrice: 200, limit: 10, sold: 0,
            },
            {
              foodId: 'f3001', skuId: 'f3001-s1', name: '共港蔬菜礼盒 · 标准箱 6 品',
              cover: '', unit: '箱', groupPrice: 11800, originPrice: 12800, limit: 5, sold: 0,
            },
          ],
        },
        {
          id: 'GD1002',
          title: '亳州杂粮 · 社区拼箱',
          desc: '拼满 5 件即成团，团长统一收货分装。',
          pickupName: '华夏广场自提点',
          pickupAt: now() + 5 * 86400000,
          endAt: now() + 4 * 86400000,
          minAmount: 0,
          minQty: 5,
          items: [
            {
              foodId: 'f3005', skuId: 'f3005-s1', name: '五谷杂粮组合装 · 8 品礼盒',
              cover: '', unit: '盒', groupPrice: 17800, originPrice: 19800, limit: 3, sold: 0,
            },
          ],
        },
      ]
      let count = 0
      for (const d of demos) {
        await db.collection('groups').add({
          data: Object.assign(
            {
              leaderId: 'demo-leader',
              leaderName: '志辉（演示团长）',
              leaderAvatar: '',
              status: 'recruiting',
              stats: { members: 0, qty: 0, amount: 0 },
              seedMark: SEED_MARK,
              createdAt: now(),
              updatedAt: now(),
            },
            d,
          ),
        })
        count++
      }
      return { ok: true, seeded: true, count }
    }

    return fail(400, '不支持的操作：' + action)
  } catch (e) {
    return fail(500, e.message || '服务器异常')
  }
}
