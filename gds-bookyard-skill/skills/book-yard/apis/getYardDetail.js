// skills/book-yard/apis/getYardDetail.js
// 原子接口：查看单个院子详情

const { fetchYardById } = require('../utils/db')
const { money } = require('../utils/format')

async function getYardDetail(args) {
  const yardId = args && args.yardId

  if (!yardId) {
    return {
      isError: true,
      content: [{
        type: 'text',
        text: '缺少 yardId，无法查询详情。yardId 必须来自 searchYards 的返回值，请先调用 searchYards 拿到院子列表，再让用户从中选择一个。禁止编造 yardId，也不要从院子名称推断。'
      }]
    }
  }

  try {
    const yard = await fetchYardById(yardId)

    if (!yard) {
      return {
        isError: true,
        content: [{
          type: 'text',
          text: '没有查到 yardId 为 ' + yardId + ' 的院子。请告知用户该院子可能已下架，并询问是否需要重新搜索其他院子；禁止凭猜测描述这个院子的情况。'
        }]
      }
    }

    const view = {
      yardId: yard.yardId,
      name: yard.name,
      images: yard.images || [yard.coverImage],
      region: yard.region,
      address: yard.address,
      area: yard.area,
      rooms: yard.rooms,
      yardTypeLabel: yard.yardTypeLabel,
      facilities: yard.facilities || [],
      description: yard.description,
      priceLines: [
        { label: '按周', text: money(yard.pricePerWeek) + ' / 周' },
        { label: '按月', text: money(yard.pricePerMonth) + ' / 月' },
        { label: '按年', text: money(yard.pricePerYear) + ' / 年' }
      ],
      availablePeriods: yard.availablePeriods || [],
      status: yard.status
    }

    return {
      isError: false,
      content: [{
        type: 'text',
        text: '已加载『' + yard.name + '』的详情：位于' + yard.region + '，' + yard.area + '，' + yard.rooms + '，可预订周期为' + (view.availablePeriods.join('、') || '月、年') + '。请为用户展示院子详情卡片，并简要说明亮点；不要用纯文本重复卡片上的全部字段。如果用户接下来要预订，请先确认具体入住日期，再调用 checkAvailability 查询房态。'
      }],
      structuredContent: {
        yardId: view.yardId,
        name: view.name,
        region: view.region,
        availablePeriods: view.availablePeriods,
        pricePerMonth: yard.pricePerMonth,
        pricePerWeek: yard.pricePerWeek,
        pricePerYear: yard.pricePerYear
      },
      _meta: { viewDetail: view }
    }
  } catch (err) {
    return {
      isError: true,
      content: [{ type: 'text', text: '查询院子详情失败：' + err.message + '。请告知用户稍后再试。' }]
    }
  }
}

module.exports = getYardDetail
