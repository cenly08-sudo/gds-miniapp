// 人工客服（企微 · 微信客服）配置
//
// 转人工优先级：
//   1) 配了 WECHAT_KF_URL → 拉起微信客服会话（官方通道，用户无需加好友，由企微接待人接收）
//   2) 未配置 / 拉起失败  → 真人客服兜底：按 HUMAN_AGENTS 数组顺序展示（首选在最前）
//
// 配置步骤（微信客服）：
// 1) 企微后台「应用管理 → 微信客服」创建客服账号，设置接待人员 → 复制客服链接（形如 https://work.weixin.qq.com/kfid/kfxxxxxx）→ 填 WECHAT_KF_URL
// 2) 小程序后台「功能 → 客服 → 微信客服」填写企业 CorpID 完成绑定（主体需一致、非个人主体）
// 3) WEWORK_CORP_ID = 企微「我的企业 → 企业信息」里的企业 ID

export const CS_CONFIG = {
  // 企业微信 CorpID（我的企业 → 企业信息）
  WEWORK_CORP_ID: '',
  // 微信客服链接（企微后台客服账号详情页「获取接入链接」）；留空则直接走真人客服兜底
  WECHAT_KF_URL: '',

  // 真人客服兜底：按数组顺序，越靠前越优先（第 1 位=首选，其余=备选）
  // weixin: 微信号；wework: 企微号；均为用户复制后去微信搜索添加。待填写时对应复制按钮置灰
  HUMAN_AGENTS: [
    { name: '安安', role: '耕读社客服（首选）', weixin: 'wxid_lyuum3nu3gib12', wework: '' },
    { name: '尹志辉', role: '耕读社客服', weixin: '', wework: '' },
    { name: '岑德东', role: '社长', weixin: '', wework: '' },
  ],
}
