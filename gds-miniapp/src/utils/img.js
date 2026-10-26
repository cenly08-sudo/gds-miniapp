/**
 * 图片兜底工具
 *
 * 背景：商品图将来会走 COS/CDN（USE_UPLOAD=true）。一旦某个 key 失效、
 *      域名没配好或审核把图下架，<image> 会渲染成空白块，用户看到的是
 *      「商品没图」而不是「图挂了」。这里统一兜底到本地占位图。
 *
 * 用法：
 *   import { FALLBACK_IMG, pickFallback } from '@/utils/img'
 *   <image :src="cover" @error="onErr" />
 */

/** 随包占位图池（与 src/static/mock/ph-*.jpg 对应） */
const POOL = Array.from({ length: 40 }, (_, i) => `/static/mock/ph-${String(i + 1).padStart(2, '0')}.jpg`)

/** 默认兜底图（不传 seed 时用） */
export const FALLBACK_IMG = POOL[0]

const seedHash = (s) => {
  let h = 0
  for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

/**
 * 按 seed 稳定取一张兜底图（同一商品每次拿到同一张，不会闪烁）
 * @param {string} seed 一般传商品 id
 */
export function pickFallback(seed) {
  return POOL[seedHash(seed || 'gds') % POOL.length]
}

/** 占位图池（导出给数据填充用） */
export const IMG_POOL = POOL
