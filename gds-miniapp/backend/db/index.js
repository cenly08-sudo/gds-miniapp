/**
 * SQLite 连接 + 自动建表
 * - 使用 better-sqlite3（同步 API，简单）
 * - 首次启动时执行 schema.sql 建表
 * - 生产建议改用 better-sqlite3 + WAL，或迁到云开发数据库
 */
const path = require('path')
const fs = require('fs')
const Database = require('better-sqlite3')

const DB_PATH = process.env.DB_PATH || './data/gds.db'
const absPath = path.resolve(__dirname, '..', DB_PATH)
fs.mkdirSync(path.dirname(absPath), { recursive: true })

const db = new Database(absPath)
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')

// 自动执行 schema
const schemaPath = path.join(__dirname, 'schema.sql')
const schemaSql = fs.readFileSync(schemaPath, 'utf8')
db.exec(schemaSql)

// 增量迁移：早期 bookings 表没有 user_id，新版本必须从登录态写入并按用户过滤。
const bookingCols = db.prepare("PRAGMA table_info(bookings)").all().map((c) => c.name)
if (!bookingCols.includes('user_id')) {
  db.exec("ALTER TABLE bookings ADD COLUMN user_id TEXT DEFAULT ''")
}

console.log(`[db] SQLite connected at ${absPath}`)

module.exports = db
