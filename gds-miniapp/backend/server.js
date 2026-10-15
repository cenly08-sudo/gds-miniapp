/**
 * 耕读社小程序后端 P0 入口
 * 启动：node server.js（开发：npm run dev 用 nodemon）
 *
 * 端口：3000
 * CORS：开发 * ，生产请收紧
 *
 * 路由前缀：
 *  /users/*      用户/登录/邀请
 *  /orders/*     订单 CRUD + 支付/取消/确认收货
 *  /wallet/*     钱包流水
 *  /admin/*      admin 独享
 *  /mgmt/*       后台（admin 独享 + 部分 owner）
 *  /upload/*     COS 直传凭证签发（文件不走本服务，只签凭证）
 */
require('dotenv').config()
const express = require('express')
const cors = require('cors')
const path = require('path')

const PORT = Number(process.env.PORT || 3000)
const app = express()

// 中间件
app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }))
app.use(express.json({ limit: '1mb' }))

// 路由
// 注意：/api/health 必须先注册，否则会被 admin router 的 fall-through 中间件误吃
app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: Date.now(), version: '0.1.0-p0' })
})

app.use('/api', require('./routes/users'))      // /api/users/login /api/users/me
app.use('/api', require('./routes/orders'))     // /api/orders ...
app.use('/api', require('./routes/posts'))      // /api/posts ...
app.use('/api', require('./routes/foods'))      // /api/foods ...
app.use('/api', require('./routes/yards'))      // /api/yards ...
app.use('/api', require('./routes/bookings'))   // /api/bookings ...
app.use('/api', require('./routes/admin'))      // /api/admin/* /api/mgmt/*
app.use('/api', require('./routes/upload'))     // /api/upload/config /api/upload/policy（COS 直传凭证）

// 404
app.use((req, res) => {
  res.status(404).json({ code: 404, message: `Not Found: ${req.method} ${req.url}` })
})

// 错误处理
app.use((err, req, res, next) => {
  console.error('[err]', err)
  res.status(500).json({ code: 500, message: err.message || 'Internal Error' })
})

app.listen(PORT, () => {
  console.log(`[gds-backend] listening at http://localhost:${PORT}`)
  console.log(`[gds-backend] routes: /api/users /api/orders /api/wallet /api/admin /api/mgmt /api/upload`)

  // COS 配置自检：缺配置时启动就提醒，别等用户上传时才报 503
  const { isConfigured, readConfig } = require('./utils/cos-sign')
  if (isConfigured()) {
    const c = readConfig()
    console.log(`[gds-backend] COS 已配置: ${c.bucket} @ ${c.region}${c.cdnDomain ? ' (CDN: ' + c.cdnDomain + ')' : ''}`)
  } else {
    console.warn('[gds-backend] ⚠ COS 未配置 —— /api/upload/policy 将返回 503。')
    console.warn('[gds-backend]   在 backend/.env 补 COS_SECRET_ID / COS_SECRET_KEY / COS_BUCKET / COS_REGION 即可启用直传。')
  }
})
