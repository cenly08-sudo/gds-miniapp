/**
 * 种子数据体检：在「生成之后、上传之前」堵住会导致页面空白的问题
 *
 * 检查项：
 *   1. 必填字段（前端直接消费、缺了会白屏或 undefined）
 *   2. id 唯一且非空（重复 id 会让列表出现重复项、详情跳错）
 *   3. 图片路径是否指向真实存在的静态资源（缺失会裂图）
 *   4. 价格/库存是否为合法数值（NaN 会污染购物车与订单金额）
 *   5. 是否有剩余的违禁词（mock 改过之后忘了重跑 gen 就会漏）
 *
 * 用法：node scripts/check-seed-data.cjs
 */
const fs = require('fs')
const path = require('path')
const esbuild = require('esbuild')

const ROOT = path.resolve(__dirname, '..')
const DATA_FILE = path.resolve(ROOT, 'backend', 'cloudfunctions', 'seedTestData', 'data.json')
const COMPLIANCE = path.resolve(ROOT, 'src', 'utils', 'compliance.js')

let pass = 0
let warn = 0
let fail = 0
const ok = (m) => {
  pass++
  console.log('  ✓ ' + m)
}
const warning = (m) => {
  warn++
  console.log('  ⚠ ' + m)
}
const bad = (m) => {
  fail++
  console.log('  ✗ ' + m)
}

/** 校验规则：字段名 + 类型 */
const RULES = {
  foods: {
    required: {
      id: 'string',
      name: 'string',
      category: 'string',
      price: 'number',
      unit: 'string',
      images: 'array',
    },
    textFields: ['name', 'desc', 'tags'],
  },
  yards: {
    required: {
      id: 'string',
      name: 'string',
      type: 'string',
      cover: 'string',
      images: 'array',
      priceWeek: 'number',
    },
    textFields: ['name', 'desc', 'copy', 'tags'],
  },
  posts: {
    required: {
      id: 'string',
      authorName: 'string',
      title: 'string',
      content: 'string',
      images: 'array',
      createdAt: 'number',
    },
    textFields: ['title', 'content'],
  },
  food_reviews: {
    required: {
      id: 'string',
      foodId: 'string',
      user: 'string',
      rating: 'number',
      content: 'string',
    },
    textFields: ['content'],
  },
}

const typeOf = (v) => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v)

/** 用 esbuild 加载 src/utils/compliance.js 里的敏感词表与判定函数 */
async function loadCompliance() {
  try {
    const res = await esbuild.build({
      entryPoints: [COMPLIANCE],
      bundle: true,
      format: 'cjs',
      write: false,
      platform: 'node',
      logLevel: 'silent',
    })
    const m = { exports: {} }
    new Function('module', 'exports', 'require', res.outputFiles[0].text)(m, m.exports, require)
    return m.exports
  } catch (e) {
    return null
  }
}

;(async () => {
  if (!fs.existsSync(DATA_FILE)) {
    console.error('找不到 data.json，请先运行 node scripts/gen-seed-data.cjs')
    process.exit(1)
  }
  const DATA = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'))
  const meta = DATA._meta || {}
  console.log(`种子数据：${meta.generatedAt || '未知生成时间'}（${meta.source || '未知来源'}）\n`)

  const comp = await loadCompliance()
  // 优先用工程自身的 hitWords（与运行时判定同口径），拿不到再退回原始词表
  const hitWords = comp && comp.hitWords
  const bannedWords = comp && comp.BLOCK_WORDS

  for (const [collection, rule] of Object.entries(RULES)) {
    const list = DATA[collection]
    console.log(`[${collection}] ${list ? list.length : 0} 条`)
    if (!list) {
      warning(`${collection} 缺失，跳过`)
      continue
    }
    if (!list.length) {
      bad(`${collection} 为空 —— 页面会白屏`)
      continue
    }
    ok(`条数 ${list.length}`)

    // 1. 必填字段
    const missing = {}
    for (const row of list) {
      for (const [f, t] of Object.entries(rule.required)) {
        if (row[f] === undefined || row[f] === null || typeOf(row[f]) !== t) {
          missing[f] = (missing[f] || 0) + 1
        }
      }
    }
    const missKeys = Object.keys(missing)
    if (missKeys.length) bad(`缺/错字段：${missKeys.map((k) => `${k}(${missing[k]}条)`).join(' ')}`)
    else ok('必填字段完整')

    // 2. id 唯一
    const ids = list.map((r) => r.id).filter((v) => v !== undefined)
    const dup = ids.filter((v, i) => ids.indexOf(v) !== i)
    if (ids.length !== list.length) bad(`${list.length - ids.length} 条没有 id`)
    else if (dup.length) bad(`重复 id：${[...new Set(dup)].slice(0, 5).join(', ')}`)
    else ok('id 唯一且完整')

    // 3. 图片资源
    const imgs = []
    list.forEach((r) => {
      if (Array.isArray(r.images)) imgs.push(...r.images)
      if (typeof r.cover === 'string' && r.cover) imgs.push(r.cover)
      if (typeof r.avatar === 'string' && r.avatar) imgs.push(r.avatar)
    })
    const missImgs = [...new Set(imgs)].filter((p) => {
      if (!String(p).startsWith('/static/')) return false
      return !fs.existsSync(path.join(ROOT, 'src', p))
    })
    if (missImgs.length) bad(`图片资源缺失：${missImgs.slice(0, 3).join(', ')}${missImgs.length > 3 ? ` 等 ${missImgs.length} 个` : ''}`)
    else ok(`图片路径 ${new Set(imgs).size} 个全部有效`)

    // 4. 数值合法性
    const numBad = list.filter((r) =>
      ['price', 'priceWeek', 'priceMonth', 'sales', 'stock', 'rating'].some(
        (k) => r[k] !== undefined && (typeof r[k] !== 'number' || Number.isNaN(r[k]))
      )
    )
    if (numBad.length) bad(`${numBad.length} 条存在非法数值`)
    else ok('数值字段合法')

    // 5. 合规复检（拿得到工程自身词表时才做）
    const checker = hitWords || bannedWords
    if (checker && rule.textFields) {
      const hits = []
      list.forEach((r) => {
        rule.textFields.forEach((f) => {
          const v = Array.isArray(r[f]) ? r[f].join(' ') : String(r[f] || '')
          if (!v) return
          const found = hitWords ? hitWords(v) : bannedWords.filter((w) => v.includes(w))
          if (found && found.length && hits.length < 5) hits.push(`${r.id}.${f}:${found.join('/')}`)
        })
      })
      if (hits.length) bad(`命中敏感词：${hits.join(' ')}`)
      else ok(`合规复检通过（${Array.isArray(bannedWords) ? bannedWords.length : '?'} 词）`)
    } else if (rule.textFields) {
      warning('未加载到合规词表，跳过复检')
    }
    console.log('')
  }

  console.log(`---- 断言 ${pass + warn + fail} 组：通过 ${pass}，警告 ${warn}，失败 ${fail} ----`)
  if (fail) process.exit(1)
})().catch((e) => {
  console.error('FATAL', e)
  process.exit(1)
})
