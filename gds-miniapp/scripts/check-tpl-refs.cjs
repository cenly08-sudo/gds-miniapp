/**
 * 模板引用静态检查（白屏类 Bug 防线）
 *
 * 背景：check-vue-esm.cjs 只验证 <script setup> 块能否被解析，
 *      抓不到「模板里用了某个变量，但 script 里根本没定义」的情况。
 *      这类问题编译不报错，运行期整个 setup 抛 ReferenceError → 页面白屏。
 *      实测踩过两次：① 漏 import onShareTimeline；
 *      ② 本项目 mgmt-goods.vue 模板用了 isAdmin 但 script 里没定义。
 *
 * 做法：从模板里抽出所有表达式的根标识符，逐一核对是否在 script 中声明，
 *      或属于小程序/uni-app 的内置白名单。
 *
 * 用法：node scripts/check-tpl-refs.cjs [目录]
 */

const fs = require('fs')
const path = require('path')

const ROOT = process.argv[2] || path.join(__dirname, '..', 'src')

/** 模板/表达式里可以直接用、不需要在 setup 里声明的标识符 */
const GLOBAL_OK = new Set([
  // JS 内置
  'true', 'false', 'null', 'undefined', 'NaN', 'Infinity',
  'Math', 'Date', 'JSON', 'String', 'Number', 'Boolean', 'Array', 'Object',
  'Promise', 'Set', 'Map', 'RegExp', 'Error', 'console', 'parseInt', 'parseFloat', 'isNaN',
  // 模板语法关键字
  'item', 'index', 'key', 'in', 'of',
])

/** 走到过程中的中间结果，不影响判断 */
const NOISE = new Set(['...'])

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git'].includes(e.name)) continue
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (e.name.endsWith('.vue')) out.push(p)
  }
  return out
}

/** 取 <template> 块内容 */
function templateBlock(src) {
  const m = src.match(/<template[^>]*>([\s\S]*?)<\/template\s*>/)
  return m ? m[1] : ''
}

/** 取 <script setup> 块内容 */
function setupBlock(src) {
  const m = src.match(/<script[^>]*\bsetup\b[^>]*>([\s\S]*?)<\/script\s*>/)
  return m ? m[1] : ''
}

/** 收集模板里的表达式文本 */
function collectExprs(tpl) {
  const exprs = []
  // 指令值： v-if / v-else-if / v-for / v-show / :prop / @event
  for (const m of tpl.matchAll(/\s(?::|v-bind:|@|v-on:|v-if=|v-else-if=|v-for=|v-show=|v-model=)("([^"]*)"|'([^']*)')/g)) {
    exprs.push(m[2] !== undefined ? m[2] : m[3])
  }
  // 单独处理不带引号的情况极少见，跳过
  // 插值 {{ }}
  for (const m of tpl.matchAll(/\{\{([\s\S]*?)\}\}/g)) exprs.push(m[1])
  return exprs.filter(Boolean)
}

/**
 * 从表达式里取「根标识符」
 * 只取出现在「值位置」的标识符，跳过属性名、方法名、字符串内容。
 */
