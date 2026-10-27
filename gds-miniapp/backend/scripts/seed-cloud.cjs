/**
 * 一键灌满云库：生成种子 → 打包 → 部署 → 触发写入
 *
 *   node backend/scripts/seed-cloud.cjs              生成并全量覆盖灌入
 *   node backend/scripts/seed-cloud.cjs --no-gen     跳过生成，用现有 data.json
 *   node backend/scripts/seed-cloud.cjs --no-force   幂等模式（集合非空则跳过）
 *   node backend/scripts/seed-cloud.cjs --only=foods 只灌指定集合
 *
 * ⚠️ 默认 force=true：先清后灌，保证云库与本地口径完全一致。
 *    集合里若有用户真实产生的数据（订单/收藏/预定），请用 --only 精确指定，
 *    别对这些私有集合用 force。
 *
 * ⚠️ 全程不触碰支付相关云函数（orderPay / payNotify），不做任何真实支付测试。
 */
const path = require('path')
const { spawnSync } = require('child_process')
const { invokeFn, setFnTimeout, ENV_ID } = require('./cloud-scf.cjs')

const BACKEND = path.join(__dirname, '..')
const MINIAPP = path.join(BACKEND, '..')
const FN = 'seedTestData'

const argv = process.argv.slice(2)
const has = (k) => argv.includes(`--${k}`)
const val = (k, d) => {
  const hit = argv.find((a) => a.startsWith(`--${k}=`))
  return hit ? hit.slice(k.length + 3) : d
}

function run(cmd, args, cwd, label) {
  console.log(`\n▶ ${label}`)
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: false, env: { ...process.env, HTTP_PROXY: '', HTTPS_PROXY: '', http_proxy: '', https_proxy: '' } })
  if (r.status !== 0) {
    console.error(`✗ ${label} 失败（exit ${r.status}）`)
    process.exit(r.status || 1)
  }
}

;(async () => {
  console.log(`目标云环境：${ENV_ID}`)

  // 1. 生成 data.json
  if (!has('no-gen')) {
    const genArgs = [path.join(MINIAPP, 'scripts', 'gen-seed-data.cjs')]
    const only = val('only', '')
    if (only) genArgs.push(`--only=${only}`)
    run(process.execPath, genArgs, MINIAPP, '生成种子数据')
  } else {
    console.log('\n⏭ 跳过生成（--no-gen）')
  }

  // 2. 打包
  const python = process.platform === 'win32' ? 'python' : 'python3'
  run(python, [path.join(BACKEND, 'scripts', 'pack-cf.py')], BACKEND, '打包云函数 zip')

  // 3. 部署 seedTestData
  run(process.execPath, [path.join(BACKEND, 'scripts', 'deploy-tcb-direct.js'), FN], BACKEND, `部署 ${FN}`)

  // 4. 放宽超时（批量写需要更长窗口）
  //    ⚠️ 刚 UpdateFunctionCode 完函数处于 Updating 状态，改配置会被拒，需要重试
  let t = { ok: false, error: '未尝试' }
  for (let i = 0; i < 6; i++) {
    t = await setFnTimeout(FN, 60)
    if (t.ok) break
    await new Promise((r) => setTimeout(r, 4000))
  }
  console.log(t.ok ? '  Timeout → 60s' : `  ⚠️ 超时设置失败：${t.error}（旧值可能偏小，force 全量灌可能超时）`)

  // 5. 触发写入
  const force = !has('no-force')
  const payload = { force }
  const only = val('only', '')
  if (only) payload.only = only
  const startedAt = Date.now()
  console.log(`\n▶ 触发写入 ${FN} ${JSON.stringify(payload)}`)
  const res = await invokeFn(FN, payload)
  const cost = Date.now() - startedAt
  if (!res.ok) {
    console.error('✗ 调用失败：', res.error)
    if (res.raw) console.error(String(res.raw).slice(0, 1200))
    process.exit(1)
  }

  const r = res.result || {}
  if (r.ok === false) {
    console.error('✗ 云函数返回失败：', r.message)
    process.exit(1)
  }

  console.log('\n灌库结果：')
  ;(r.results || []).forEach((x) => {
    if (x.skipped) {
      console.log(`  ${x.name.padEnd(14)} 跳过（已有 ${x.existing} 条）—— 加 --force 覆盖`)
    } else {
      const mode = x.batched ? '批量' : '逐条'
      console.log(
        `  ${x.name.padEnd(14)} 新写入 ${String(x.added).padStart(4)} 条（先清 ${x.cleared}）→ 现有 ${x.total}  [${mode}]`
      )
    }
  })
  console.log(`\n✓ 合计写入 ${r.totalAdded} 条，端到端耗时 ${(cost / 1000).toFixed(1)}s（含网络往返）`)
  if (r.meta && r.meta.generatedAt) console.log(`  数据来源：${r.meta.source} @ ${r.meta.generatedAt}`)
})().catch((e) => {
  console.error('Fatal', e)
  process.exit(1)
})
