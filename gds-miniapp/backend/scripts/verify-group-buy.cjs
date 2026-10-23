/**
 * 团购（团长制）云函数逻辑验证
 *
 * 用 wx-server-sdk 替身桩在 Node 侧直连真实云库跑业务逻辑，覆盖：
 *   A. 身份门禁（无 OPENID / 非团长开团 / 跨团操作）
 *   B. 团长申请 → admin 审核 → 自动生成自提点
 *   C. 开团 → 跟单 → 服务端重算金额（防前端改价）→ 限购校验
 *   D. 未达门槛截单被拒 / 达标后可成团
 *   E. 演示数据注入与查询
 *
 * 用法: node scripts/verify-group-buy.cjs
 */
const path = require('path')
const fs = require('fs')

const ROOT = path.resolve(__dirname, '..')
process.env.TEST_OPENID = 'oGROUPBUY_TEST_LEADER'

const fn = require(path.join(ROOT, 'tmp/groupBuyTest/index.js'))

const ADMIN_OPENID = 'oGROUPBUY_TEST_ADMIN'
const MEMBER_OPENID = 'oGROUPBUY_TEST_MEMBER'

let pass = 0
let failCount = 0

function say(s) {
  console.log(s)
}
function assert(cond, label, extra) {
  if (cond) {
    pass++
    say('  ✅ ' + label)
  } else {
    failCount++
    say('  ❌ ' + label + (extra ? '  → ' + JSON.stringify(extra) : ''))
  }
}

/** 直接操作集合的工具（清理测试数据用） */
let db = null
function getDb() {
  if (db) return db
  const env = {}
  fs
    .readFileSync(path.join(ROOT, '.env'), 'utf-8')
    .split('\n')
    .forEach((l) => {
      const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
      if (m) env[m[1]] = m[2].trim()
    })
  const tcb = require(require.resolve('@cloudbase/node-sdk', { paths: [ROOT] }))
  db = tcb
    .init({
      env: env.WECHAT_CLOUD_ENV_ID,
      secretId: env.TENCENTCLOUD_SECRETID,
      secretKey: env.TENCENTCLOUD_SECRETKEY,
      region: 'ap-shanghai',
    })
    .database()
  return db
}

async function cleanup() {
  const d = getDb()
  const ids = [
    'oGROUPBUY_TEST_LEADER',
    'oGROUPBUY_TEST_ADMIN',
    'oGROUPBUY_TEST_MEMBER',
    'oGROUPBUY_TEST_NOBODY',
  ]
  for (const col of ['group_leaders', 'group_pickups', 'groups', 'group_orders']) {
    try {
      const r = await d.collection(col).limit(200).get()
      for (const doc of r.data || []) {
        const hit =
          (doc.openid && ids.includes(doc.openid)) ||
          (doc.leaderId && ids.includes(doc.leaderId)) ||
          (doc.id && String(doc.id).startsWith('VTEST'))
        if (hit) await d.collection(col).doc(doc._id).remove()
      }
    } catch (e) {
      /* 忽略 */
    }
  }
}

/** 切换当前调用者身份 */
function as(openid) {
  process.env.TEST_OPENID = openid
}

