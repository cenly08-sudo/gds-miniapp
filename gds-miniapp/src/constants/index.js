/**
 * 全局常量与枚举
 * 所有「字典类」数据集中在此，避免散落在页面里。
 */

/** 发帖主题（引导性，不强制） */
export const TOPICS = [
  { key: 'tianyuan', name: '田园生活', color: '#2e6b4f', desc: '记录一蔬一饭、四时农事' },
  { key: 'gengdu', name: '耕读笔记', color: '#c8a15a', desc: '读书、写字、心得' },
  { key: 'laodong', name: '劳动手记', color: '#8a6d4b', desc: '下地、做饭、动手' },
  { key: 'jiankang', name: '健康饮食', color: '#4caf7d', desc: '食谱、做法、心得' },
  { key: 'shian', name: '食品安全', color: '#d9534f', desc: '检测、溯源、避坑' },
]

export const TOPIC_MAP = TOPICS.reduce((m, t) => ((m[t.key] = t), m), {})

/** 耕读广场排序 */
export const PLAZA_SORTS = [
  { key: 'hot', name: '最热' },
  { key: 'new', name: '最新' },
]

/** 入池门槛：任一指标达标即入池（2026-09-29 决策） */
export const PLAZA_THRESHOLD = 10

/** 健康食材分类 */
export const FOOD_CATEGORIES = [
  { key: 'all', name: '全部' },
  { key: 'gonggang', name: '共港食品' },
  { key: 'yaoshi', name: '初级农产品' },
  { key: 'fresh', name: '时令生鲜' },
  { key: 'grain', name: '五谷杂粮' },
]

/** 小院类型 */
export const YARD_TYPES = [
  { key: 'all', name: '全部' },
  { key: 'country', name: '乡村院子' },
  { key: 'villa', name: '城市别墅' },
  { key: 'academy', name: '书院' },
  { key: 'branch', name: '耕读社分院' },
  { key: 'idle', name: '闲置房子' },
]

/** 预定周期 */
export const YARD_PERIODS = [
  { key: 'week', name: '按周', unit: '周' },
  { key: 'month', name: '按月', unit: '月' },
  { key: 'year', name: '按年', unit: '年' },
]

/** 预定状态 */
export const BOOKING_STATUS = {
  pending: { name: '待确认', color: '#e6a23c' },
  confirmed: { name: '已确认', color: '#2e6b4f' },
  paid: { name: '已收款', color: '#4caf7d' },
  cancelled: { name: '已取消', color: '#a8a8a8' },
}

/** 订单状态 */
export const ORDER_STATUS = {
  unpaid: { name: '待支付', color: '#e6a23c' },
  paid: { name: '待发货', color: '#2e6b4f' },
  shipped: { name: '已发货', color: '#4caf7d' },
  done: { name: '已完成', color: '#7c7c7c' },
  closed: { name: '已关闭', color: '#a8a8a8' },
}

/** 角色体系（管理员 / 社长 / 社员 / 游客） */
export const ROLES = ['admin', 'owner', 'member', 'guest']

export const ROLE_LABELS = {
  admin: '管理员',
  owner: '社长',
  member: '社员',
  guest: '游客',
}

/** 角色 → 权限点映射。游客仅浏览，其余在 mock 阶段即可演示差异。 */
export const ROLE_PERMISSIONS = {
  admin: ['post', 'review', 'manageYard', 'manageMember', 'dashboard', 'order', 'book', 'interact'],
  owner: ['post', 'review', 'manageYard', 'manageMember', 'dashboard', 'order', 'book', 'interact'],
  member: ['post', 'order', 'book', 'interact'],
  guest: [],
}

/** 角色徽标配色（管理员/社长高亮） */
export const ROLE_BADGE = {
  admin: { text: '#fff', bg: '#c0392b' },
  owner: { text: '#fff', bg: '#2e6b4f' },
  member: { text: '#c8a15a', bg: 'rgba(200,161,90,0.12)' },
  guest: { text: '#9a9a9a', bg: '#f0eee8' },
}

/**
 * 后台「身份视角」可选项：真实角色 → 可切换成的视角
 *
 * 业务规则：
 *   · 管理员可看全局，其基础身份也是社员，故可选【管理员 / 社长 / 社员】
 *   · 社长可同时以【社长 / 社员】身份进入后台
 *   · 社员只有【社员】一种视角（无切换意义）
 *   · 游客未登录，无后台视角
 *
 * 仅影响本地权限视图，不改变账号真实身份；真实角色始终由后端 /users/me 下发。
 */
