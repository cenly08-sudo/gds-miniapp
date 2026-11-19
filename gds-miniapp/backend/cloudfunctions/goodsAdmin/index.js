/**
 * 微信云函数：商品管理（店主自助，服务端归属隔离）
 *
 * 为什么不能直接用 dataQuery + contentWrite
 * ---------------------------------------
 * dataQuery 是只读且按「私有集合」注入 openid，商品库 foods 属于公开集合
 * （客户要能看），不能整体划成私有；contentWrite 只覆盖内容域（帖子/评论…）。
 * 商品既要「客户可读」又要「店主可写且只能写自己的」，必须有独立写口。
 *
 * 三条硬约束（服务端保证，前端怎么传都不管用）
 * ------------------------------------------
 * 1. **查询隔离**：默认 where 强制带 ownerId = 当前 openid。
 *    只有 role === 'admin' 且显式传 scope='all' 才能看全平台（用于平台治理）。
 * 2. **写入隔离**：新建强制写入 ownerId = openid（不采信前端传值）；
 *    改/删/上下架的 where 必须带 ownerId，命中 0 条 = 不是你的，403。
 * 3. **资质闸**：非 admin 调用任何写入口，必须先 shopStatus === 'open'。
 *    即「社长/商家要通过资质审核才能管理自己的商品」这条业务规则的落点。
 *
 * 删除为什么是软删
 * ----------------
 * 商品一旦被历史订单引用，物理删除会让订单详情取不到商品 → 页面报错。
 * 故 remove 只置 deleted:true + onSale:false，查询默认过滤掉 deleted。
 *
 * 入参：{ action, ...payload }
 * 返回：{ ok: true, ... } / { ok: false, code, message }
 */

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

/** 审核服务故障降级：review（入库但仅自己可见，默认）| block（拒绝写入） */
const FAIL_MODE = process.env.CONTENT_AUDIT_FAIL_MODE === 'block' ? 'block' : 'review'

/** 单条文本审核长度上限（微信 v2 口径 2500 字） */
const MAX_TEXT_LEN = 2500

/** 分页上限，防止一次拉穿集合 */
const MAX_LIMIT = 100

/** 单次最多图片数 */
const MAX_IMAGES = 8

/** 单次最多 SKU 数 */
const MAX_SKUS = 20

/**
 * 商户可自行修改的字段白名单
 * ⚠️ ownerId / shopName / sales / deleted / auditStatus 一律不接受 ——
 *    归属、销量、审核状态改了就是越权和数据造假。
 */
const EDITABLE = [
  'name', 'category', 'price', 'originPrice', 'unit', 'stock', 'stockWarn',
  'origin', 'spec', 'images', 'tags', 'cert', 'reports', 'skus',
  'isGroup', 'groupPrice', 'groupMin', 'desc', 'onShelf',
]

/* ------------------------------------------------------------------ */
/* 工具                                                                */
/* ------------------------------------------------------------------ */

const now = () => Date.now()

/** 金额/数量字段必须是非负整数（统一「分」口径），非法值直接剔除 */
function numField(v, max) {
  const n = Number(v)
  if (!isFinite(n) || n < 0) return undefined
  const i = Math.round(n)
  return max !== undefined && i > max ? undefined : i
}

function strField(v, maxLen) {
  if (v === undefined || v === null) return undefined
  const s = String(v).trim()
  return maxLen && s.length > maxLen ? s.slice(0, maxLen) : s
}

/** 只放行 http/https 图片地址，最多 8 张 */
function sanitizeImages(v) {
  if (!Array.isArray(v)) return undefined
  const out = []
  for (const raw of v) {
    const s = String(raw || '').trim()
    if (!/^https?:\/\/\S+$/i.test(s) || s.length > 1024) continue
    out.push(s)
    if (out.length >= MAX_IMAGES) break
  }
  return out.length ? out : undefined
}