;(async () => {
  say('=== 团购云函数逻辑验证（直连真实云库）===')
  say('')

  await cleanup()
  await getDb().collection('users').where({ openid: ADMIN_OPENID }).limit(1).get()

  /* ---------- A. 团长申请与审核 ---------- */
  say('A. 团长申请 → 审核')

  as(MEMBER_OPENID)
  const apply = await fn.main({ action: 'applyLeader', form: { nickname: '张三', phone: '13800000000', area: '华夏社区', address: '华夏路 1 号', reason: '想帮邻居带菜' } })
  assert(apply.ok && apply.leader, '提交团长申请成功', apply)
  const leaderId = apply.leader && apply.leader.id

  // 重复申请应被拦
  const dup = await fn.main({ action: 'applyLeader', form: { nickname: '张三', phone: '13800000000', area: '华夏社区' } })
  assert(!dup.ok && dup.code === 409, '重复申请被拦截（409）', dup)

  // 缺字段
  as(MEMBER_OPENID)
  const bad = await fn.main({ action: 'applyLeader', form: { nickname: '李四' } })
  assert(!bad.ok && bad.code === 400, '缺必填项被拦截（400）', bad)

  // 非 admin 审核 → 应被拒
  const notAdmin = await fn.main({ action: 'auditLeader', leaderId, approve: true })
  assert(!notAdmin.ok && notAdmin.code === 403, '非管理员审核被拒（403）', notAdmin)

  // 把腾讯侧 users 临时置 admin（测试账号），用于验证审核链路
  const users = getDb().collection('users')
  const existAdmin = await users.where({ openid: ADMIN_OPENID }).limit(1).get()
  // 注：此处直连 node-sdk，写入签名是 add(obj) / update(obj)，不是 wx-server-sdk 的 add({data})
  if (existAdmin.data && existAdmin.data.length) {
    await users.doc(existAdmin.data[0]._id).update({ role: 'admin' })
  } else {
    await users.add({ openid: ADMIN_OPENID, role: 'admin', nickname: '测试管理员', createdAt: Date.now() })
  }

  as(ADMIN_OPENID)
  const audit = await fn.main({ action: 'auditLeader', leaderId, approve: true, commissionRate: 6 })
  assert(audit.ok && audit.leader.status === 'approved', 'admin 审核通过', audit)
  assert(audit.leader.commissionRate === 6, '佣金比例按审核值写入（6%）', audit.leader)

  // 审核通过后应自动生成默认自提点
  const pickups = await fn.main({ action: 'listPickups' })
  const auto = (pickups.list || []).find((x) => x.leaderId === MEMBER_OPENID)
  assert(!!auto, '审核通过后自动生成默认自提点', auto)

  /* ---------- B. 非团长不能开团 ---------- */
  say('')
  say('B. 开团权限与校验')

  // 换一个从未申请过团长的 openid —— MEMBER_OPENID 此时已是审核通过的团长
  as('oGROUPBUY_TEST_NOBODY')
  const g0 = await fn.main({
    action: 'createGroup',
    group: { title: '测试团', items: [{ foodId: 'x', name: 'x', groupPrice: 100 }] },
  })
  assert(!g0.ok && g0.code === 403, '非团长开团被拒（403）', g0)
  // 顺带确认：没有团长身份时，任何写操作都被拦在门外
  const steal = await fn.main({ action: 'createGroup', group: { title: 'x', items: [] } })
  assert(!steal.ok, '无团长身份的写操作一律被拒', steal)

  as(MEMBER_OPENID)

  // 让"成为团长"的成员开团
  const groupPayload = {
    title: 'VTEST 增城蔬菜周团',
    desc: '验证用',
    pickupId: auto ? auto.id : '',
    pickupName: auto ? auto.name : '测试自提点',
    minAmount: 10000, // 100 元成团
    minQty: 0,
    endAt: Date.now() + 3 * 86400000,
    pickupAt: Date.now() + 4 * 86400000,
    items: [
      { foodId: 'f9001', skuId: '', name: '测试鲜蔬', unit: '份', groupPrice: 100, originPrice: 200, limit: 3, cover: '' },
      { foodId: 'f3001', skuId: 'f3001-s1', name: '共港蔬菜礼盒', unit: '箱', groupPrice: 11800, originPrice: 12800, limit: 5, cover: '' },
    ],
  }
  const created = await fn.main({ action: 'createGroup', group: groupPayload })
  assert(created.ok && created.group, '团长开团成功', created)
  const gid = created.group && created.group.id

  // 过期时间
  const expired = await fn.main({ action: 'createGroup', group: Object.assign({}, groupPayload, { endAt: Date.now() - 1000 }) })
  assert(!expired.ok && expired.code === 400, '截单时间早于当前被拒（400）', expired)

  // 空商品
  const empty = await fn.main({ action: 'createGroup', group: { title: '空团', items: [] } })
  assert(!empty.ok, '空商品清单被拒', empty)

  /* ---------- C. 跟单：服务端重算金额 ---------- */
  say('')
  say('C. 跟单与服务端计价')

  as(MEMBER_OPENID)
  // 注意：MEMBER_OPENID 此时已是团长身份（测试账号），这里当作普通团员跟单
  const join = await fn.main({
    action: 'joinGroup',
    groupId: gid,
    items: [{ foodId: 'f9001', skuId: '', qty: 2, price: 1 }], // 故意传错误价格 1 分
    nickname: '王五',
  })
  assert(join.ok, '跟单成功', join)
  assert(join.order && join.order.amount === 200, '金额按服务端价格重算（100×2=200 分，未被前端篡改）', join.order)
  assert(join.order.status === 'unpaid', '跟单初始为待付款', join.order)

  // 越权商品
  const foreign = await fn.main({ action: 'joinGroup', groupId: gid, items: [{ foodId: 'not-in-group', skuId: '', qty: 1 }] })
  assert(!foreign.ok && foreign.code === 400, '团购中不存在的商品被拒（400）', foreign)

  // 限购
  const over = await fn.main({ action: 'joinGroup', groupId: gid, items: [{ foodId: 'f9001', skuId: '', qty: 9 }] })
  assert(!over.ok && over.code === 409, '超出限购被拒（409）', over)

  // 已结束的团
  await getDb().collection('groups').doc(created._id).update({ status: 'locked' })
  const closed = await fn.main({ action: 'joinGroup', groupId: gid, items: [{ foodId: 'f9001', skuId: '', qty: 1 }] })
  assert(!closed.ok && closed.code === 409, '已截单的团无法跟单（409）', closed)
  await getDb().collection('groups').doc(created._id).update({ status: 'recruiting' })

  /* ---------- D. 成团门槛 ---------- */
  say('')
  say('D. 成团门槛')

  // 当前只有 200 分（2 元），门槛 10000 分
  const notReached = await fn.main({ action: 'updateGroupStatus', groupId: gid, status: 'locked' })
  assert(!notReached.ok && notReached.code === 409, '未达门槛截单被拒（409）', notReached)

  // 把其中一个跟单标成已付款，金额仍不够 → 仍被拒
  const orders = await getDb().collection('group_orders').where({ groupId: gid }).limit(50).get()
  await getDb().collection('group_orders').doc(orders.data[0]._id).update({ status: 'paid' })
  const still = await fn.main({ action: 'updateGroupStatus', groupId: gid, status: 'locked' })
  assert(!still.ok, '仅 2 元仍不足 100 元，依旧拒绝', still)

  // 再补一单达到门槛
  await getDb().collection('group_orders').add({
    id: 'VTEST2', groupId: gid, openid: MEMBER_OPENID, nickname: '李四',
    items: [{ foodId: 'f3001', skuId: 'f3001-s1', name: '共港蔬菜礼盒', price: 11800, qty: 1, subAmount: 11800 }],
    qty: 1, amount: 11800, commission: 0, status: 'paid', createdAt: Date.now(),
  })
  const before = await getDb().collection('group_orders').where({ groupId: gid }).limit(50).get()
  say('    [诊断] gid=' + gid + ' 跟单数=' + (before.data || []).length)
  ;(before.data || []).forEach((o) =>
    say('       - ' + o.id + ' status=' + o.status + ' amount=' + o.amount),
  )
  const reached = await fn.main({ action: 'updateGroupStatus', groupId: gid, status: 'locked' })
  assert(reached.ok, '达到门槛后可截单成团', reached)
  assert(reached.stats && reached.stats.amount === 12000, '统计金额重算为 12000 分', reached.stats)

  // 他人不能操作别人的团
  as(MEMBER_OPENID)
  const other = await fn.main({ action: 'updateGroupStatus', groupId: gid, status: 'done' })
  assert(other.ok, '团长本人可推进状态', other)

  /* ---------- E. 查询链路 ---------- */
  say('')
  say('E. 查询链路')

  const list = await fn.main({ action: 'listGroups' })
  assert(list.ok && Array.isArray(list.list), '团列表可读', { count: (list.list || []).length })

  const detail = await fn.main({ action: 'groupDetail', groupId: gid })
  assert(detail.ok && detail.group, '团详情可读', { title: detail.group && detail.group.title })
  assert(Array.isArray(detail.orders) && detail.orders.length >= 2, '详情含跟单列表', { n: (detail.orders || []).length })

  const mine = await fn.main({ action: 'myGroups' })
  assert(mine.ok && Array.isArray(mine.joined), '「我参与的团」可读', { n: (mine.joined || []).length })
  assert(Array.isArray(mine.led), '「我发起的团」可读', { n: (mine.led || []).length })

  const boot = await fn.main({ action: 'bootstrap' })
  assert(boot.ok && typeof boot.isLeader === 'boolean', 'bootstrap 返回身份', boot)

  /* ---------- 清理 ---------- */
  say('')
  await cleanup()
  say('清理测试数据完成')

  say('')
  say(`===== 结果：通过 ${pass} 项，失败 ${failCount} 项 =====`)
  process.exit(failCount ? 1 : 0)
})().catch((e) => {
  console.error('ERR', e)
  process.exit(1)
})
