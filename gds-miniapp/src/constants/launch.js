/**
 * 首期上架范围控制
 *
 * 背景：不强求一次上齐 107 种。首期只上 18 种「不卡备案、认知度高」的品种，
 *      跑通后再按批次放开。详见 docs/首期上架选品清单.md。
 *
 * 用法：
 *   LAUNCH_ONLY = true  → 只上架白名单内的品种（非「初级农产品」类目不受限）
 *   LAUNCH_ONLY = false → 恢复全量（仍需过 filterCompliant 合规过滤）
 */

/** 是否只上架首期白名单 */
export const LAUNCH_ONLY = true

/**
 * 首期白名单（国家 87 种食药物质目录内、非试点、厨房认知度高的品种）
 * ⚠️ 增删品种请同步更新 docs/首期上架选品清单.md
 */
export const LAUNCH_FOOD_IDS = [
  // —— 汤料食材 ——
  'f5005', // 宁夏中宁枸杞（头茬特级）
  'f5006', // 新疆若羌灰枣
  'f5009', // 广西桂圆肉（无核）
  'f5008', // 亳州贡菊
  'f4150', // 莲子
  'f4170', // 薏苡仁
  'f4174', // 山楂
  'f5007', // 新会陈皮（三年陈）
  'f5011', // 亳州黑芝麻（熟）
  'f5012', // 亳州桑葚干
  'f5004', // 亳州芡实（鸡头米）
  'f5003', // 亳州茯苓丁
  // —— 花草茶 ——
  'f4131', // 金银花
  'f4177', // 亳州粉葛
  'f4129', // 罗汉果
  // —— 调味料（最像普通食品，过审压舱石）——
  'f4134', // 生姜
  'f4123', // 亳州花椒
  'f4104', // 亳州小茴香
]

/** 受限类目：只有这个类目走首期白名单，其余（共港/生鲜/杂粮）照常上架 */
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
