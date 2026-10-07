import { defineConfig } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'

// 耕读社 · uni-app 构建配置
// 说明：sass 1.77+ 会对旧版 JS API 发告警，这里显式静默，避免构建日志刷屏。
export default defineConfig({
  plugins: [uni()],
  css: {
    preprocessorOptions: {
      scss: {
        silenceDeprecations: ['legacy-js-api'],
      },
    },
  },
})
