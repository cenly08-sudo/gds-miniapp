import { createSSRApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import * as fmt from './utils/format'
import './styles/global.css'

// uni-app 要求使用 createSSRApp（保证小程序端多实例隔离）
export function createApp() {
  const app = createSSRApp(App)
  app.use(createPinia())
  // 全局格式化工具：模板里直接用 {{ $fmt.formatCount(n) }} / {{ $fmt.fromNow(ts) }}
  app.config.globalProperties.$fmt = fmt
  return { app }
}
