// skills/book-yard/apis/searchYards.js
// 原子接口：按条件搜索 / 推荐院子

const { fetchYards, priceOf } = require('../utils/db')
const { periodLabel, money } = require('../utils/format')

async function searchYards(args) {
  const a = args || {}
  try {
    const list = await fetchYards({
      keyword: a.keyword,
      yardType: a.yardType,
      region: a.region,
      periodType: a.periodType,
      budgetMax: a.budgetMax
    })

    if (!list.length) {
      return {
        isError: false,
        content: [{
          type: 'text',
          text: '查询结果为 0 个符合条件的院子。请如实告知用户当前没有匹配结果，并引导他放宽条件（换地域、换类型或去掉周期/预算限制）。禁止编造不存在的院子，也不要虚构名称或价格。'
        }],
        structuredContent: { items: [], total: 0 },
        _meta: { viewItems: [] }
      }
    }

    const period = a.periodType || 'month'
    const picked = list.slice(0, 6)

    // _meta 给组件渲染用（含图片），structuredContent 给 AI 理解用
    const viewItems = picked.map(function (y) {
      return {
        yardId: y.yardId,
        name: y.name,
        coverImage: y.coverImage,
        region: y.region,
        yardTypeLabel: y.yardTypeLabel,
        priceText: money(priceOf(y, period)) + ' / ' + periodLabel(period),
        tags: (y.tags || []).slice(0, 3)
      }
    })

    return {
      isError: false,
      content: [{
        type: 'text',
        text: '已找到 ' + picked.length + ' 个符合条件的院子（匹配总数 ' + list.length + '）。接下来请为用户展示院子列表卡片，并挑其中最值得关注的 1–2 个简要说明；不要用纯文本罗列全部价格与设施。若用户想进一步了解某一个院子，请使用卡片中的 yardId 调用 getYardDetail。'
      }],
      structuredContent: { items: viewItems, total: list.length },
      _meta: { viewItems: viewItems }
    }
  } catch (err) {
    return {
      isError: true,
      content: [{ type: 'text', text: '搜索院子失败：' + err.message + '。请告知用户稍后再试，不要编造结果。' }]
    }
  }
}

module.exports = searchYards
