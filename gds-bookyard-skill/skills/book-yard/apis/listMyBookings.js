// skills/book-yard/apis/listMyBookings.js
// 原子接口：查询当前用户的预订列表

const { fetchMyBookings, USE_MOCK } = require('../utils/db')
const { periodLabel, statusLabel, money, humanDate } = require('../utils/format')

async function listMyBookings(args) {
  const a = args || {}
  const status = a.status || 'all'

  try {
    const list = await fetchMyBookings(status)

    if (!list.length) {
      return {
        isError: false,
        content: [{
          type: 'text',
          text: status === 'all'
            ? '该用户目前没有任何院子预订单。请如实告知，并可以顺势问一句是否想看看有哪些院子可订；不要编造订单。'
            : '该用户在「' + statusLabel(status) + '」状态下没有预订单。请如实告知，并询问是否需要查看全部预订。'
        }],
        structuredContent: { items: [], total: 0 },
        _meta: { viewBookings: [] }
      }
    }

    const viewItems = list.map(function (b) {
      return {
        bookingId: b.bookingId,
        yardName: b.yardName,
        periodText: '按' + periodLabel(b.periodType),
        dateRange: humanDate(b.startDate) + ' — ' + humanDate(b.endDate),
        status: b.status,
        statusLabel: statusLabel(b.status),
        amountText: money(b.amount)
      }
    })

    const pendingCount = viewItems.filter(function (i) { return i.status === 'pending' }).length
    const note = USE_MOCK ? '（当前为本地演示数据）' : ''

    return {
      isError: false,
      content: [{
        type: 'text',
        text: '已查到 ' + viewItems.length + ' 条预订单' + (pendingCount ? ('，其中 ' + pendingCount + ' 条待确认') : '') + note + '。请为用户展示预订列表卡片；不要用纯文本逐条罗列。若有待确认订单，可提示用户工作人员会尽快联系他确认。'
      }],
      structuredContent: {
        items: viewItems,
        total: viewItems.length,
        pendingCount: pendingCount
      },
      _meta: { viewBookings: viewItems }
    }
  } catch (err) {
    return { isError: true, content: [{ type: 'text', text: '查询预订单失败：' + err.message + '。请告知用户稍后再试。' }] }
  }
}

module.exports = listMyBookings
