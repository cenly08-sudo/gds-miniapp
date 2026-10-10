#!/usr/bin/env node
/**
 * 本地 SQLite (gds.db) → 微信云开发数据库 迁移工具
 *
 * 双形态产出：
 *   1. dist/migrate/mysql/*.sql   —— 关系型 MySQL 直接跑
 *   2. dist/migrate/nosql/*.json  —— 云数据库 NoSQL 直接 import
 *
 * 用法：
 *   node scripts/migrate-to-cloud.js            ← 全量
 *   node scripts/migrate-to-cloud.js users wallet_ledger orders  ← 指定表
 *
 * 只读 + 输出，不动云端。导入由用户到云开发控制台手动执行（或调 tcb 命令）。
 */

const fs = require('fs')
const path = require('path')
const Database = require('better-sqlite3')

const C = {
  reset: '\x1b[0m', green: '\x1b[32m', red: '\x1b[31m',
  yellow: '\x1b[33m', gray: '\x1b[90m', bold: '\x1b[1m',
}
const printOk = (m) => console.log(`${C.green}✓${C.reset} ${m}`)
const printErr = (m) => console.error(`${C.red}✗${C.reset} ${m}`)
const printInfo = (m) => console.log(`${C.gray}${m}${C.reset}`)

const ROOT = path.resolve(__dirname, '..')
const DB_PATH = path.join(ROOT, 'data', 'gds.db')
const DIST_ROOT = path.join(ROOT, 'dist', 'migrate')

const ALL_TABLES = ['users', 'wallet_ledger', 'orders', 'order_items',
  'shop_applications', 'admin_logs', 'yards', 'foods', 'posts', 'bookings']

/* ---------- snake_case → camelCase 映射（按 db schema 与前端契约） ---------- */
const FIELD_MAP = {
  users: {
    id: 'id', open_id: 'openId', role: 'role', username: 'username', nickname: 'nickname',
    avatar: 'avatar', bio: 'bio', gender: 'gender', city: 'city', level: 'level',
    invite_code: 'inviteCode', inviter_id: 'inviterId', wallet_pending: 'walletPending',
    wallet_total: 'walletTotal', wallet_withdrawn: 'walletWithdrawn', banned: 'banned',
    space_bg: 'spaceBg', shop_status: 'shopStatus', shop_info: 'shopInfo',
    stats: 'stats', created_at: 'createdAt',
  },
  wallet_ledger: {
    id: 'id', user_id: 'userId', type: 'type', amount: 'amount',
    balance_before: 'balanceBefore', balance_after: 'balanceAfter',
    order_id: 'orderId', remark: 'remark', created_at: 'createdAt',
  },
  orders: {
    id: 'id', order_no: 'orderNo', user_id: 'userId', owner_id: 'ownerId',
    inviter_id: 'inviterId', total_amount: 'totalAmount',
    share_rebate_amount: 'shareRebateAmount', address: 'address', remark: 'remark',
    pay_method: 'payMethod', status: 'status', express_company: 'expressCompany',
    express_no: 'expressNo', paid_at: 'paidAt', shipped_at: 'shippedAt',
    done_at: 'doneAt', closed_at: 'closedAt', created_at: 'createdAt',
  },
  order_items: {
    id: 'id', order_id: 'orderId', food_id: 'foodId', sku_id: 'skuId',
    name: 'name', image: 'image', sku_name: 'skuName', price: 'price',
    qty: 'qty', subtotal: 'subtotal',
  },
  shop_applications: {
    id: 'id', user_id: 'userId', shop_name: 'shopName', category: 'category',
    contact_phone: 'contactPhone', license_image: 'licenseImage', intro: 'intro',
    status: 'status', reject_reason: 'rejectReason', reviewed_by: 'reviewedBy',
    reviewed_at: 'reviewedAt', created_at: 'createdAt',
  },
  admin_logs: {
    id: 'id', actor_id: 'actorId', actor_name: 'actorName', action: 'action',
    target_type: 'targetType', target_id: 'targetId', detail: 'detail',
    ip: 'ip', created_at: 'createdAt',
  },
  yards: {
    id: 'id', name: 'name', owner_id: 'ownerId', owner_type: 'ownerType',
    copy: 'copy', cover: 'cover', images: 'images', city: 'city',
    area: 'area', tags: 'tags', price_week: 'priceWeek', price_month: 'priceMonth',
    price_year: 'priceYear', bgm_url: 'bgmUrl', available: 'available',
    on_shelf: 'onShelf', created_at: 'createdAt',
  },
  foods: {
    id: 'id', name: 'name', category: 'category', price: 'price', market_price: 'marketPrice',
    unit: 'unit', stock: 'stock', origin: 'origin', specs: 'specs',
    cover: 'cover', images: 'images', test_report: 'testReport',
    is_group: 'isGroup', group_price: 'groupPrice', group_min: 'groupMin',
    share_rebate_rate: 'shareRebateRate', on_shelf: 'onShelf',
    created_by: 'createdBy', created_at: 'createdAt',
  },
  posts: {
    id: 'id', author_id: 'authorId', author_name: 'authorName',
    author_avatar: 'authorAvatar', title: 'title', content: 'content',
    images: 'images', audio_url: 'audioUrl', audio_name: 'audioName',
    topic_key: 'topicKey', is_original: 'isOriginal', copyright_promise: 'copyrightPromise',
    linked_yard_id: 'linkedYardId', linked_yard_name: 'linkedYardName',
    linked_goods_id: 'linkedGoodsId', linked_goods_name: 'linkedGoodsName',
    linked_goods_price: 'linkedGoodsPrice', status: 'status',
    likes: 'likes', shares: 'shares', comments: 'comments',
    is_in_plaza: 'isInPlaza', created_at: 'createdAt',
  },
  bookings: {
    id: 'id', yard_id: 'yardId', yard_name: 'yardName', cover: 'cover',
    guest_name: 'guestName', guest_phone: 'guestPhone',
    period: 'period', start_date: 'startDate', months: 'months',
    amount: 'amount', status: 'status', remark: 'remark',
    owner_id: 'ownerId', created_at: 'createdAt',
  },
}

