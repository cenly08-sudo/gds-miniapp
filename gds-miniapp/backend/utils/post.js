/**
 * 帖子行 → 前端结构（列表 / 详情 / 我的帖子 / 访客空间 共用这一份）
 *
 * 解决两个字段口径不一致：
 *  1) images：库里存 JSON 字符串，前端要数组
 *  2) linked_goods_id / linked_yard_id：库里是 id，前端 post-detail 读的是
 *     linkedGoods / linkedYard 两个驼峰对象 —— 不映射的话「关联商品 / 关联院子」
 *     卡片永远不显示（也就是「院子贴」看起来没有关联院子）。
 */
const db = require('../db')

function safeJSON(s, fb) {
  try { return JSON.parse(s) } catch (e) { return fb }
}

function hydratePost(p) {
  if (!p) return p
  let linkedGoods = null
  let linkedYard = null
  if (p.linked_goods_id) {
    const f = db.prepare('SELECT id, name, price FROM foods WHERE id = ?').get(p.linked_goods_id)
    if (f) linkedGoods = { id: f.id, name: f.name, price: f.price }
  }
  if (p.linked_yard_id) {
    const y = db.prepare('SELECT id, name FROM yards WHERE id = ?').get(p.linked_yard_id)
    if (y) linkedYard = { id: y.id, name: y.name }
  }
  return { ...p, images: safeJSON(p.images, []), linkedGoods, linkedYard }
}

module.exports = { hydratePost, safeJSON }
