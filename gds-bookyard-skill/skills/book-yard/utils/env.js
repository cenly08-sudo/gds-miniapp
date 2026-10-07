// skills/book-yard/utils/env.js

// ⚠️ 部署前必须替换：微信云开发环境 ID
const ENV_ID = 'REPLACE_WITH_YOUR_ENV_ID'

let inited = false

function initCloud() {
  if (inited) return
  wx.cloud.init({ env: ENV_ID, traceUser: true })
  inited = true
}

module.exports = { initCloud, ENV_ID }