/** SKU 行：{ id, name, price, stock }，金额按分取整 */
function sanitizeSkus(v) {
  if (!Array.isArray(v)) return undefined
  const out = []
  for (const raw of v) {
    if (!raw || typeof raw !== 'object') continue
    const name = strField(raw.name, 40)
    if (!name) continue
    out.push({
      id: strField(raw.id, 40) || 'sku-' + out.length,
      name,
      price: numField(raw.price) || 0,
      stock: numField(raw.stock) || 0,
    })
    if (out.length >= MAX_SKUS) break
  }
  return out.length ? out : undefined
}

/** 服务端文本二次审核（商品名/描述会公开展示，店主录入同样属 UGC） */
async function auditProduct(doc, openid) {
  const text = [doc.name, doc.desc].filter(Boolean).join('\n').trim()
  if (!text) return { pass: true, error: false }

  try {
    const res = await cloud.openapi.security.msgSecCheck({
      content: text.slice(0, MAX_TEXT_LEN),
      version: 2,
      scene: 3,
      openid,
    })
    const errCode = res.errCode !== undefined ? res.errCode : res.errcode
    if (errCode) {
      if (errCode === 87014) {
        return { pass: false, error: false, reason: '商品信息含违规内容，请修改后重试' }
      }
      console.error('[goodsAdmin] 文本审核失败:', errCode, res.errMsg || res.errmsg || '')
      return { pass: false, error: true, reason: '内容审核服务异常，请稍后重试' }
    }
    const suggest = String((res.result || {}).suggest || '').toLowerCase()
    if (suggest === 'risky') return { pass: false, error: false, reason: '商品信息含违规内容，请修改后重试' }
    if (suggest !== 'pass') return { pass: false, error: true, reason: '内容需人工复审，请稍后重试' }
    return { pass: true, error: false }
  } catch (e) {
    const code = e && (e.errCode !== undefined ? e.errCode : e.errcode)
    if (code === 87014) return { pass: false, error: false, reason: '商品信息含违规内容，请修改后重试' }
    console.error('[goodsAdmin] 审核异常:', (e && e.message) || e)
    return { pass: false, error: true, reason: '内容审核异常，请稍后重试' }
  }
}

/**
 * 解析操作者身份（role / 店铺状态）
 * ⚠️ 角色与资质永远以服务端 users 集合为准，前端传什么都不采信。
 */
async function loadOperator(openid) {
  try {
    const res = await db.collection('users').where({ openid }).limit(1).get()
    const u = res.data && res.data[0]
    if (!u) return { role: 'guest', shopStatus: 'none', shopName: '', raw: null }
    return {
      role: u.role || 'member',
      shopStatus: u.shopStatus || 'none',
      shopName: (u.shopInfo && u.shopInfo.name) || '',
      raw: u,
    }
  } catch (e) {
    console.error('[goodsAdmin] 读取操作者失败:', (e && e.message) || e)
    return { role: 'guest', shopStatus: 'none', shopName: '', raw: null }
  }
}

/**
 * 资质闸：非管理员必须已通过店铺资质审核
 * @returns {null | {ok:false,code,message}}
 */
function gateShop(op) {
  if (op.role === 'admin') return null
  if (op.shopStatus !== 'open') {
    const msg =
      op.shopStatus === 'pending'
        ? '店铺资质审核中，通过后即可管理商品'
        : op.shopStatus === 'rejected'
        ? '店铺资质审核未通过，请修改资料后重新提交'
        : '请先提交并通过店铺资质审核，才能管理自己的商品'
    return { ok: false, code: 403, message: msg, shopStatus: op.shopStatus }
  }
  return null
}

/**
 * 按「业务 id」更新，且强制校验归属
 *
 * ⚠️ 同 contentWrite 的坑：foods 对外主键是 id 字段（f4001…），
 *    _id 是云数据库自动生成的随机串。doc(id) 会命中 0 条且静默不报错。
 *    这里一律 where({ id, ownerId })，命中不了再退回 where({ _id: id, ownerId })。
 */
