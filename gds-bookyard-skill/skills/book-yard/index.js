// skills/book-yard/index.js
// SKILL 入口：把原子接口注册给小程序 AI 运行时。
// 运行环境是微信客户端里独立的 JS 环境，与小程序主包隔离。

const { initCloud } = require('./utils/env')

// 原子接口环境原生支持云开发接口，先初始化一次
initCloud()

const skill = wx.modelContext.createSkill('skills/book-yard')

skill.registerAPI('searchYards', require('./apis/searchYards'))
skill.registerAPI('getYardDetail', require('./apis/getYardDetail'))
skill.registerAPI('checkAvailability', require('./apis/checkAvailability'))
skill.registerAPI('createBooking', require('./apis/createBooking'))
skill.registerAPI('listMyBookings', require('./apis/listMyBookings'))

module.exports = skill
