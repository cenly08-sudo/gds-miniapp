/**
 * 初始化脚本：建表 + 种子（独立运行）
 * 用法：node backend/db/init.js
 */
require('./index')   // 触发建表
require('./seed')    // 触发种子
