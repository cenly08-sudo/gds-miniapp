// ESM 语法自查（沙箱兼容版）：抽取 .vue 的 script 块写入临时 .mjs，
// 用动态 import 触发解析 —— SyntaxError 视为失败；模块解析/运行错误（@/ 别名等）视为通过。
const fs = require('fs')
const path = require('path')
const { pathToFileURL } = require('url')

const OUT = path.join(process.env.TEMP || '/tmp', 'vuecheck-esm')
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

async function main() {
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
      await import(pathToFileURL(tmp).href + '?t=' + Date.now())
      console.log('OK   ' + rel)
    } catch (e) {
      if (e instanceof SyntaxError) {
        fail++
        console.log('FAIL ' + rel)
        console.log('  ' + String(e.message).split('\n').slice(0, 5).join('\n  '))
      } else {
        // 解析通过，只是 @/ 别名或依赖无法在本进程解析 —— 视为语法 OK
        console.log('OK   ' + rel + '  (parse-only)')
      }
    }
  }
  console.log('---- 共 ' + files.length + ' 个 .vue，脚本块语法失败 ' + fail + ' 个 ----')
  process.exit(fail ? 1 : 0)
}

main()
