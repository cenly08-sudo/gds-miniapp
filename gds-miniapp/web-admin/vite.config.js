import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

// Web 管理后台独立构建；复用根工程的 vue / vite 依赖（Node 会向上查找 node_modules）。
// 产物输出到 dist/web-admin，可直接上传到云开发静态网站托管。
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: fileURLToPath(new URL('../dist/web-admin', import.meta.url)),
    emptyOutDir: true,
    chunkSizeWarningLimit: 800,
  },
  server: {
    port: 5199,
    host: '127.0.0.1',
  },
})