export const VIEW_AS_OPTIONS = {
  admin: ['admin', 'owner', 'member'],
  owner: ['owner', 'member'],
  member: ['member'],
  guest: [],
}

/** 后台身份视角在本地的存储键（store 与 utils/auth 共用，口径必须一致） */
export const VIEW_AS_STORAGE_KEY = 'gdsViewAsRole'

/**
 * 计算「当前生效角色」
 *
 * 视角角色只有在VIEW_AS_OPTIONS[真实角色]白名单内才生效 —— 防止手改缓存拿到不属于自己的权限。
 * store 与 utils/auth 都走这里，保证 getters 与 requireRole() 判定一致。
 * @param {string} realRole 账号真实角色
 * @param {string|null} viewAsRole 视角角色
 * @returns {string} 生效角色
 */
export function effectiveRole(realRole, viewAsRole) {
  const real = realRole || 'guest'
  const allow = VIEW_AS_OPTIONS[real] || []
  return viewAsRole && allow.includes(viewAsRole) ? viewAsRole : real
}

/**
 * 内容审核状态
 *
 * 与后端 /security/* 完全同口径（backend/utils/media-check.js 的 SUGGEST）：
 *   pending 已提交，等微信回调（30 分钟内）
 *   pass    机审通过 → 他人可见
 *   risky   机审判定违规 → 下架 + 删文件
 *   review  转人工（未配审核 / 提交失败 / 模型给不出结论）→ 后台复核
 *
 * ⚠️ 除 pass 之外的状态，内容只对作者本人可见。
 */
export const AUDIT_STATUS = {
  PENDING: 'pending',
  PASS: 'pass',
  RISKY: 'risky',
  REVIEW: 'review',
}

export const AUDIT_STATUS_META = {
  pending: { name: '审核中', short: '审', color: '#e6a23c', bg: 'rgba(230,162,60,0.14)', tip: '正在自动检测，通常几分钟内完成' },
  pass: { name: '已通过', short: '过', color: '#4caf7d', bg: 'rgba(76,175,125,0.14)', tip: '内容正常' },
  risky: { name: '未通过', short: '禁', color: '#c0392b', bg: 'rgba(192,57,43,0.14)', tip: '含违规内容，仅自己可见' },
  review: { name: '待复核', short: '复', color: '#d97706', bg: 'rgba(217,119,6,0.14)', tip: '需人工复核，暂不对他人展示' },
}

/** 审核状态的展示元信息（未知状态兜底为 review，绝不默认放行） */
export const auditMeta = (status) => AUDIT_STATUS_META[status] || AUDIT_STATUS_META.review

/** 该状态的内容，除了作者本人，别人能不能看到 */
export const isVisibleToOthers = (status) => status === AUDIT_STATUS.PASS

/** 举报目标类型 */
export const REPORT_TARGET_TYPES = {
  POST: 'post',
  COMMENT: 'comment',
  USER: 'user',
}

/** 举报原因（与后端 reports.js 白名单、mock 同口径） */
export const REPORT_REASONS = [
  '色情低俗',
  '政治敏感',
  '违法违规',
  '诈骗赌博',
  '人身攻击',
  '垃圾广告',
  '侵权抄袭',
  '其他不当',
]

/** 举报处理动作的中文名（后台展示用） */
export const REPORT_HANDLE_ACTIONS = {
  dismiss: '驳回举报',
  warn: '警告发布者',
  hide: '下架内容',
  ban: '封禁用户',
}

/** 举报状态中文名 */
export const REPORT_STATUS = {
  pending: { name: '待处理', color: '#e6a23c' },
  resolved: { name: '已受理', color: '#4caf7d' },
  rejected: { name: '已驳回', color: '#a8a8a8' },
}

/** 是不是「还在路上」的状态（前端可据此轮询 / 显示倒计时） */
export const isAuditInFlight = (status) =>
  status === AUDIT_STATUS.PENDING || status === AUDIT_STATUS.REVIEW

