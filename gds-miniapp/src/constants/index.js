/**
 * 全局常量与枚举
 * 所有「字典类」数据集中在此，避免散落在页面里。
 */

/** 发帖主题（引导性，不强制） */
export const TOPICS = [
  { key: 'tianyuan', name: '田园生活', color: '#2e6b4f', desc: '记录一蔬一饭、四时农事' },
  { key: 'gengdu', name: '耕读笔记', color: '#c8a15a', desc: '读书、写字、心得' },
  { key: 'laodong', name: '劳动手记', color: '#8a6d4b', desc: '下地、做饭、动手' },
  { key: 'jiankang', name: '健康饮食', color: '#4caf7d', desc: '食养、食谱、体质' },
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
  { key: 'gonggang', name: '供港食品' },
  { key: 'yaoshi', name: '药食同源' },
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
  { key: 'export', name: '数据导出', icon: '📤', roles: ['admin'], page: '/pages/mgmt/dashboard/mgmt-dashboard?tab=export', desc: '订单 / 成员 / 财务数据导出' },
  { key: 'user', name: '用户管理', icon: '👥', roles: ['admin'], page: '/pages/mgmt/users/mgmt-users', desc: '全平台用户与资料' },
  { key: 'settings', name: '系统设置', icon: '⚙️', roles: ['admin'], page: '/pages/mgmt/settings/mgmt-settings', desc: '平台配置与权限' },
]
