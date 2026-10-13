/**
 * 用户 mock 数据
 */

// 本地占位图池（随包拷贝，模拟器/真机稳定可见）
const MOCK_POOL = Array.from({ length: 40 }, (_, i) => `/static/mock/ph-${String(i + 1).padStart(2, '0')}.jpg`)
const seedHash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }
const img = (seed, w, h) => MOCK_POOL[seedHash(seed) % MOCK_POOL.length]

/** 当前登录用户（骨架期固定返回） */
export const mockUser = {
  id: 'u1000',
  username: 'davidge',                              // 登录账号（演示只读；真实环境不可改）
  role: 'member',
  nickname: '大卫哥哥',
  avatar: img('me', 200, 200),
  bio: '耕读传家，食安为本。\n在增城种点菜、读点书、做点检测。',
  level: '会员',
  levelName: '耕读会员',
  gender: 1,
  city: '广东·广州',
  stats: { posts: 12, likes: 386, favorites: 27, bookings: 3 },
  memberExpireAt: Date.now() + 300 * 24 * 60 * 60 * 1000,
  createdAt: Date.now() - 400 * 24 * 60 * 60 * 1000,
  // 个人空间背景图（owner 自己上传；URL 形式 —— 后端图床就绪时改走 wx.uploadFile 真上传）
  spaceBg: '',
  // 店铺状态：none=未申请 / pending=审核中 / open=已开通 / rejected=被拒 / closed=已关店
  shopStatus: 'open',                               // mock 阶段默认已开通，方便演示
  shopInfo: {
    name: '大卫哥食材铺',
    category: '健康食材',
    contact: '13800138000',
    intro: '供港食品 / 药食同源 / 勤邦检测认证',
    licenseUrl: '',                                 // 营业资质图片 URL
    approvedAt: Date.now() - 30 * 24 * 60 * 60 * 1000,
  },
  // 分享奖励相关字段
  inviteCode: 'GD-X9K2',                            // 邀请码（用户专属，分享链接用）
  inviterId: '',                                    // 推荐人 user id（一次性绑定）
  wallet: {
    pending: 0,                                     // 可提现余额（分）
    total: 0,                                       // 累计收入（分）
    withdrawn: 0,                                   // 累计提现（分）
  },
}

export const mockMyPosts = ['p1007', 'p1008']
