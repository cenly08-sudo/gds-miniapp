/**
 * 本地占位图池
 *
 * 为什么集中一份：
 *   原先 8 个文件各自 `Array.from({ length: 40 }, ...)` 复制粘贴同一行，
 *   改张数要改 8 处，漏一处就是「图片 404 空白」。现在只在这里改。
 *
 * 为什么是 20 张而不是 40：
 *   占位图是主包里最大的一块非代码资产（40 张约 284KB）。这些图本身已经
 *   压得很紧 —— 实测用 q75 重编码反而变大、q55 也只有 10% 收益（JPEG 对
 *   硬边文字不友好），压不动，只能减量。
 *   所有取用点都是 `MOCK_POOL[hash % MOCK_POOL.length]`，减量不会越界；
 *   20 张足够让列表和详情不出现明显重复。
 *
 * 上线后：真实商品图走 CDN / 云存储，这块整体从包里消失（约 280KB）。
 */

/** 仓库里实际存在的占位图张数（static/mock/ph-01.jpg ... ph-20.jpg） */
export const PLACEHOLDER_COUNT = 20

export const MOCK_POOL = Array.from(
  { length: PLACEHOLDER_COUNT },
  (_, i) => `/static/mock/ph-${String(i + 1).padStart(2, '0')}.jpg`
)

/** 按任意种子稳定取一张（同一 seed 永远同一张，避免每次渲染跳图） */
export const poolAt = (seed, offset = 0) => {
  const n = Number(seed)
  const base = Number.isFinite(n) ? Math.abs(n) : 0
  return MOCK_POOL[(base + offset) % MOCK_POOL.length]
}

export default MOCK_POOL
