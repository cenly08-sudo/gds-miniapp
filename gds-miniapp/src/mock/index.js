/**
 * mock 路由分发
 * 请求格式与 utils/request.js 一致：{ url, method, data }
 * 返回：业务数据（成功） 或 { __error: true, code, message }（失败）
 */

import mockPosts, { commentSeed } from './posts'
import mockFoods from './foods'
import mockYards from './yards'
import { mockUser, mockMyPosts } from './user'
import { PLAZA_THRESHOLD } from '@/constants'

const clone = (v) => JSON.parse(JSON.stringify(v))

// 可变副本：让点赞、发帖等写操作在本次会话内"看起来是真的"
let posts = clone(mockPosts)
const foods = clone(mockFoods)
const yards = clone(mockYards)
const comments = clone(commentSeed)
// 院子评论：以 yard id 为 key 的数组（种子来自各 yard.commentList）
const yardComments = {}
yards.forEach((y) => {
  yardComments[y.id] = clone(y.commentList || [])
})
let bookings = []
let bookingSeq = 5000

// 订单（健康食材电商）：状态机 unpaid → paid(待发货) → shipped(已发货/待收货) → done(已完成) → closed(已关闭)
let orders = []
let orderSeq = 8000

function paginate(list, { page = 1, pageSize = 10 } = {}) {
  const p = Number(page) || 1
  const size = Number(pageSize) || 10
  const start = (p - 1) * size
  const slice = list.slice(start, start + size)
  return {
    list: slice,
    page: p,
    pageSize: size,
    total: list.length,
    hasMore: start + size < list.length,
  }
}

/** 帖子热度：浏览 + 点赞 + 分享（用于排序，仅展示用） */
const heatOf = (p) => p.views + p.likes * 2 + p.shares * 3

/** 入池判定：任一指标 ≥ 阈值 */
const qualifyPlaza = (p) =>
  p.likes >= PLAZA_THRESHOLD || p.shares >= PLAZA_THRESHOLD || p.views >= PLAZA_THRESHOLD

