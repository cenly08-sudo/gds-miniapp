/**
 * COS 签名工具（后端入口）
 *
 * 实现体在 cloudfunctions/_shared/cos-sign.js —— 那里是单一真源，
 * 微信云函数 getUploadToken 打包时会把它放进 zip 的 _shared/ 目录共用。
 * 这里只做转发，避免两处实现慢慢跑偏。
 *
 * 用法：
 *   const { signPostPolicy, isConfigured } = require('../utils/cos-sign')
 */
module.exports = require('../cloudfunctions/_shared/cos-sign')
