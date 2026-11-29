require('dotenv').config({ path: require('path').join(__dirname, '../.env') })
/**
 * 部署 seedTestData + dataQuery 云函数，并触发 seed 灌库 + dataQuery 验证
 * 复用 deploy-tcb-direct 的 SCF 直连签名
 */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const ENV_ID = 'gds-miniapp-d8g2147h6dc3668fe'
const SECRET_ID = process.env.TENCENTCLOUD_SECRETID
const SECRET_KEY = process.env.TENCENTCLOUD_SECRETKEY
if (!SECRET_ID || !SECRET_KEY) throw new Error('缺少 TENCENTCLOUD_SECRETID/SECRETKEY，请在 backend/.env 配置')
const REGION = 'ap-shanghai'
const HOST = 'scf.tencentcloudapi.com'
const VERSION = '2018-04-16'
const SERVICE = 'scf'

function sha256(s) { return crypto.createHash('sha256').update(s).digest('hex') }
function hmac(key, s) { return crypto.createHmac('sha256', key).update(s).digest() }

async function callScf(action, payload) {
  const now = Math.floor(Date.now() / 1000)
  const date = new Date(now * 1000).toISOString().slice(0, 10)
  const body = JSON.stringify(payload)
  const hashedPayload = sha256(body)
  const canonicalHeaders = `content-type:application/json; charset=utf-8\nhost:${HOST}\n`
  const signedHeaders = 'content-type;host'
  const canonicalRequest = `POST\n/\n\n${canonicalHeaders}\n${signedHeaders}\n${hashedPayload}`
  const credentialScope = `${date}/${SERVICE}/tc3_request`
  const stringToSign = `TC3-HMAC-SHA256\n${now}\n${credentialScope}\n${sha256(canonicalRequest)}`
  const secretDate = hmac(`TC3${SECRET_KEY}`, date)
  const secretService = hmac(secretDate, SERVICE)
  const secretSigning = hmac(secretService, 'tc3_request')
  const signature = crypto.createHmac('sha256', secretSigning).update(stringToSign).digest('hex')
  const auth = `TC3-HMAC-SHA256 Credential=${SECRET_ID}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`

  const https = require('https')
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: HOST, path: '/', method: 'POST',
      headers: {
        'Authorization': auth, 'Content-Type': 'application/json; charset=utf-8',
        'Host': HOST, 'X-TC-Action': action, 'X-TC-Timestamp': now,
        'X-TC-Version': VERSION, 'X-TC-Region': REGION,
        'Content-Length': Buffer.byteLength(body),
      },
    }, res => {
      let chunks = ''
      res.on('data', d => chunks += d)
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: JSON.parse(chunks) }) }
        catch (e) { reject(new Error('parse fail: ' + chunks.slice(0, 300))) }
      })
    })
    req.on('error', reject)
    req.write(body); req.end()
  })
}

async function deployFn(fnName) {
  console.log(`\n=== deploy ${fnName} ===`)
  const zipPath = path.join(__dirname, '..', 'dist', 'cloudfunctions', `${fnName}.zip`)
  if (!fs.existsSync(zipPath)) { console.error('  ✗ zip 缺失', zipPath); return false }
  const zipBuf = fs.readFileSync(zipPath)
  const getRes = await callScf('GetFunction', { FunctionName: fnName, Namespace: ENV_ID })
  const err = getRes.data?.Response?.Error
  if (err && (err.Code === 'ResourceNotFound.FunctionName' || err.Code === 'ResourceNotFound.Function')) {
    const createRes = await callScf('CreateFunction', {
      FunctionName: fnName, Namespace: ENV_ID, Runtime: 'Nodejs18.15',
      Handler: 'index.main', Code: { ZipFile: zipBuf.toString('base64') },
      InstallDependency: 'TRUE', MemorySize: 256, Timeout: 30,
      Environment: { Variables: [{ Key: 'GDS_ENV_ID', Value: ENV_ID }] },
      Description: `gds ${fnName}`, Role: 'TCB_QcsRole', Stamp: 'MINI_QCBASE',
    })
    if (createRes.data?.Response?.Error) { console.error('  create fail', JSON.stringify(createRes.data.Response.Error)); return false }
    console.log('  ✓ created')
  } else if (getRes.data?.Response?.FunctionName) {
    const upd = await callScf('UpdateFunctionCode', {
      FunctionName: fnName, Namespace: ENV_ID,
      ZipFile: zipBuf.toString('base64'), InstallDependency: 'TRUE',
    })
    if (upd.data?.Response?.Error) { console.error('  update fail', JSON.stringify(upd.data.Response.Error)); return false }
    console.log('  ✓ updated')
  } else if (err) {
    console.error('  ✗', JSON.stringify(err)); return false
  }
  return true
}

async function invokeFn(fnName, event = {}) {
  const res = await callScf('InvokeFunction', {
    FunctionName: fnName, Namespace: ENV_ID,
    ClientContext: JSON.stringify(event),
    InvocationType: 'RequestResponse', LogType: 'Tail',
  })
  const r = res.data?.Response
  if (r?.Error) return { error: r.Error }
  let result = null
  if (r?.Result?.RetMsg) {
    try { result = JSON.parse(r.Result.RetMsg) } catch (e) { result = r.Result.RetMsg }
  }
  return result
}

async function main() {
  for (const fn of ['seedTestData', 'dataQuery']) {
    const ok = await deployFn(fn)
    if (!ok) { console.error('部署失败，中止'); process.exit(1) }
    await new Promise(r => setTimeout(r, 1500))
  }
  console.log('\n=== 触发 seedTestData 灌库 ===')
  const seed = await invokeFn('seedTestData', {})
  console.log(JSON.stringify(seed, null, 2))

  console.log('\n=== dataQuery 验证 ===')
  for (const col of ['foods', 'yards', 'posts']) {
    const q = await invokeFn('dataQuery', { collection: col, limit: 100 })
    console.log(`  ${col}: total=${q?.total} sample=${q?.list?.[0]?.name || q?.list?.[0]?.title || '-'}`)
  }
}
main().catch(e => { console.error('Fatal', e); process.exit(1) })