async function updateOwn(id, ownerId, data, allowLegacyUnowned = false) {
  if (!id) return { updated: 0 }
  const variants = [{ id, ownerId }, { _id: id, ownerId }]
  // 早期种子商品没有 ownerId。平台管理员可以维护这类「无归属」商品，
  // 但不能借此修改已经归属其他店主的商品，继续保留归属隔离。
  if (allowLegacyUnowned) {
    variants.push({ id, ownerId: _.exists(false) }, { _id: id, ownerId: _.exists(false) })
  }
  for (const w of variants) {
    try {
      const r = await db.collection('foods').where(w).update({ data })
      const n = (r && r.stats && r.stats.updated) || 0
      if (n) return { updated: n }
    } catch (e) {
      console.warn('[goodsAdmin] updateOwn 失败:', (e && e.message) || e)
    }
  }
  return { updated: 0 }
}

/** 剔除已软删 + 补前端常用字段 */
function shape(doc) {
  if (!doc) return doc
  const { _id, ...rest } = doc
  return Object.assign({}, rest, { id: doc.id || _id })
}

/* ------------------------------------------------------------------ */
/* Action                                                              */
/* ------------------------------------------------------------------ */

const ACTIONS = {
  /** 列表：默认只返回自己的商品；admin 可 scope=all 看全平台 */
  list: async (p, openid, op) => {
    const limit = Math.min(Number(p.limit) || 50, MAX_LIMIT)
    const scopeAll = p.scope === 'all'
    /** 库存预警线：可由前端传，默认 10 */
    const stockWarnLine = Number(p.stockWarnLine) || 10

    const cond = { deleted: _.neq(true) }
    // 归属隔离：非平台 admin 或不写 scope，一律只给自己的
    if (!(op.role === 'admin' && scopeAll)) cond.ownerId = openid

    if (p.category && p.category !== 'all') cond.category = p.category
    if (p.shelf === 'on') cond.onShelf = true
    if (p.shelf === 'off') cond.onShelf = _.neq(true)
    if (p.stock === 'low') cond.stock = _.lte(stockWarnLine)
    if (p.keyword) {
      const kw = String(p.keyword).trim().slice(0, 30)
      const re = db.RegExp({ regexp: kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), options: 'i' })
      cond.name = re
    }

    const q = db.collection('foods').where(cond)
    const res = await q.limit(limit).get()
    const list = (res.data || []).map(shape)

    // 排序在内存做：云数据库 orderBy 与 where(RegExp) 组合成本高且不稳定
    const sort = p.sort || 'new'
    const salesOf = (f) => Number(f.sales) || 0
    if (sort === 'sales') list.sort((a, b) => salesOf(b) - salesOf(a))
    else if (sort === 'stock') list.sort((a, b) => (Number(a.stock) || 0) - (Number(b.stock) || 0))
    else if (sort === 'price') list.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0))

    return {
      ok: true,
      list,
      stats: await buildStats(openid, op, scopeAll, stockWarnLine),
    }
  },

  /** 详情：归属不对一律 403（不返回 404，避免探测别人商品是否存在） */
  detail: async (p, openid, op) => {
    const id = String(p.id || '')
    if (!id) return { ok: false, code: 400, message: '缺少商品 id' }
    let res = await db.collection('foods').where({ id, deleted: _.neq(true) }).limit(1).get()
    let doc = res.data && res.data[0]
    if (!doc) {
      res = await db.collection('foods').where({ _id: id, deleted: _.neq(true) }).limit(1).get()
      doc = res.data && res.data[0]
    }
    if (!doc) return { ok: false, code: 404, message: '商品不存在' }
    if (doc.ownerId !== openid && op.role !== 'admin') {
      return { ok: false, code: 403, message: '无权查看该商品' }
    }
    return { ok: true, goods: shape(doc) }
  },

  /** 新建：ownerId 必为当前 openid，audit 默认 review（不对外可见） */
  create: async (p, openid, op) => {
    const denied = gateShop(op)
    if (denied) return denied

    const name = strField(p.name, 60)
    if (!name) return { ok: false, code: 400, message: '请填写商品名称' }

    const price = numField(p.price)
    if (price === undefined) return { ok: false, code: 400, message: '售价必须是非负数字（单位：分）' }
    if (price === 0) return { ok: false, code: 400, message: '售价必须大于 0' }

    const doc = {
      id: 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name,
      category: strField(p.category, 30) || 'gonggang',
      price,
      originPrice: numField(p.originPrice) || 0,
      unit: strField(p.unit, 10) || '份',
      stock: numField(p.stock) || 0,
      stockWarn: numField(p.stockWarn) || 10,
      origin: strField(p.origin, 40) || '',
      spec: strField(p.spec, 60) || '',
      images: sanitizeImages(p.images) || [],
      tags: Array.isArray(p.tags) ? p.tags.slice(0, 8).map((t) => strField(t, 12)).filter(Boolean) : [],
      skus: sanitizeSkus(p.skus) || [],
      desc: strField(p.desc, 500) || '',
      isGroup: !!p.isGroup,
      groupPrice: numField(p.groupPrice) || 0,
      groupMin: numField(p.groupMin) || 0,
      onShelf: p.onShelf !== false,
      onSale: true,
      sales: 0,
      // 归属：服务端写入，绝不采信前端
      ownerId: openid,
      shopName: op.shopName || '',
      createdAt: now(),
      updatedAt: now(),
    }

    const audit = await auditProduct(doc, openid)
    if (!audit.pass) {
      // 明确违规直接拒；审核服务抖动按 FAIL_MODE 降级
      if (!audit.error) return { ok: false, code: 400, message: audit.reason }
      if (FAIL_MODE === 'block') return { ok: false, code: 503, message: audit.reason }
      doc.auditStatus = 'review'
    } else {
      doc.auditStatus = 'pass'
    }

    await db.collection('foods').add({ data: doc })
    return { ok: true, goods: shape(doc), auditStatus: doc.auditStatus }
  },

  /** 更新：白名单字段 + 归属校验 */
  update: async (p, openid, op) => {
    const denied = gateShop(op)
    if (denied) return denied

    const id = String(p.id || '')
    if (!id) return { ok: false, code: 400, message: '缺少商品 id' }

    const data = { updatedAt: now() }
    if ('name' in p) {
      const v = strField(p.name, 60)
      if (!v) return { ok: false, code: 400, message: '商品名称不能为空' }
      data.name = v
    }
    if ('price' in p) {
      const v = numField(p.price)
      if (v === undefined || v === 0) return { ok: false, code: 400, message: '售价必须大于 0（单位：分）' }
      data.price = v
    }
    ;['originPrice', 'groupPrice'].forEach((k) => {
      if (k in p) {
        const v = numField(p[k])
        if (v !== undefined) data[k] = v
      }
    })
    ;['stock', 'stockWarn', 'groupMin'].forEach((k) => {
      if (k in p) {
        const v = numField(p[k])
        if (v !== undefined) data[k] = v
      }
    })
    ;['category', 'unit', 'origin', 'spec', 'desc'].forEach((k) => {
      if (k in p) {
        const v = strField(p[k], k === 'desc' ? 500 : k === 'spec' ? 60 : 40)
        if (v !== undefined) data[k] = v
      }
    })
    if ('images' in p) data.images = sanitizeImages(p.images) || []
    if ('skus' in p) data.skus = sanitizeSkus(p.skus) || []
    if ('tags' in p) {
      data.tags = Array.isArray(p.tags) ? p.tags.slice(0, 8).map((t) => strField(t, 12)).filter(Boolean) : []
    }
    if ('reports' in p) data.reports = Array.isArray(p.reports) ? p.reports.slice(0, 5) : []
    if ('isGroup' in p) data.isGroup = !!p.isGroup
    if ('onShelf' in p) data.onShelf = !!p.onShelf

    // 名称/描述变更要重新过审
    if ('name' in data || 'desc' in data) {
      const audit = await auditProduct({ name: data.name, desc: data.desc }, openid)
      if (!audit.pass) {
        if (!audit.error) return { ok: false, code: 400, message: audit.reason }
        if (FAIL_MODE === 'block') return { ok: false, code: 503, message: audit.reason }
        data.auditStatus = 'review'
      } else {
        data.auditStatus = 'pass'
      }
    }

    const r = await updateOwn(id, openid, data, op.role === 'admin')
    if (!r.updated) return { ok: false, code: 403, message: '商品不存在或无权修改' }
    return { ok: true, id, updated: Object.keys(data).length }
  },

  /** 管理员人工审核：通过 / 驳回；不允许店主自行修改审核状态 */
  review: async (p, openid, op) => {
    if (op.role !== 'admin') {
      return { ok: false, code: 403, message: '仅平台管理员可审核商品' }
    }
    const id = String(p.id || '')
    const status = String(p.status || '')
    if (!id) return { ok: false, code: 400, message: '缺少商品 id' }
    if (!['pass', 'risky'].includes(status)) {
      return { ok: false, code: 400, message: '审核结果必须是通过或驳回' }
    }
    const reason = strField(p.reason, 200) || ''
    const data = {
      auditStatus: status,
      auditReason: reason,
      auditBy: openid,
      auditAt: now(),
      updatedAt: now(),
    }
    if (status === 'risky') {
      data.onShelf = false
      data.onSale = false
    }
    const r = await updateOwn(id, openid, data, true)
    if (!r.updated) return { ok: false, code: 404, message: '商品不存在' }
    return { ok: true, id, auditStatus: status, onShelf: status === 'risky' ? false : undefined }
  },

  /** 上下架：单独一个口，便于将来加「管理员强制下架」的差异处理 */
  shelf: async (p, openid, op) => {
    const denied = gateShop(op)
    if (denied) return denied
    const id = String(p.id || '')
    const onShelf = !!p.onShelf
    const r = await updateOwn(id, openid, { onShelf, updatedAt: now() }, op.role === 'admin')
    if (!r.updated) return { ok: false, code: 403, message: '商品不存在或无权操作' }
    return { ok: true, id, onShelf }
  },

  /** 软删：保留数据，避免断掉历史订单引用 */
  remove: async (p, openid, op) => {
    const denied = gateShop(op)
    if (denied) return denied
    const id = String(p.id || '')
    const r = await updateOwn(id, openid, { deleted: true, onSale: false, onShelf: false, deletedAt: now() }, op.role === 'admin')
    if (!r.updated) return { ok: false, code: 403, message: '商品不存在或无权删除' }
    return { ok: true, id, deleted: true }
  },

  /**
   * 认领：把「尚无归属」的商品批量划到管理员名下
   *
   * 为什么需要：云库里的 foods 大部分是灌种子进去的，早期没有 ownerId 字段。
   * 严格按 ownerId 过滤后，这些商品谁都不属于，店主登录后台会看到空白。
   *
   * 为什么不做成「宽容匹配」（ownerId 为空也算可见）：
   *   那等于放弃了归属隔离——任何人都能看能改别人的无归属商品。
   *   宁可多点一步认领，也不要留一个默认放行的口子。
   *
   * 限定：仅 role === 'admin'，且只能认领确实没有 ownerId 的商品，
   *      已归属他人的商品动不了（Studio 保证不会被抢）。
   */
  claim: async (p, openid, op) => {
    if (op.role !== 'admin') {
      return { ok: false, code: 403, message: '仅平台管理员可认领商品' }
    }
    // ⚠️ 不能让管理员把商品划给任意 openid（那个字符串可能是拼错或根本不是店主）。
    //    认领目标必须是自己的 openid，或 users 里确实存在且店铺已开的账号。
    const target = String(p.ownerId || openid)
    if (target !== openid) {
      const t = await loadOperator(target)
      if (t.role === 'guest' || t.shopStatus !== 'open') {
        return { ok: false, code: 400, message: '认领目标不是有效店主：' + target }
      }
    }
    const limit = Math.min(Number(p.limit) || MAX_LIMIT, MAX_LIMIT)
    try {
      const res = await db
        .collection('foods')
        .where({ ownerId: _.exists(false) })
        .limit(limit)
        .get()
      const docs = res.data || []
      let done = 0
      for (const d of docs) {
        try {
          const r = await db.collection('foods').doc(d._id).update({
            data: { ownerId: target, shopName: op.shopName || '', updatedAt: now() },
          })
          if (r && r.stats && r.stats.updated) done += 1
        } catch (e) {
          console.warn('[goodsAdmin] claim 单条失败:', (e && e.message) || e)
        }
      }
      return { ok: true, claimed: done, ownerId: target }
    } catch (e) {
      console.error('[goodsAdmin] claim 失败:', (e && e.message) || e)
      return { ok: false, code: 500, message: '认领失败，请稍后重试' }
    }
  },
}

