// 生成演示二维码 PNG
// 用法: node gen-qr.cjs [url] [outfile]
const path = require('path')
const fs = require('fs')
const qrcode = require('qrcode')

const URL = process.argv[2] || 'http://192.168.1.5:8848'
const OUT = path.resolve(__dirname, '..', process.argv[3] || 'preview-h5-qr.png')

qrcode.toFile(
  OUT,
  URL,
  { errorCorrectionLevel: 'M', type: 'png', width: 520, margin: 2, color: { dark: '#1a1a2e', light: '#ffffff' } },
  (err) => {
    if (err) {
      console.error('QR ERR', err)
      process.exit(1)
    }
    console.log('QR written:', OUT)
    console.log('QR bytes:', fs.statSync(OUT).size)
    console.log('QR url  :', URL)
  }
)
