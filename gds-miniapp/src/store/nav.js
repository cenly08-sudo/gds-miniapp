// 当前页面路由（全局），用于让全局悬浮组件在指定页面隐藏（如客服会话页内不再显示 FAB）
import { ref } from 'vue'

export const currentRoute = ref('')

export function syncCurrentRoute() {
  try {
    const pages = getCurrentPages()
    const cur = pages[pages.length - 1]
    currentRoute.value = cur ? cur.route : ''
  } catch (e) {
    /* ignore */
  }
}
