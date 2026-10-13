import { useTrackStore } from '@/store/track'

/**
 * 埋点上报：track('event_name', { ...payload })
 * 在 App 启动、关键交互（点赞/分享/下单/搜索）等处调用。
 * 优先写入 pinia store（带聚合与持久化）；store 不可用时降级为仅本地存储。
 */
export function track(event, payload = {}) {
  try {
    useTrackStore().record(event, payload)
  } catch (e) {
    // pinia 尚未就绪（理论上不会，app 已安装）时降级
    try {
      const KEY = 'gds_track_events'
      const arr = uni.getStorageSync(KEY) || []
      arr.unshift({ event, payload, ts: Date.now() })
      if (arr.length > 500) arr.length = 500
      uni.setStorageSync(KEY, arr)
    } catch (e2) {
      /* ignore */
    }
  }
}
