// 读取测试问题收集表并格式化输出
const fs = require('fs')
const path = require('path')

const raw = fs.readFileSync(path.join(__dirname, '..', 'tmp', 'ss.json'), 'utf-8')
const j = JSON.parse(raw)

function rowsOf(v) {
  if (typeof v === 'string') return JSON.parse(v).rows
  if (v && Array.isArray(v.rows)) return v.rows
  return []
}

let n = 0
;(j.values || []).forEach((v, i) => {
  const rows = rowsOf(v)
  console.log(`--- SQL #${i + 1}  记录数: ${rows.length} ---\n`)
  rows.forEach((r, k) => {
    n++
    console.log(`===== ${k + 1} =====`)
    Object.entries(r).forEach(([key, val]) => {
      if (val === null || val === undefined || val === '') return
      if (Array.isArray(val)) {
        if (!val.length) return
        console.log(`${key}: ${JSON.stringify(val)}`)
      } else {
        console.log(`${key}: ${val}`)
      }
    })
    console.log('')
  })
})
console.log('合计 ' + n + ' 条')
