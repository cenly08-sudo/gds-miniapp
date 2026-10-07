/**
 * 用户 mock 数据
 */

const img = (seed, w, h) => `https://picsum.photos/seed/${seed}/${w}/${h}`

/** 当前登录用户（骨架期固定返回） */
export const mockUser = {
  id: 'u1000',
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
}

export const mockMyPosts = ['p1007', 'p1008']
