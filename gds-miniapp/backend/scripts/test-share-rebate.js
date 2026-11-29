require('dotenv').config({ path: require('path').join(__dirname, '../.env') })
/**
 * 端到端测试：processShareRebate 真触发 + 验证钱包入账
 *
 * 步骤：
 * 1. 在云数据库 users 表插入：邀请人（u_test_inviter）+ 被邀请人（u_test_invitee）
 * 2. 在云数据库 orders 表插入：一条已支付订单（含 inviter_id + share_rebate_amount）
 * 3. 通过 cloudbase CLI invoke processShareRebate
 * 4. 验证：wallet_ledger 表 + users.wallet_pending + wallet_total 都更新了
 */
const { execSync } = require('child_process')
const crypto = require('crypto')
const https = require('https')

const ENV_ID = 'gds-miniapp-d8g2147h6dc3668fe'
const TCB_DB_HOST = 'tcb.tencentcloudapi.com'
const SCF_HOST = 'scf.tencentcloudapi.com'
const SECRET_ID = process.env.TENCENTCLOUD_SECRETID
const SECRET_KEY = process.env.TENCENTCLOUD_SECRETKEY
if (!SECRET_ID || !SECRET_KEY) throw new Error('缺少 TENCENTCLOUD_SECRETID/SECRETKEY，请在 backend/.env 配置')
const REGION = 'ap-shanghai'

const sha256 = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex')
const hmac = (k, s) => crypto.createHmac('sha256', k).update(s, 'utf8').digest()

async function callTcb(action, payload) {
  return callHttp(TCB_DB_HOST, 'tcb', '2019-09-24', action, payload)
}

async function callScf(action, payload) {
  return callHttp(SCF_HOST, 'scf', '2018-04-16', action, payload)
}

async function callHttp(host, service, version, action, payload) {
  const now = Math.floor(Date.now() / 1000)
  const date = new Date(now * 1000).toISOString().slice(0, 10)
  const body = JSON.stringify(payload)
  const h = sha256(body)
  const cr = `POST\n/\n\ncontent-type:application/json; charset=utf-8\nhost:${host}\n\ncontent-type;host\n${h}`
  const cs = `${date}/${service}/tc3_request`
  const ss = `TC3-HMAC-SHA256\n${now}\n${cs}\n${sha256(cr)}`
  const kd = hmac(`TC3${SECRET_KEY}`, date)
  const ks = hmac(kd, service)
  const kf = hmac(ks, 'tc3_request')
  const sig = crypto.createHmac('sha256', kf).update(ss, 'utf8').digest('hex')
  const auth = `TC3-HMAC-SHA256 Credential=${SECRET_ID}/${cs}, SignedHeaders=content-type;host, Signature=${sig}`

  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: host, path: '/', method: 'POST',
      headers: {
        'Authorization': auth,
        'Content-Type': 'application/json; charset=utf-8',
        'Host': host,
        'X-TC-Action': action,
        'X-TC-Timestamp': String(now),
        'X-TC-Version': version,
        'X-TC-Region': REGION,
        'Content-Length': Buffer.byteLength(body),
      },
    }, res => {
      let c = ''
      res.on('data', d => c += d)
      res.on('end', () => {
        try {
          const j = JSON.parse(c)
          resolve({ status: res.statusCode, data: j.Response || j, raw: c })
        } catch (e) { reject(new Error('parse fail: ' + c.slice(0, 200))) }
      })
    })
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