const routes = [
  /* ---------------- 用户 ---------------- */
  {
    method: 'POST',
    pattern: /^\/users\/login$/,
    handler: () => ({
      token: 'mock_token_' + Date.now(),
      userInfo: clone(mockUser),
    }),
  },
  {
    method: 'GET',
    pattern: /^\/users\/me$/,
    handler: () => clone(mockUser),
  },
  {
    method: 'PUT',
    pattern: /^\/users\/me$/,
    handler: ({ data }) => Object.assign(mockUser, data, { id: mockUser.id }),
  },
  {
    method: 'GET',
    pattern: /^\/users\/me\/posts$/,
    handler: () => posts.filter((p) => mockMyPosts.includes(p.id)).map(clone),
  },

  /* ---------------- 帖子 ---------------- */
  {
    method: 'GET',
    pattern: /^\/posts$/,
    handler: ({ data = {} }) => {
      const { sort = 'new', topic, keyword, plaza, authorId, page, pageSize } = data
      let list = posts.slice()
      if (plaza) list = list.filter(qualifyPlaza)
      if (topic && topic !== 'all') list = list.filter((p) => p.topicKey === topic)
      if (authorId) list = list.filter((p) => p.authorId === authorId)
      if (keyword) {
        const kw = String(keyword).trim()
        list = list.filter((p) => (p.title + p.content).includes(kw))
      }
      // 标注是否已入池
      list = list.map((p) => ({ ...p, isInPlaza: qualifyPlaza(p) }))
      list.sort((a, b) => (sort === 'hot' ? heatOf(b) - heatOf(a) : b.createdAt - a.createdAt))
      return paginate(list, { page, pageSize })
    },
  },
  {
    method: 'GET',
    pattern: /^\/posts\/([^/]+)$/,
    handler: ({ params }) => {
      const p = posts.find((x) => x.id === params[0])
      if (!p) return { __error: true, code: 404, message: '帖子不存在或已删除' }
      p.views += 1 // 浏览 +1
      return { ...clone(p), isInPlaza: qualifyPlaza(p) }
    },
  },
  {
    method: 'POST',
    pattern: /^\/posts$/,
    handler: ({ data }) => {
      const now = Date.now()
      const post = {
        id: 'p' + (postSeq++),
        authorId: mockUser.id,
        authorName: mockUser.nickname,
        authorAvatar: mockUser.avatar,
        authorLevel: mockUser.level,
        topicKey: data.topicKey || 'tianyuan',
        title: data.title || '',
        content: data.content || '',
        images: data.images || [],
        audio: data.audio || null,
        likes: 0,
        comments: 0,
        shares: 0,
        views: 0,
        isInPlaza: false,
        linkedGoods: data.linkedGoods || null,
        linkedYard: data.linkedYard || null,
        createdAt: now,
        liked: false,
      }
      posts.unshift(post)
      if (!mockMyPosts.includes(post.id)) mockMyPosts.unshift(post.id)
      return clone(post)
    },
  },
  {
    method: 'POST',
    pattern: /^\/posts\/([^/]+)\/like$/,
    handler: ({ params }) => {
      const p = posts.find((x) => x.id === params[0])
      if (!p) return { __error: true, code: 404, message: '帖子不存在' }
      p.liked = !p.liked
      p.likes += p.liked ? 1 : -1
      if (p.likes < 0) p.likes = 0
      return { id: p.id, liked: p.liked, likes: p.likes, isInPlaza: qualifyPlaza(p) }
    },
  },
  {
    method: 'POST',
    pattern: /^\/posts\/([^/]+)\/share$/,
    handler: ({ params }) => {
      const p = posts.find((x) => x.id === params[0])
      if (!p) return { __error: true, code: 404, message: '帖子不存在' }
      p.shares += 1
      return { id: p.id, shares: p.shares, isInPlaza: qualifyPlaza(p) }
    },
  },
  {
    method: 'GET',
    pattern: /^\/posts\/([^/]+)\/comments$/,
    handler: ({ params }) => comments[params[0]] || [],
  },
  {
    method: 'POST',
    pattern: /^\/posts\/([^/]+)\/comments$/,
    handler: ({ params, data }) => {
      const id = params[0]
      const list = comments[id] || (comments[id] = [])
      const item = {
        id: 'c' + Date.now(),
        userName: mockUser.nickname,
        avatar: mockUser.avatar,
        content: data.content || '',
        createdAt: Date.now(),
      }
      list.unshift(item)
      const p = posts.find((x) => x.id === id)
      if (p) p.comments += 1
      return item
    },
  },

  /* ---------------- 食材 ---------------- */
  {
    method: 'GET',
    pattern: /^\/foods$/,
    handler: ({ data = {} }) => {
      const { category, keyword, sort = 'default', page, pageSize } = data
      let list = foods.slice()
      if (category && category !== 'all') list = list.filter((f) => f.category === category)
      if (keyword) {
        const kw = String(keyword).trim()
        list = list.filter((f) => (f.name + (f.tags || []).join('')).includes(kw))
      }
      if (sort === 'sales') list.sort((a, b) => b.sales - a.sales)
      else if (sort === 'priceAsc') list.sort((a, b) => a.price - b.price)
      else if (sort === 'priceDesc') list.sort((a, b) => b.price - a.price)
      return paginate(list.map(clone), { page, pageSize: pageSize || 20 })
    },
  },
  {
    method: 'GET',
    pattern: /^\/foods\/([^/]+)$/,
    handler: ({ params }) => {
      const f = foods.find((x) => x.id === params[0])
      if (!f) return { __error: true, code: 404, message: '商品不存在' }
      return clone(f)
    },
  },

  /* ---------------- 订单（健康食材电商） ---------------- */
  {
    method: 'POST',
    pattern: /^\/orders$/,
    handler: ({ data = {} }) => {
      const items = (data.items || []).map((it) => {
        const f = foods.find((x) => x.id === it.foodId)
        const sku = f && (f.skus || []).find((s) => s.id === it.skuId)
        const price = sku ? sku.price : f ? f.price : 0
        const qty = Math.max(1, Number(it.qty) || 1)
        return {
          foodId: it.foodId,
          name: f ? f.name : '商品',
          image: f ? f.images[0] || '' : '',
          skuId: it.skuId || '',
          skuName: sku ? sku.name : '',
          price,
          qty,
          subtotal: price * qty,
        }
      })
      const totalAmount = items.reduce((s, it) => s + it.subtotal, 0)
      if (!items.length) return { __error: true, code: 400, message: '订单中没有商品' }
      const order = {
        id: 'o' + orderSeq++,
        orderNo: 'GD' + Date.now(),
        items,
        totalAmount,
        address: data.address || { name: '', phone: '', detail: '' },
        remark: data.remark || '',
        payMethod: data.payMethod || 'wechat',
        status: 'unpaid',
        createdAt: Date.now(),
      }
      orders.unshift(order)
      return clone(order)
    },
  },
  {
    method: 'GET',
    pattern: /^\/orders$/,
    handler: ({ data = {} }) => {
      let list = orders.slice()
      if (data.status) list = list.filter((o) => o.status === data.status)
      return list.map(clone).sort((a, b) => b.createdAt - a.createdAt)
    },
  },
  {
    method: 'GET',
    pattern: /^\/orders\/([^/]+)$/,
    handler: ({ params }) => {
      const o = orders.find((x) => x.id === params[0])
      if (!o) return { __error: true, code: 404, message: '订单不存在' }
      return clone(o)
    },
  },
  {
    method: 'POST',
    pattern: /^\/orders\/([^/]+)\/pay$/,
    handler: ({ params }) => {
      const o = orders.find((x) => x.id === params[0])
      if (!o) return { __error: true, code: 404, message: '订单不存在' }
      if (o.status !== 'unpaid') return { __error: true, code: 409, message: '订单状态异常，无法支付' }
      o.status = 'paid'
      o.paidAt = Date.now()
      return clone(o)
    },
  },
  {
    method: 'POST',
    pattern: /^\/orders\/([^/]+)\/cancel$/,
    handler: ({ params }) => {
      const o = orders.find((x) => x.id === params[0])
      if (!o) return { __error: true, code: 404, message: '订单不存在' }
      if (o.status === 'done' || o.status === 'shipped') return { __error: true, code: 409, message: '该订单当前不可取消' }
      o.status = 'closed'
      o.closedAt = Date.now()
      return clone(o)
    },
  },
  {
    method: 'POST',
    pattern: /^\/orders\/([^/]+)\/ship$/,
    handler: ({ params }) => {
      const o = orders.find((x) => x.id === params[0])
      if (!o) return { __error: true, code: 404, message: '订单不存在' }
      if (o.status !== 'paid') return { __error: true, code: 409, message: '仅「待发货」订单可发货' }
      o.status = 'shipped'
      o.shippedAt = Date.now()
      return clone(o)
    },
  },
  {
    method: 'POST',
    pattern: /^\/orders\/([^/]+)\/confirm-receive$/,
    handler: ({ params }) => {
      const o = orders.find((x) => x.id === params[0])
      if (!o) return { __error: true, code: 404, message: '订单不存在' }
      if (o.status !== 'shipped') return { __error: true, code: 409, message: '订单尚未发货，无法确认收货' }
      o.status = 'done'
      o.doneAt = Date.now()
      return clone(o)
    },
  },

  /* ---------------- 小院 ---------------- */
  {
    method: 'GET',
    pattern: /^\/yards$/,
    handler: ({ data = {} }) => {
      const { type, keyword, sort = 'default', page, pageSize } = data
      let list = yards.slice()
      if (type && type !== 'all') list = list.filter((y) => y.type === type)
      if (keyword) {
        const kw = String(keyword).trim()
        list = list.filter((y) => (y.name + y.city + (y.tags || []).join('')).includes(kw))
      }
      if (sort === 'rating') list.sort((a, b) => b.rating - a.rating)
      else if (sort === 'booked') list.sort((a, b) => b.bookedCount - a.bookedCount)
      return paginate(list.map(clone), { page, pageSize: pageSize || 20 })
    },
  },
  {
    method: 'GET',
    pattern: /^\/yards\/([^/]+)$/,
    handler: ({ params }) => {
      const y = yards.find((x) => x.id === params[0])
      if (!y) return { __error: true, code: 404, message: '院子不存在' }
      return clone(y)
    },
  },
  {
    method: 'POST',
    pattern: /^\/yards\/([^/]+)\/availability$/,
    handler: ({ params, data = {} }) => {
      const y = yards.find((x) => x.id === params[0])
      if (!y) return { __error: true, code: 404, message: '院子不存在' }
      return {
        yardId: y.id,
        period: data.period || 'month',
        available: true,
        price: data.period === 'week' ? y.priceWeek : data.period === 'year' ? y.priceYear : y.priceMonth,
        note: '该时段可预定',
      }
    },
  },
  {
    method: 'POST',
    pattern: /^\/yards\/([^/]+)\/like$/,
    handler: ({ params }) => {
      const y = yards.find((x) => x.id === params[0])
      if (!y) return { __error: true, code: 404, message: '院子不存在' }
      y.liked = !y.liked
      y.likeCount = (y.likeCount || 0) + (y.liked ? 1 : -1)
      if (y.likeCount < 0) y.likeCount = 0
      return { id: y.id, liked: y.liked, likes: y.likeCount }
    },
  },
  {
    method: 'POST',
    pattern: /^\/yards\/([^/]+)\/share$/,
    handler: ({ params }) => {
      const y = yards.find((x) => x.id === params[0])
      if (!y) return { __error: true, code: 404, message: '院子不存在' }
      y.shareCount = (y.shareCount || 0) + 1
      return { id: y.id, shares: y.shareCount }
    },
  },
  {
    method: 'GET',
    pattern: /^\/yards\/([^/]+)\/comments$/,
    handler: ({ params }) => clone(yardComments[params[0]] || []),
  },
  {
    method: 'POST',
    pattern: /^\/yards\/([^/]+)\/comments$/,
    handler: ({ params, data }) => {
      const id = params[0]
      const list = yardComments[id] || (yardComments[id] = [])
      const item = {
        id: 'yc' + Date.now(),
        userName: mockUser.nickname,
        avatar: mockUser.avatar,
        content: data.content || '',
        createdAt: Date.now(),
      }
      list.unshift(item)
      const y = yards.find((x) => x.id === id)
      if (y) y.commentCount = (y.commentCount || 0) + 1
      return item
    },
  },

  /* ---------------- 预定 ---------------- */
  {
    method: 'POST',
    pattern: /^\/bookings$/,
    handler: ({ data = {} }) => {
      const y = yards.find((x) => x.id === data.yardId)
      if (!y) return { __error: true, code: 404, message: '院子不存在' }
      const booking = {
        id: 'b' + bookingSeq++,
        yardId: y.id,
        yardName: y.name,
        cover: y.cover,
        period: data.period || 'month',
        startDate: data.startDate || '',
        months: data.months || 1,
        guestName: data.guestName || '',
        guestPhone: data.guestPhone || '',
        remark: data.remark || '',
        amount:
          data.period === 'week' ? y.priceWeek : data.period === 'year' ? y.priceYear : y.priceMonth,
        status: 'pending', // 一期线下收款，后台人工确认
        createdAt: Date.now(),
      }
      bookings.unshift(booking)
      return clone(booking)
    },
  },
  {
    method: 'GET',
    pattern: /^\/bookings$/,
    handler: () => bookings.map(clone),
  },
]

let postSeq = 1100

export default function mockDispatch({ url, method = 'GET', data = {} }) {
  const m = String(method).toUpperCase()
  for (const r of routes) {
    if (r.method !== m) continue
    const match = r.pattern.exec(url)
    if (match) {
      const params = match.slice(1)
      return r.handler({ params, data, url })
    }
  }
  console.warn('[gds-mock] 未匹配到路由:', m, url)
  return { __error: true, code: 404, message: `mock 未实现的接口：${m} ${url}` }
}
