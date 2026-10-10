// skills/book-yard/apis/checkAvailability.js
// 原子接口：查询院子在指定时间段是否可预订

const { fetchYardById, fetchConflicts, priceOf } = require('../utils/db')
const { isValidDate, daysBetween, inferPeriod, periodLabel, money, humanDate } = require('../utils/format')

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00')
  d.setDate(d.getDate() + n)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return d.getFullYear() + '-' + m + '-' + day
}

async function checkAvailability(args) {
  const a = args || {}
  const yardId = a.yardId
  const startDate = a.startDate
  const endDate = a.endDate

  if (!yardId) {
    return {
      isError: true,
      content: [{ type: 'text', text: '缺少 yardId，无法查询房态。请先调用 searchYards 或 getYardDetail 获取 yardId，禁止编造。' }]
    }
  }
  if (!isValidDate(startDate) || !isValidDate(endDate)) {
    return {
      isError: true,
      content: [{ type: 'text', text: '入住日期格式不正确。日期必须为 YYYY-MM-DD，且需由用户明确的时间换算得出。如果用户只说了「下个月」这类模糊表述，请先反问他具体是哪一天入住、住多久，得到答复后再调用本接口。' }]
    }
  }
  if (endDate <= startDate) {
    return {
      isError: true,
      content: [{ type: 'text', text: '结束日期必须晚于开始日期。请和用户确认入住与离开的具体日期后重试。' }]
    }
  }

  try {
    const yard = await fetchYardById(yardId)
    if (!yard) {
      return { isError: true, content: [{ type: 'text', text: '未找到该院子，可能已下架。请让用户重新搜索。' }] }
    }

    const conflicts = await fetchConflicts(yardId, startDate, endDate)
    const available = conflicts.length === 0

    // 若不可订，给出建议时间段：取最后一段冲突的结束日 +1 作为起点（用户通常希望最早可入住）
    let suggestedRanges = []
    if (!available) {
      const stay = daysBetween(startDate, endDate) || 30
      const sorted = conflicts.slice().sort(function (a, b) {
        return a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0
      })
      // 建议 1：从今天起顺延 stay 天（避开所有历史冲突之外的空闲期）
      const today = new Date()
      const ts = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0')
      const s0 = addDays(ts, 1)
      suggestedRanges.push(humanDate(s0) + ' 起，住 ' + stay + ' 天（避开当前冲突）')
      // 建议 2：最晚冲突结束次日
      const latestEnd = sorted[sorted.length - 1].endDate
      suggestedRanges.push(humanDate(addDays(latestEnd, 1)) + ' 起，住 ' + stay + ' 天（最晚冲突之后）')
    }

    const days = daysBetween(startDate, endDate)
    const period = a.periodType || inferPeriod(days) || 'month'
    const isPeriodValid = (yard.availablePeriods || []).indexOf(period) >= 0
    const amount = priceOf(yard, period)

    const view = {
      mode: 'availability',
      available: available,
      yardId: yardId,
      yardName: yard.name,
      startDate: startDate,
      endDate: endDate,
      periodLabel: periodLabel(period),
      conflicts: conflicts,
      suggestedRanges: suggestedRanges
    }

    if (!available) {
      return {
        isError: false,
        content: [{
          type: 'text',
          text: '『' + yard.name + '』在 ' + humanDate(startDate) + ' 至 ' + humanDate(endDate) + ' 已被预订，该时间段不可用，共有 ' + conflicts.length + ' 段冲突。请如实告知用户这段时间订不了，并给出可替代的时间段建议，询问用户是否改期；不要擅自替用户改期，也不要跳过房态直接下单。'
        }],
        structuredContent: {
          available: false,
          yardId: yardId,
          conflicts: conflicts,
          suggestedRanges: suggestedRanges
        },
        _meta: { viewAvailability: view }
      }
    }

    if (!isPeriodValid) {
      return {
        isError: false,
        content: [{
          type: 'text',
          text: '『' + yard.name + '』在该时间段是空着的，但该院子只接受 ' + (yard.availablePeriods || []).join('、') + ' 周期预订，用户想要的「' + periodLabel(period) + '」周期暂不支持。请告知用户可选的预订周期，并询问是否按支持的周期重新选择；不要强行按不支持的周期下单。'
        }],
        structuredContent: { available: true, yardId: yardId, periodType: period, periodSupported: false },
        _meta: { viewAvailability: view }
      }
    }

    return {
      isError: false,
      content: [{
        type: 'text',
        text: '『' + yard.name + '』在 ' + humanDate(startDate) + ' 至 ' + humanDate(endDate) + ' 可以预订，按' + periodLabel(period) + '计价，金额 ' + money(amount) + '，一期为线下收款。请向用户复述房源、周期、起止日期和金额以确认，确认后还需获取联系人姓名与手机号；两者齐备前不要调用 createBooking。'
      }],
      structuredContent: {
        available: true,
        yardId: yardId,
        periodType: period,
        startDate: startDate,
        endDate: endDate,
        amount: amount
      },
      _meta: { viewAvailability: view }
    }
  } catch (err) {
    return {
      isError: true,
      content: [{ type: 'text', text: '查询房态失败：' + err.message + '。请告知用户稍后再试，不要据此判断可订或不可订。' }]
    }
  }
}

module.exports = checkAvailability
