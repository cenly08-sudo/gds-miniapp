/**
 * 从前端 mock（ESM）生成 seed 测试资料 JSON（cjs 安全转换）
 * 用 esbuild 把 src/mock/{foods,yards,posts}.js 转 cjs 后读取，
 * 去掉 liked 等用户态字段，落到 backend/cloudfunctions/seedTestData/data.json
 */
const fs = require('fs')
const path = require('path')
const esbuild = require('esbuild')

const ROOT = path.resolve(__dirname, '..') // gds-miniapp
const OUT = path.resolve(ROOT, 'backend', 'cloudfunctions', 'seedTestData', 'data.json')

async function loadMock(file) {
  const fp = path.resolve(ROOT, 'src', 'mock', file)
  const res = await esbuild.build({
    entryPoints: [fp],
    bundle: true,
    format: 'cjs',
    write: false,
    platform: 'node',
    logLevel: 'silent',
  })
  const code = res.outputFiles[0].text
  const m = { exports: {} }
  new Function('module', 'exports', 'require', code)(m, m.exports, require)
  return m.exports.default || m.exports
}

;(async () => {
  const foods = await loadMock('foods.js')
  const yards = await loadMock('yards.js')
  const posts = await loadMock('posts.js')

  const clean = (arr) =>
    (arr || []).map((r) => {
      const c = { ...r }
      delete c.liked // 用户态，不入库
      if (c._id) delete c._id
      return c
    })

  const out = { foods: clean(foods), yards: clean(yards), posts: clean(posts) }
  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2))
  console.log(`OK foods=${out.foods.length} yards=${out.yards.length} posts=${out.posts.length} -> ${OUT}`)
})().catch((e) => {
  console.error('FATAL', e)
  process.exit(1)
})