/* ---------- 工具函数 ---------- */
function jsonSafe(v) {
  if (v === null || v === undefined) return null
  if (typeof v === 'bigint') return Number(v)
  if (typeof v === 'string' && /^\d+$/.test(v) && Number.isSafeInteger(Number(v))) {
    return Number(v)
  }
  return v
}

function readTable(db, table) {
  try {
    return db.prepare(`SELECT * FROM ${table}`).all()
  } catch (e) {
    printInfo(`  (跳过 ${table}：${e.message})`)
    return []
  }
}

function snakeToCamel(table, rows) {
  const map = FIELD_MAP[table] || {}
  return rows.map((row) => {
    const out = {}
    for (const k of Object.keys(row)) {
      const newKey = map[k] || k
      out[newKey] = jsonSafe(row[k])
    }
    return out
  })
}

/* ---------- MySQL 导出 ---------- */
function mysqlEscape(v) {
  if (v === null || v === undefined) return 'NULL'
  if (typeof v === 'number') return String(v)
  if (typeof v === 'boolean') return v ? '1' : '0'
  // JSON 字段
  if (typeof v === 'object') return `'${JSON.stringify(v).replace(/'/g, "\\''")}'`
  // string
  return `'${String(v).replace(/'/g, "\\''")}'`
}

function exportMysql(table, rows) {
  if (rows.length === 0) return ''
  const cols = Object.keys(rows[0])
  const header = `-- 表 ${table}（${rows.length} 行）\n\n`
  const insertPrefix = `INSERT INTO ${table} (${cols.map((c) => '`' + c + '`').join(', ')}) VALUES\n`
  const values = rows.map((row) => '  (' + cols.map((c) => mysqlEscape(row[c])).join(', ') + ')')
  return header + insertPrefix + values.join(',\n') + ';\n'
}