/**
 * 经营概览：在售 / 下架 / 库存预警 / 总销量 / 总货值
 * 单独查封不动或用 fullRead 拉全量成本高，这里用同一份 cond 走一次 limit(MAX_LIMIT) 统计。
 */
async function buildStats(openid, op, scopeAll, warnLine) {
  const cond = { deleted: _.neq(true) }
  if (!(op.role === 'admin' && scopeAll)) cond.ownerId = openid
  try {
    const res = await db.collection('foods').where(cond).limit(MAX_LIMIT).get()
    const all = res.data || []
    let onSaleCount = 0
    let offShelfCount = 0
    let lowStockCount = 0
    let totalSales = 0
    let totalStockValue = 0
    for (const f of all) {
      const stock = Number(f.stock) || 0
      const warn = Number(f.stockWarn) || warnLine
      const price = Number(f.price) || 0
      if (f.onShelf === false) offShelfCount++
      else onSaleCount++
      if (stock <= warn) lowStockCount++
      totalSales += Number(f.sales) || 0
      totalStockValue += stock * price
    }
    return {
      total: all.length,
      onSale: onSaleCount,
      offShelf: offShelfCount,
      lowStock: lowStockCount,
      totalSales,
      totalStockValue,
    }
  } catch (e) {
    console.error('[goodsAdmin] buildStats 失败:', (e && e.message) || e)
    return { total: 0, onSale: 0, offShelf: 0, lowStock: 0, totalSales: 0, totalStockValue: 0 }
  }
}

/* ------------------------------------------------------------------ */

exports.main = async (event) => {
  const wxCtx = cloud.getWXContext()
  const openid = wxCtx.OPENID || (event && event.__openid) || ''
  if (!openid) return { ok: false, code: 401, message: '无法获取用户身份，请在小程序端调用' }

  const { action, ...payload } = event || {}
  const fn = ACTIONS[action]
  if (!fn) {
    return { ok: false, code: 400, message: '不支持的操作：' + action }
  }

  const op = await loadOperator(openid)
  if (op.role === 'guest') {
    return { ok: false, code: 403, message: '账号未开通商品管理权限' }
  }

  try {
    return await fn(payload, openid, op)
  } catch (e) {
    console.error(`[goodsAdmin] ${action} 失败:`, (e && e.message) || e)
    return { ok: false, code: 500, message: '服务器异常，请稍后重试' }
  }
}
