// 人工客服（企微 · 微信客服）配置
// 填写 WECHAT_KF_URL 后，「转人工」将拉起微信客服会话，由企微指定接待人接收
// 未填写时走兜底：展示企微号，引导用户自行复制添加
//
// 配置步骤：
// 1) 企微后台「应用管理 → 微信客服」创建客服账号，设置接待人员（= 人工客服联系人）
// 2) 进入该客服账号详情，复制「客服链接」(形如 https://work.weixin.qq.com/kfid/kfxxxxxx) → 填到 WECHAT_KF_URL
// 3) 小程序后台「功能 → 客服 → 微信客服」填写企业 CorpID 完成绑定（主体需一致、非个人主体）
// 4) WEWORK_CORP_ID = 企微「我的企业 → 企业信息」里的企业 ID

export const CS_CONFIG = {
  // 企业微信 CorpID（我的企业 → 企业信息）
  WEWORK_CORP_ID: '',
  // 微信客服链接（企微后台客服账号详情页「获取接入链接」）
  WECHAT_KF_URL: '',
  // 兜底：未配置微信客服时展示的企微联系人（微信号 / 企微号），引导用户自行添加
  CS_AGENT_WEWORK_ID: 'gengdushe-kefu',
  // 人工客服显示名（用于文案）
  CS_AGENT_NAME: '耕读社人工客服·小勤',
}