/** 作者本人看到的提示文案 */
export const auditSelfTip = (status) => {
  if (status === AUDIT_STATUS.PENDING) return '审核中：目前仅你可见，通过后自动公开'
  if (status === AUDIT_STATUS.RISKY) return '未通过审核：请检查内容是否含违规信息'
  if (status === AUDIT_STATUS.REVIEW) return '待人工复核：通过后自动公开'
  return ''
}


/**
 * 管理后台模块定义（分角色可见）
 * roles 决定哪些角色能在后台首页看到该模块入口；
 * 模块内部再按角色过滤数据范围（如 content 模块 member 仅看自己）。
 */
export const MGMT_MODULES = [
  // 通用：所有登录用户
  { key: 'profile', name: '个人信息', icon: '👤', roles: ['admin', 'owner', 'member'], page: '/pages/mgmt/profile/mgmt-profile', desc: '用户名 / 昵称 / 头像 / 简介 / 空间背景' },
  { key: 'wallet', name: '钱包流水', icon: '💰', roles: ['admin', 'owner', 'member'], page: '/pages/mgmt/wallet-detail/mgmt-wallet-detail', desc: '可提现余额 · 累计 · 流水' },
  { key: 'shop', name: '店铺资质', icon: '🏪', roles: ['admin', 'owner', 'member'], page: '/pages/mgmt/shop-apply/mgmt-shop-apply', desc: '提交或查看开店资质' },
  { key: 'content', name: '内容管理', icon: '🛡️', roles: ['admin', 'owner', 'member'], page: '/pages/mgmt/posts/mgmt-posts', desc: '帖子审核与管理' },
  { key: 'myorder', name: '我的订单', icon: '📦', roles: ['member'], page: '/pages/order/list/order-list', desc: '查看与跟进我的订单' },
  { key: 'order', name: '订单管理', icon: '🚚', roles: ['admin', 'owner'], page: '/pages/mgmt/orders/mgmt-orders', desc: '自己店铺与院子的订单' },
  { key: 'yard', name: '我的院子', icon: '🏡', roles: ['admin', 'owner', 'member'], page: '/pages/mgmt/yards/mgmt-yards', desc: '上架 / 编辑 / 房态 / 上下架' },
  { key: 'goods', name: '商品管理', icon: '🛒', roles: ['admin', 'owner'], page: '/pages/mgmt/goods/mgmt-goods', desc: '健康食材上架与库存' },
  { key: 'member', name: '成员管理', icon: '👥', roles: ['admin', 'owner'], page: '/pages/mgmt/members/mgmt-members', desc: '社员与社长管理' },
  { key: 'dashboard', name: '数据看板', icon: '📊', roles: ['admin', 'owner'], page: '/pages/mgmt/dashboard/mgmt-dashboard', desc: '经营数据概览' },
  // admin 独享
  { key: 'shops', name: '店铺审核', icon: '🏪', roles: ['admin'], page: '/pages/mgmt/shops/mgmt-shops', desc: '审核店主资质申请' },
  { key: 'logs', name: '操作日志', icon: '📜', roles: ['admin'], page: '/pages/mgmt/logs/mgmt-logs', desc: '全平台管理操作记录' },
  { key: 'reports', name: '举报管理', icon: '⚐', roles: ['admin'], page: '/pages/mgmt/reports/mgmt-reports', desc: '处理帖子/评论/用户举报（驳回/警告/下架/封禁）' },
  { key: 'groupLeaders', name: '团长审核', icon: '🧑‍🌾', roles: ['admin'], page: '/pages/mgmt/group-leaders/mgmt-group-leaders', desc: '审核团长申请并设定佣金比例' },
  { key: 'groups', name: '团购管理', icon: '👥', roles: ['admin', 'owner'], page: '/pages/mgmt/groups/mgmt-groups', desc: '团期总览 · 截单/流团/完成' },
  { key: 'export', name: '数据导出', icon: '📤', roles: ['admin'], page: '/pages/mgmt/dashboard/mgmt-dashboard?tab=export', desc: '订单 / 成员 / 财务数据导出' },
  { key: 'user', name: '用户管理', icon: '👥', roles: ['admin'], page: '/pages/mgmt/users/mgmt-users', desc: '全平台用户与资料' },
  { key: 'settings', name: '系统设置', icon: '⚙️', roles: ['admin'], page: '/pages/mgmt/settings/mgmt-settings', desc: '平台配置与权限' },
]
