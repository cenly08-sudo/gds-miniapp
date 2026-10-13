const fs = require('fs')
const path = require('path')
const cp = require('child_process')
const NODE = process.env.CHECK_NODE || process.execPath
const OUT = path.join(process.env.TEMP || '/tmp', 'vuecheck')

if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true })

function walk(d, out = []) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f)
    const s = fs.statSync(p)
    if (s.isDirectory()) walk(p, out)
    else if (f.endsWith('.vue')) out.push(p)
  }
  return out
}

const files = walk(path.join(process.cwd(), 'src'))
let fail = 0
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8')
  const m = src.match(/<script[^>]*>([\s\S]*?)<\/script>/)
  const rel = path.relative(process.cwd(), f).replace(/\\/g, '/')
  if (!m) {
    console.log('SKIP(no script) ' + rel)
    continue
  }
  const tmp = path.join(OUT, rel.split('/').join('__') + '.mjs')
  fs.writeFileSync(tmp, m[1])
  try {
    cp.execFileSync(NODE, ['--check', tmp], { stdio: 'pipe' })
    console.log('OK   ' + rel)
  } catch (e) {
    fail++
    console.log('FAIL ' + rel)
    console.log(String(e.stderr).split('\n').slice(0, 8).join('\n'))
  }
}
console.log('---- 共 ' + files.length + ' 个 .vue，脚本块失败 ' + fail + ' 个 ----')
process.exit(fail ? 1 : 0)
