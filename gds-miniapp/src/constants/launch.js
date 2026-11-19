/**
 * 首期上架范围控制
 *
 * 背景：不强求一次上齐 107 种。预览版只上 20 个「合规风险低、适合预包装销售」的品种，
 *      跑通后再按批次放开。详见 docs/首期上架选品清单.md。
 *
 * 用法：
 *   LAUNCH_ONLY = true  → 只上架白名单内的品种（非「初级农产品」类目不受限）
 *   LAUNCH_ONLY = false → 恢复全量（仍需过 filterCompliant 合规过滤）
 */

/** 是否只上架预览版白名单 */
export const LAUNCH_ONLY = true

/**
 * 预览版白名单（优先选择普通预包装食品属性明确、名称和文案不带功效宣称的品种）
 * ⚠️ 增删品种请同步更新 docs/首期上架选品清单.md
 */
export const LAUNCH_FOOD_IDS = [
  // —— 预包装粮油 / 初级农产品（普通食品属性最明确）——
  'f5005', // 宁夏中宁枸杞（头茬特级）
  'f5006', // 新疆若羌灰枣
  'f5009', // 广西桂圆肉（无核）
  'f4150', // 莲子
  'f4170', // 薏苡仁
  'f4174', // 山楂
  'f5007', // 新会陈皮（三年陈）
  'f5011', // 亳州黑芝麻（熟）
  'f5012', // 亳州桑葚干
  'f5004', // 亳州芡实（鸡头米）
  'f5003', // 亳州茯苓丁
  // —— 茶饮 / 调味料（仅保留名称和用途均不带功效宣称的品种）——
  'f5008', // 亳州贡菊
  'f4131', // 金银花
  'f4177', // 亳州粉葛
  'f4129', // 罗汉果
  'f4134', // 生姜
  'f4123', // 亳州花椒
  'f4104', // 亳州小茴香
  'f4194', // 蜂蜜
  'f4128', // 大枣
]

/** 受限类目：只有这个类目走预览版白名单，其余（共港/生鲜/杂粮）照常上架 */
const SCOPED_CATEGORY = 'yaoshi'

/**
 * 判断某商品是否在首期上架范围内
 * @param {object} food
 * @returns {boolean}
 */
export function inLaunchScope(food) {
  if (!LAUNCH_ONLY || !LAUNCH_FOOD_IDS.length) return true
  if (!food) return false
  // 非受限类目（共港蔬菜 / 时令生鲜 / 五谷杂粮）不受白名单限制
  if (food.category !== SCOPED_CATEGORY) return true
  return LAUNCH_FOOD_IDS.includes(food.id)
}
