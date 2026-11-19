/**
 * Web 管理后台运行时配置
 * ----------------------------------------------------------------------------
 * 部署后只需改这一个文件（无需重新构建）：
 *   GATEWAY_URL  = webAdmin 云函数「HTTP 访问服务」的完整地址
 *                  形如 https://xxx.ap-shanghai.app.tcloudbase.com/webAdmin
 *                = 以实际云开发控制台开通后生成的路径为准，结尾不要带 /
 *
 * 本地开发若不填，会退回同域 /webAdmin（配合 dev server 代理或手动指定）。
 */
window.__WEBADMIN_CONFIG__ = {
  GATEWAY_URL: 'https://gengdushe166-d8go6gztgb6805c4f.service.tcloudbase.com/webAdmin',
}
