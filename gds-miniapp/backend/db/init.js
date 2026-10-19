/**
 * 初始化脚本：建表 + 全量种子（独立运行）
 * 用法：node backend/db/init.js
 *      （npm run db:reset 会先删掉 data/gds.db 再调本文件）
 *
 * 三个种子文件必须按顺序串起来跑，否则页面会出现「帖子空 / 院子空 / 初级农产品空」：
 *   seed.js           用户 / 店铺申请 / 日志 / 订单 / 4 条食材
 *   seed-extended.js  8 条食材 + 9 个院子 + 12 条帖子 + 预定 + 11 个作者账号
 *   seed-demo.js      测试期演示：18 条帖子（12 条本人、6 条院子贴）+ 23 条食材
 *
 * 注意：seed*.js 结尾的 process.exit 都已改成 `if (require.main === module)`，
 *      被本文件 require 时不会提前退出。
 */
require('./index')          // 触发建表（schema.sql）
require('./seed')           // 基础种子
require('./seed-extended')  // 扩展种子
require('./seed-demo')      // 测试期演示内容

console.log('\n[init] ✅ 建表 + 全量种子完成')