async function main() {
  const now = Date.now()
  const inviterId = 'u_test_inviter_001'
  const inviteeId = 'u_test_invitee_001'
  const orderId = `o_test_${now}`
  const orderNo = `GD${now}`
  const shareRebateAmount = 384  // 12800 × 10% × 30% = 384

  console.log('=== 准备测试数据 ===\n')

  // 1. 邀请人
  console.log(`1. 创建邀请人 ${inviterId}...`)
  const inviterRes = await callTcb('CreateCollectionItem', {
    EnvId: ENV_ID,
    CollectionName: 'users',
    DataItem: JSON.stringify({
      _id: inviterId,
      openid: 'test_openid_inviter',
      nickname: '测试邀请人',
      role: 'member',
      invite_code: 'GD-TEST01',
      wallet_pending: 0,
      wallet_total: 0,
      created_at: now,
      updated_at: now,
    }),
  })
  console.log(`   状态: ${inviterRes.status}`, JSON.stringify(inviterRes.data).slice(0, 200))
  if (inviterRes.data?.Error?.Code === 'ResourceNotFound.Collection') {
    console.log('   users collection 不存在，尝试创建...')
    // 先尝试创建 collection
  }

  // 2. 被邀请人
  console.log(`2. 创建被邀请人 ${inviteeId}...`)
  await callTcb('CreateCollectionItem', {
    EnvId: ENV_ID,
    CollectionName: 'users',
    DataItem: JSON.stringify({
      _id: inviteeId,
      openid: 'test_openid_invitee',
      nickname: '测试被邀请人',
      role: 'member',
      inviter_id: inviterId,
      invite_code: 'GD-TEST02',
      wallet_pending: 0,
      wallet_total: 0,
      created_at: now,
      updated_at: now,
    }),
  })

  // 3. 订单（已支付，含 inviter_id + share_rebate_amount）
  console.log(`3. 创建订单 ${orderId} (¥12800, 分享奖励 ${shareRebateAmount})...`)
  const orderRes = await callTcb('CreateCollectionItem', {
    EnvId: ENV_ID,
    CollectionName: 'orders',
    DataItem: JSON.stringify({
      _id: orderId,
      order_no: orderNo,
      user_id: inviteeId,
      goods_id: 'f3001',
      goods_name: '测试商品',
      amount: 12800,
      status: 'paid',
      paid_at: now,
      inviter_id: inviterId,
      share_rebate_rate: 10,
      share_rebate_amount: shareRebateAmount,
      created_at: now,
      updated_at: now,
    }),
  })
  console.log(`   状态: ${orderRes.status}`, JSON.stringify(orderRes.data).slice(0, 200))

  console.log('\n=== 触发 processShareRebate ===\n')

  // 4. 调用云函数（用 cloudbase CLI 的 Invoke 走 SCF）
  // 但 Invoke 走不了 Event 函数，需要用 HTTP 触发
  // 我们用 SCF 的 Invoke API 直接调
  console.log(`4. Invoke processShareRebate(orderId=${orderId})...`)
  const invokeRes = await callScf('Invoke', {
    FunctionName: 'processShareRebate',
    Namespace: ENV_ID,
    Payload: JSON.stringify({ orderId }),
    ClientContext: '',
    InvocationType: 'Event',  // 异步触发
  })
  console.log(`   状态: ${invokeRes.status}`, JSON.stringify(invokeRes.data).slice(0, 300))

  console.log('\n=== 等待云函数执行 ===')
  await new Promise(r => setTimeout(r, 5000))

  console.log('\n=== 验证钱包入账 ===\n')

  // 5. 查邀请人钱包
  console.log(`5. 查邀请人 ${inviterId}...`)
  const userRes = await callTcb('DescribeOneItem', {
    EnvId: ENV_ID,
    CollectionName: 'users',
    DocumentId: inviterId,
  })
  console.log(`   状态: ${userRes.status}`)
  console.log(`   数据: ${JSON.stringify(userRes.data, null, 2)}`)

  // 6. 查 wallet_ledger
  console.log(`\n6. 查 wallet_ledger...`)
  const ledgerRes = await callTcb('DescribeCollectionItems', {
    EnvId: ENV_ID,
    CollectionName: 'wallet_ledger',
    Limit: 5,
    Filters: JSON.stringify([{ op: 'eq', field: 'user_id', value: inviterId }]),
  })
  console.log(`   状态: ${ledgerRes.status}`)
  console.log(`   数据: ${JSON.stringify(ledgerRes.data, null, 2).slice(0, 600)}`)

  console.log('\n=== 跑完 ===')
}

main().catch(e => {
  console.error('Fatal:', e)
  process.exit(1)
})
