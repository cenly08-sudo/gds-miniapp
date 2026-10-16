// 极简静态服务器：serve H5 构建产物，带 SPA history fallback
// 用法: node serve-h5.cjs [port] [distDir]
const http = require('http')
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '../dist/build/h5d')
const PORT = parseInt(process.argv[2] || '8848', 10)

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4'
}

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent((req.url || '/').split('?')[0])
  if (urlPath === '/') urlPath = '/index.html'

  // 防目录穿越
  const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '')
  let filePath = path.join(ROOT, safePath)

  // 不存在或非文件 -> SPA fallback 到 index.html
  const exists = fs.existsSync(filePath) && fs.statSync(filePath).isFile()
  if (!exists) {
    filePath = path.join(ROOT, 'index.html')
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('404 Not Found')
      return
    }
    const ext = path.extname(filePath).toLowerCase()
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    })
    res.end(data)
  })
})

server.listen(PORT, '0.0.0.0', () => {
  console.log('[serve-h5] serving ' + ROOT)
  console.log('[serve-h5] LAN:  http://192.168.1.5:' + PORT)
  console.log('[serve-h5] Local: http://127.0.0.1:' + PORT)
})