/* ---------- 主导出 ---------- */
function main() {
  const args = process.argv.slice(2)
  const target = args.length ? args : ALL_TABLES

  console.log(`\n${C.bold}🛠️  数据库迁移工具：本地 SQLite → 云开发${C.reset}\n`)

  if (!fs.existsSync(DB_PATH)) {
    printErr(`未找到本地数据库：${DB_PATH}，请先 npm run db:reset 初始化`)
    process.exit(1)
  }
  const db = new Database(DB_PATH, { readonly: true })
  printOk(`已打开 ${DB_PATH}`)

  const mysqlDir = path.join(DIST_ROOT, 'mysql')
  const nosqlDir = path.join(DIST_ROOT, 'nosql')
  fs.mkdirSync(mysqlDir, { recursive: true })
  fs.mkdirSync(nosqlDir, { recursive: true })

  console.log(`\n导出目标表：${target.join(', ')}\n`)

  let totalRows = 0
  // 1. MySQL SQL（合并到一个文件，方便导入）
  const mysqlAll = `-- 耕读社小程序 数据库迁移（MySQL 形态）
-- 生成时间：${new Date().toISOString()}
-- 源：${DB_PATH}
-- 目标：${target.join(', ')}
\n
SET FOREIGN_KEY_CHECKS = 0;\n\n
`
  let mysqlAllContent = mysqlAll

  for (const table of target) {
    const rows = readTable(db, table)
    if (rows.length === 0) {
      printInfo(`  ${table}：0 行（空表）`)
      continue
    }
    const camel = snakeToCamel(table, rows)
    const mysql = exportMysql(table, camel)
    fs.writeFileSync(path.join(mysqlDir, `${table}.sql`), mysql)
    fs.writeFileSync(path.join(nosqlDir, `${table}.json`), JSON.stringify(camel, null, 2))
    mysqlAllContent += mysql + '\n\n'
    printOk(`  ${table}：${rows.length} 行`)
    totalRows += rows.length
  }

  mysqlAllContent += '\nSET FOREIGN_KEY_CHECKS = 1;\n'
  fs.writeFileSync(path.join(mysqlDir, 'all-in-one.sql'), mysqlAllContent)

  db.close()

  console.log(`\n${C.bold}📦 产出：${C.reset}`)
  console.log(`  ${C.gray}${mysqlDir}/${C.reset}（MySQL 单表 + all-in-one）`)
  console.log(`  ${C.gray}${nosqlDir}/${C.reset}（云数据库 NoSQL 集合 JSON）`)

  console.log(`\n${C.bold}总行数：${totalRows}${C.reset}`)

  console.log(`\n${C.bold}📦 下一步导入指引：${C.reset}\n`)
  console.log(`${C.yellow}方式 A：MySQL 服务（推荐，更贴近契约）${C.reset}`)
  console.log(`  1. 云开发控制台 → 拓展能力 → 启用 MySQL 服务（注意：是关系型数据库，不是云数据库）`)
  console.log(`  2. 拿到连接串（host/port/user/pass/dbname）`)
  console.log(`  3. 执行：`)
  console.log(`     ${C.gray}mysql -h <host> -P <port> -u <user> -p < all-in-one.sql${C.reset}\n`)

  console.log(`${C.yellow}方式 B：云数据库 NoSQL（更轻）${C.reset}`)
  console.log(`  1. 云开发控制台 → 数据库 → 创建集合（按文件名一一对应）`)
  console.log(`  2. 使用 cloudbase CLI 批量导入：`)
  console.log(`     ${C.gray}cd backend && tcb db import collectionName < nosql/users.json --mode=loose${C.reset}`)
  console.log(`  3. 字段命名需 snake_case 或改后端 Dart/Node 适配 NoSQL 形态（schema 已留 TODO）\n`)

  console.log(`${C.yellow}最快验证：${C.reset}`)
  console.log(`  ${C.gray}node -e "const json = require('./dist/migrate/nosql/users.json'); console.log(json[0])"${C.reset}`)
}

main()