function rootIdents(expr) {
  // 去掉字符串字面量与模板串内容，避免把文案里的词当变量
  const cleaned = expr
    .replace(/'[^']*'/g, "''")
    .replace(/"[^"]*"/g, '""')
    .replace(/`[^`]*`/g, '``')

  // 箭头函数 / 普通函数的形参属于局部作用域，单独收集后跳过
  const locals = new Set()
  const collectParams = (params) => {
    params
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean)
      .forEach((p) => {
        // 去掉解构默认值残留，只留纯标识符
        const m = p.match(/^[A-Za-z_$][\w$]*$/)
        if (m) locals.add(m[0])
      })
    return ''
  }
  cleaned.replace(/\(([^()]*)\)\s*=>/g, (_, params) => collectParams(params))
  cleaned.replace(/\bfunction\s*\(([^()]*)\)/g, (_, params) => collectParams(params))

  const idents = []
  // 标识符模式（不含中文字符，因为 Vue 表达式变量不会是中文）
  const re = /[A-Za-z_$][\w$]*/g
  let prev = ''
  for (const m of cleaned.matchAll(re)) {
    const name = m[0]
    const before = cleaned.slice(Math.max(0, m.index - 1), m.index)
    const after = cleaned.slice(m.index + name.length, m.index + name.length + 1)
    // 跳过成员访问的属性名： obj.name / ?.name
    if (before === '.' || before === '?' || prev === '.') { prev = before; continue }
    // 跳过对象字面量的 key： { name: xxx }
    if (after === ':') { prev = before; continue }
    if (locals.has(name)) { prev = before; continue }
    idents.push(name)
    prev = before
  }
  return idents
}

/** script 里声明过的顶层标识符 */
function declaredInSetup(code) {
  const names = new Set()
  const patterns = [
    /\bconst\s+([A-Za-z_$][\w$]*)/g,
    /\blet\s+([A-Za-z_$][\w$]*)/g,
    /\bvar\s+([A-Za-z_$][\w$]*)/g,
    /\bfunction\s+([A-Za-z_$][\w$]*)/g,
    /\basync\s+function\s+([A-Za-z_$][\w$]*)/g,
    /\bclass\s+([A-Za-z_$][\w$]*)/g,
  ]
  patterns.forEach((re) => {
    for (const m of code.matchAll(re)) names.add(m[1])
  })
  // import 具名 / 默认 / 命名空间
  for (const m of code.matchAll(/import\s+([^'"]+?)\s+from\s+['"][^'"]+['"]/g)) {
    const clause = m[1]
    clause.replace(/\{([^}]*)\}/g, (_, inner) => {
      inner.split(',').forEach((p) => {
        const n = p.split(/\s+as\s+/).pop().trim()
        if (n) names.add(n)
      })
      return ''
    })
    clause.replace(/\{[^}]*\}/g, '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((p) => {
        if (p.startsWith('*')) {
          const n = p.split(/\s+as\s+/).pop().replace('*', '').trim()
          if (n) names.add(n)
        } else if (!p.includes('{')) {
          names.add(p.split(/\s+as\s+/).pop().trim())
        }
      })
  }
  // defineProps：选项式 defineProps({ foo: {...} }) 取 key
  for (const m of code.matchAll(/defineProps\s*\(\s*\{([\s\S]*?)\}\s*\)/g)) {
    // 取每行的顶层 key（粗粒度：匹配 行首缩进 + 标识符 + 冒号/括号）
    for (const km of m[1].matchAll(/^\s{2,}([A-Za-z_$][\w$]*)\s*[:?(]/gm)) names.add(km[1])
  }
  // defineProps<{ foo: string }>()：TS 泛型形式
  for (const m of code.matchAll(/defineProps\s*<\s*\{([\s\S]*?)\}\s*>/g)) {
    for (const km of m[1].matchAll(/([A-Za-z_$][\w$]*)\s*[?]?\s*:/g)) names.add(km[1])
  }
  // defineModel / defineEmits 的模型名
  for (const m of code.matchAll(/defineModel\s*\(\s*'([^']+)'/g)) names.add(m[1])
  for (const m of code.matchAll(/defineModel\s*<\s*[^>]+>\s*\(\s*'([^']+)'/g)) names.add(m[1])

  // 解构声明 const { a, b } = ...
  for (const m of code.matchAll(/(?:const|let|var)\s*\{([^}]*)\}/g)) {
    m[1].split(',').forEach((p) => {
      const n = p.split(':').pop().split('=')[0].trim()
      if (n) names.add(n)
    })
  }
  return names
}

/** v-for="(x, i) in list" 里的循环变量也算已声明 */
function loopVars(tpl) {
  const names = new Set()
  for (const m of tpl.matchAll(/v-for\s*=\s*"([^"]+)"/g)) {
    const head = m[1].split(/\s+in\s+/)[0].replace(/[()]/g, '')
    head.split(',').forEach((p) => {
      const n = p.trim()
      if (n && /^[A-Za-z_$][\w$]*$/.test(n)) names.add(n)
    })
  }
  return names
}

let checked = 0
let problems = 0
const report = []

for (const file of walk(ROOT)) {
  const src = fs.readFileSync(file, 'utf8')
  const tpl = templateBlock(src)
  const setup = setupBlock(src)
  if (!tpl.trim()) continue
  // 非 <script setup> 的页面走 options API，本检查不适用
  if (!/<script[^>]*\bsetup\b/.test(src)) continue

  checked++
  const declared = declaredInSetup(setup)
  loopVars(tpl).forEach((n) => declared.add(n))

  const seen = new Set()
  const missing = []
  for (const expr of collectExprs(tpl)) {
    for (const name of rootIdents(expr)) {
      if (GLOBAL_OK.has(name) || NOISE.has(name)) continue
      // $ 开头视为 app.config.globalProperties 上挂的全局属性（如 $fmt），
      // 这类不在 setup 里声明，误报成本高，直接放行
      if (name.startsWith('$')) continue
      if (declared.has(name)) continue
      if (seen.has(name)) continue
      seen.add(name)
      missing.push(name)
    }
  }
  if (missing.length) {
    problems++
    report.push(`✗ ${path.relative(process.cwd(), file)}\n    模板引用但未声明：${missing.join(', ')}`)
  }
}

console.log(`\n---- 检查 ${checked} 个 <script setup> 页面，可疑引用 ${problems} 个 ----\n`)
report.forEach((r) => console.log(r))
if (!problems) console.log('✓ 未发现「模板用了但 script 没定义」的引用\n')

process.exit(0)
