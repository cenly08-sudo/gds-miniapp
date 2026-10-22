/**
 * 内容合规过滤（类目一致性 / 功效宣称）
 *
 * 背景：小程序服务类目为「商家自营 > 生鲜/初级食用农产品」，
 * 只能承接未经深加工的农、林、牧、渔产品，不得出现药品、保健、
 * 功效宣称类内容，否则会被平台判定「实际经营内容与类目不符」。
 *
 * 用法：
 *   isCompliant(text)            单条文本是否合规
 *   filterCompliant(list, fields) 过滤数组，fields 指定要检查的字段
 *
 * ⚠️ 本文件是前后端共用的「单一真源」，backend/scripts/audit-mock-tags.cjs
 *    会从这里解析词表做离线审计，请不要把规则挪到别处。
 */

/** 药品 / 药材 / 滋补品类目词：出现即不适配「初级农产品」 */
export const BLOCK_CATEGORY = [
  '药食同源', '中药材', '药材', '饮片', '参茸', '花草茶', '代用茶',
  '药膳', '药酒', '膏方', '药圃', '道地药材', '中药', '药房',
]

/** 功效 / 疗效宣称词：广告法 + 食品宣传双重红线 */
export const BLOCK_EFFICACY = [
  '功效', '疗效', '治疗', '药用', '主治', '适应症', '预防疾病',
  '增强免疫', '提高免疫', '降三高', '降血压', '降血糖', '降血脂',
  '抗癌', '抗衰', '排毒', '补肾', '壮阳', '祛湿', '助眠', '安神',
  '养心', '补血', '补气', '活血', '滋阴', '固本', '调理身体',
  '改善睡眠', '缓解疲劳', '增强体质', '延年益寿',
]

/** 保健 / 养生表述：在初级农产品类目下属超范围宣称 */
export const BLOCK_HEALTH = [
  '保健食品', '保健品', '滋补', '养生', '食养', '食疗', '药补',
]

export const BLOCK_WORDS = [...BLOCK_CATEGORY, ...BLOCK_EFFICACY, ...BLOCK_HEALTH]

/** 误伤白名单：这些词里含阻断词但属于正常生活用语 */
const ALLOW_CONTEXT = ['养生壶', '养生锅', '养生餐盘']

function normalize(text) {
  if (!text) return ''
  let s = String(text)
  for (const ok of ALLOW_CONTEXT) s = s.split(ok).join('')
  return s
}

/** 单条文本是否合规 */
export function isCompliant(text) {
  const s = normalize(text)
  if (!s) return true
  return !BLOCK_WORDS.some((w) => s.includes(w))
}

/**
 * 过滤数组：任一字段命中阻断词即整条剔除
 * @param {Array} list
 * @param {Array<string>} fields 需要检查的字段名，支持 tags 这类数组字段
 */
export function filterCompliant(list, fields = ['name', 'desc', 'content', 'title']) {
  return list.filter((item) => {
    if (!item) return false
    return fields.every((f) => {
      const v = item[f]
      if (v == null) return true
      if (Array.isArray(v)) return v.every((x) => isCompliant(x))
      if (typeof v === 'object') return isCompliant(JSON.stringify(v))
      return isCompliant(v)
    })
  })
}

/** 命中了哪些词（给审计/日志用） */
export function hitWords(text) {
  const s = normalize(text)
  return BLOCK_WORDS.filter((w) => s.includes(w))
}
