// skills/book-yard/apis/createBooking.js
// 原子接口：提交院子预订申请（一期线下收款，订单状态固定为 pending）

const { fetchYardById, fetchConflicts, createBooking: writeBooking, priceOf } = require('../utils/db')
const { isValidDate, periodLabel, money, humanDate } = require('../utils/format')

const PERIODS = ['week', 'month', 'year']

async function createBooking(args) {
  const a = args || {}
  const { yardId, periodType, startDate, endDate, contactName, contactPhone } = a

  // ---- 参数校验：缺失时一律反问，不自行填充 ----
  if (!yardId) {
    return { isError: true, content: [{ type: 'text', text: '缺少 yardId。请先通过 searchYards 让用户选定院子，禁止编造。' }] }
  }
  if (!periodType || PERIODS.indexOf(periodType) < 0) {
    return { isError: true, content: [{ type: 'text', text: '缺少或非法的预订周期。请与用户确认是按周、按月还是按年预订（week / month / year），确认后再提交。' }] }
  }
  if (!isValidDate(startDate) || !isValidDate(endDate) || endDate <= startDate) {
    return { isError: true, content: [{ type: 'text', text: '入住日期不合法。请与用户确认具体的入住日期与离开日期（YYYY-MM-DD）后重试。' }] }
  }
  if (!contactName) {
    return { isError: true, content: [{ type: 'text', text: '缺少联系人姓名。请先反问用户「请问预订人怎么称呼？」拿到姓名后再提交，禁止用「用户」「客户」等占位内容。' }] }
  }
  if (!/^\d{11}$/.test(String(contactPhone || ''))) {
    return { isError: true, content: [{ type: 'text', text: '缺少或格式不正确的手机号。请先反问用户提供 11 位手机号，禁止编造或使用示例号码。' }] }
  }

  try {
    const yard = await fetchYardById(yardId)
    if (!yard) {
      return { isError: true, content: [{ type: 'text', text: '未找到该院子，无法提交预订。请让用户重新搜索院子。' }] }
    }

    // ---- 服务端侧二次校验房态：防止用户确认期间被别人订走 ----
    const conflicts = await fetchConflicts(yardId, startDate, endDate)
    if (conflicts.length) {
      return {
        isError: false,
        content: [{
          type: 'text',
          text: '提交前二次校验发现『' + yard.name + '』在 ' + humanDate(startDate) + ' 至 ' + humanDate(endDate) + ' 已被他人订走，本次未下单，请勿告诉用户预订成功。请如实告知用户该时间段已被占用，并询问是否更换时间段或换其他院子。'
        }],
        structuredContent: { created: false, reason: 'date_conflict', conflicts: conflicts }
      }
    }

    const amount = priceOf(yard, periodType)

    const result = await writeBooking({
      yardId: yardId,
      yardName: yard.name,
      periodType: periodType,
      startDate: startDate,
      endDate: endDate,
      contactName: contactName,
      contactPhone: String(contactPhone),
      amount: amount
    })

    if (!result || !result.bookingId) {
      return { isError: true, content: [{ type: 'text', text: '预订提交失败，未生成订单号。请告知用户提交失败、稍后再试，不要宣称预订成功。' }] }
    }

    const view = {
      mode: 'created',
      bookingId: result.bookingId,
      yardName: yard.name,
      periodLabel: periodLabel(periodType),
      startDate: startDate,
      endDate: endDate,
      amount: amount,
      status: 'pending',
      statusLabel: '待确认',
      payMode: 'offline'
    }

    return {
      isError: false,
      content: [{
        type: 'text',
        text: '预订已提交成功，订单号 ' + result.bookingId + '。院子：' + yard.name + '；周期：按' + periodLabel(periodType) + '；' + startDate + ' 至 ' + endDate + '；金额 ' + money(amount) + '；当前状态为「待确认」。请为用户展示预订结果卡片，并说明将会有工作人员联系他确认并线下收款。不要催促或编造确认时间。'
      }],
      structuredContent: {
        bookingId: result.bookingId,
        yardId: yardId,
        status: 'pending',
        periodType: periodType,
        startDate: startDate,
        endDate: endDate,
        amount: amount,
        payMode: 'offline'
      },
      _meta: { viewBooking: view }
    }
  } catch (err) {
    return {
      isError: true,
      content: [{ type: 'text', text: '提交预订时出错：' + err.message + '。请告知用户提交失败、稍后重试，不要宣称预订成功。' }]
    }
  }
}

module.exports = createBooking
