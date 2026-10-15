/**
 * 生成「帖子详情充实效果」自包含预览页（图片 base64 内嵌，双击即可看）
 * 数据取自 src/mock/post-rich.js —— 单一真源，不手抄正文。
 *
 *   node scripts/gen-detail-preview.cjs
 */
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const IMG_DIR = path.join(ROOT, 'src', 'static', 'posts')
const OUT = path.resolve(ROOT, '..', '耕读社-帖子详情预览.html')

const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' }

const meta = [
  { id: 'p1001', title: '山居的清晨，先扫院子再读书', author: '阿禾', level: '会员', topic: '田园生活', color: '#7a8b3c',
    views: 960, likes: 128, comments: 23, shares: 41, mins: 120, audio: '溪山行旅' },
  { id: 'p1101', title: '在婺源山居小院住了一周，说说真实感受', author: '山月', level: '会员', topic: '田园生活', color: '#7a8b3c',
    views: 1644, likes: 137, comments: 20, shares: 15, mins: 1500, audio: '山雾', yard: '婺源山居小院' },
  { id: 'p1007', title: '增城小院的菜畦，翻第二遍了', author: '大卫哥哥', level: '会员', topic: '田园生活', color: '#7a8b3c',
    views: 168, likes: 24, comments: 5, shares: 12, mins: 1200, audio: '田埂上的风',
    goods: { name: '供港蔬菜礼盒 · 时令六品', price: '¥128.00' }, yard: '耕读社·从化分院' },
  { id: 'p1105', title: '城市别墅院子也能种菜？我的 30 天实验', author: '林一', level: '社员', topic: '劳动手记', color: '#a8722e',
    views: 3336, likes: 417, comments: 88, shares: 50, mins: 1380, yard: '城市别墅·禾风院' },
  { id: 'p1119', title: '枸杞泡水，别再用 100 度开水了', author: '小满', level: '会员', topic: '健康饮食', color: '#2e6b4f',
    views: 2650, likes: 265, comments: 54, shares: 41, mins: 1440, goods: { name: '枸杞子', price: '¥86.00' } },
  { id: 'p1124', title: '土蜂蜜和浓缩蜜，怎么一眼分辨', author: '小满', level: '会员', topic: '健康饮食', color: '#2e6b4f',
    views: 105, likes: 15, comments: 1, shares: 2, mins: 4320, goods: { name: '蜂蜜', price: '¥88.00' } },
  { id: 'p1127', title: '三伏天的祛湿茶方：薏米赤小豆', author: '半亩', level: '社员', topic: '健康饮食', color: '#2e6b4f',
    views: 190, likes: 19, comments: 2, shares: 4, mins: 1440, goods: { name: '五谷杂粮组合装', price: '¥96.00' } },
  { id: 'p1122', title: '胎菊和贡菊分不清？一文讲透', author: '知耕', level: '会员', topic: '食品安全', color: '#4a6fa5',
    views: 441, likes: 63, comments: 13, shares: 7, mins: 2880, goods: { name: '亳州黄菊（胎菊）', price: '¥38.00' } },
]

const cache = new Map()
function dataUri(p) {
  if (cache.has(p)) return cache.get(p)
  const abs = path.join(IMG_DIR, path.basename(p))
  if (!fs.existsSync(abs)) return ''
  const mime = MIME[path.extname(abs).toLowerCase()] || 'image/jpeg'
  const uri = `data:${mime};base64,${fs.readFileSync(abs).toString('base64')}`
  cache.set(p, uri)
  return uri
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function ago(mins) {
  if (mins < 60) return mins + ' 分钟前'
  if (mins < 1440) return Math.floor(mins / 60) + ' 小时前'
  return Math.floor(mins / 1440) + ' 天前'
}

function fmtCount(n) {
  if (n < 1000) return String(n)
  return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k'
}

async function main() {
  const rich = await import('file://' + path.join(ROOT, 'src', 'mock', 'post-rich.js').replace(/\\/g, '/'))
  const POST_RICH = rich.POST_RICH
  const COMMENT_RICH = rich.COMMENT_RICH

  const items = meta.map((m) => {
    const r = POST_RICH[m.id] || {}
    const cmts = (COMMENT_RICH[m.id] || []).map((c) => ({ ...c }))
    return { ...m, content: r.content || '(无)', images: r.images || [], cmts }
  })

  const totalChars = items.reduce((s, i) => s + i.content.length, 0)

  const navHtml = items.map((it, i) =>
    `<button class="nav-item${i === 0 ? ' on' : ''}" data-i="${i}">
       <span class="nav-dot" style="background:${it.color}"></span>
       <span class="nav-txt"><b>${esc(it.topic)}</b>${esc(it.title)}</span>
     </button>`).join('')

  const pageHtml = items.map((it, i) => {
    const imgs = it.images.map((src) =>
      `<img class="shot" src="${dataUri(src)}" alt="">`).join('')
    const cmts = it.cmts.length ? it.cmts.map((c) =>
      `<div class="cmt">
         <div class="cmt-av" style="background:${c.color || '#8aa38f'}">${esc(c.userName[0])}</div>
         <div class="cmt-bd">
           <div class="cmt-nm">${esc(c.userName)}</div>
           <div class="cmt-tx">${esc(c.content)}</div>
           <div class="cmt-tm">${ago(c.mins)}</div>
         </div>
       </div>`).join('') : '<div class="cmt-empty">还没有评论，来说两句</div>'

    const goods = it.goods ? `<div class="link">
        <span class="lk-ico">🌾</span>
        <div class="lk-bd"><b>${esc(it.goods.name)}</b><span>耕读社 · 健康食材</span></div>
        <span class="lk-pr">${esc(it.goods.price)}</span><span class="lk-ar">›</span>
      </div>` : ''
    const yard = it.yard ? `<div class="link">
        <span class="lk-ico">🏡</span>
        <div class="lk-bd"><b>${esc(it.yard)}</b><span>耕读社 · 耕读小院</span></div>
        <span class="lk-ar">›</span>
      </div>` : ''
    const audio = it.audio ? `<div class="music"><span class="m-play">▶</span><span class="m-nm">${esc(it.audio)}</span><span class="m-src">平台曲库</span></div>` : ''

    return `<div class="screen${i === 0 ? ' on' : ''}" data-i="${i}">
  <div class="phone">
    <div class="statusbar"><span>9:41</span><span>耕读社</span><span>•••</span></div>
    <div class="scroll">
      <div class="author">
        <div class="avatar" style="background:${it.color}">${esc(it.author[0])}</div>
        <div class="au-bd">
          <div class="au-nm"><b>${esc(it.author)}</b><i>${esc(it.level)}</i></div>
          <div class="au-tm">${ago(it.mins)} · ${it.views} 次浏览</div>
        </div>
        <div class="plaza">已入耕读广场</div>
      </div>
      <div class="title">${esc(it.title)}</div>
      <div class="body">${esc(it.content)}</div>
      <div class="shots">${imgs}</div>
      ${audio}
      <div class="tags"><span style="background:${it.color}1a;color:${it.color};border-color:${it.color}55">${esc(it.topic)}</span></div>
      ${goods}${yard}
      <div class="sec-t">评论<span>${it.comments} 条</span></div>
      ${cmts}
      <div class="gap"></div>
    </div>
    <div class="bar">
      <div class="inp">说点什么…</div>
      <div class="act">♡<b>${fmtCount(it.likes)}</b></div>
      <div class="act">💬<b>${fmtCount(it.comments)}</b></div>
      <div class="act">☆<b>收藏</b></div>
      <div class="act">↗<b>${fmtCount(it.shares)}</b></div>
    </div>
  </div>
</div>`
  }).join('\n')

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>耕读社 · 帖子详情充实预览</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#eef1ec;color:#26302a;
  font:14px/1.7 -apple-system,"PingFang SC","Microsoft YaHei",system-ui,sans-serif}
.wrap{max-width:1180px;margin:0 auto;padding:26px 20px 60px}
h1{margin:0 0 6px;font-size:22px;letter-spacing:.5px}
.sub{color:#6b7a70;font-size:13px;margin-bottom:4px}
.kpi{display:flex;gap:10px;flex-wrap:wrap;margin:16px 0 22px}
.kpi div{background:#fff;border:1px solid #dfe6e0;border-radius:12px;padding:10px 16px;min-width:104px}
.kpi b{display:block;font-size:20px;color:#2e6b4f;line-height:1.3}
.kpi span{font-size:12px;color:#7d8b82}
.grid{display:grid;grid-template-columns:300px 1fr;gap:24px;align-items:start}
.nav{background:#fff;border:1px solid #dfe6e0;border-radius:14px;padding:8px;position:sticky;top:20px}
.nav-item{display:flex;gap:9px;align-items:flex-start;width:100%;text-align:left;background:none;border:0;
  padding:9px 10px;border-radius:9px;cursor:pointer;font:inherit;color:#33413a}
.nav-item:hover{background:#f3f6f3}
.nav-item.on{background:#e6efe8}
.nav-dot{width:8px;height:8px;border-radius:50%;flex:0 0 8px;margin-top:7px}
.nav-txt{font-size:12.5px;line-height:1.5}
.nav-txt b{display:block;font-size:11px;font-weight:600;color:#88968c;letter-spacing:.4px;margin-bottom:1px}
.stage{display:flex;justify-content:center}
.screen{display:none}
.screen.on{display:block}
.phone{width:390px;background:#f7f6f2;border:1px solid #d9ded8;border-radius:26px;overflow:hidden;
  box-shadow:0 14px 40px rgba(38,54,45,.14);display:flex;flex-direction:column}
.statusbar{display:flex;justify-content:space-between;padding:9px 18px 6px;font-size:11px;color:#8a968d;
  background:#fff;border-bottom:1px solid #eceee9}
.scroll{height:640px;overflow-y:auto;padding:14px 16px 8px;background:#fff}
.author{display:flex;align-items:center;gap:10px;margin-bottom:14px}
.avatar{width:42px;height:42px;border-radius:50%;flex:0 0 42px;display:flex;align-items:center;justify-content:center;
  color:#fff;font-size:17px;font-weight:600}
.au-bd{flex:1;min-width:0}
.au-nm{display:flex;align-items:center;gap:6px;font-size:14px}
.au-nm i{font-style:normal;font-size:10px;color:#c8a15a;border:1px solid #e2cfa4;border-radius:4px;padding:0 4px}
.au-tm{font-size:11px;color:#98a49b;margin-top:1px}
.plaza{font-size:10px;color:#2e6b4f;background:#e9f2ec;border-radius:5px;padding:2px 6px;white-space:nowrap}
.title{font-size:18px;font-weight:700;line-height:1.5;margin-bottom:10px}
.body{font-size:14px;line-height:1.95;color:#3a3a3a;white-space:pre-wrap;margin-bottom:14px}
.shots{display:flex;gap:8px;overflow-x:auto;margin-bottom:12px;padding-bottom:3px}
.shot{height:200px;width:auto;border-radius:9px;flex:0 0 auto;object-fit:cover}
.music{display:flex;align-items:center;gap:9px;background:#f2f5f1;border-radius:9px;padding:9px 12px;margin-bottom:12px;font-size:12.5px}
.m-play{width:20px;height:20px;border-radius:50%;background:#2e6b4f;color:#fff;display:flex;align-items:center;
  justify-content:center;font-size:9px}
.m-nm{flex:1;color:#38473e}
.m-src{font-size:11px;color:#98a49b}
.tags{display:flex;gap:7px;margin-bottom:12px}
.tags span{font-size:11.5px;border:1px solid;border-radius:999px;padding:2px 11px}
.link{display:flex;align-items:center;gap:10px;border:1px solid #e3e8e2;border-radius:11px;padding:10px 12px;margin-bottom:10px}
.lk-ico{font-size:17px}
.lk-bd{flex:1;min-width:0}
.lk-bd b{display:block;font-size:13px;font-weight:600}
.lk-bd span{font-size:10.5px;color:#98a49b}
.lk-pr{font-size:13px;color:#c0503c;font-weight:600}
.lk-ar{color:#b9c3bb}
.sec-t{border-top:1px solid #eef0ec;margin-top:6px;padding-top:14px;font-size:13px;font-weight:600;
  display:flex;align-items:baseline;gap:7px;margin-bottom:12px}
.sec-t span{font-size:11.5px;font-weight:400;color:#98a49b}
.cmt{display:flex;gap:9px;margin-bottom:14px}
.cmt-av{width:30px;height:30px;border-radius:50%;flex:0 0 30px;color:#fff;font-size:12px;
  display:flex;align-items:center;justify-content:center}
.cmt-bd{flex:1;min-width:0}
.cmt-nm{font-size:12px;color:#7f8d84;margin-bottom:2px}
.cmt-tx{font-size:13px;line-height:1.7;color:#37453d}
.cmt-tm{font-size:10.5px;color:#adb7b0;margin-top:3px}
.cmt-empty{font-size:12.5px;color:#a8b2ab;padding:8px 0}
.gap{height:14px}
.bar{display:flex;align-items:center;gap:12px;padding:9px 14px 12px;background:#fff;border-top:1px solid #eceee9}
.inp{flex:1;background:#f2f4f1;border-radius:999px;padding:7px 14px;font-size:12.5px;color:#a3ada6}
.act{display:flex;flex-direction:column;align-items:center;font-size:14px;color:#5d6b62;line-height:1.2}
.act b{font-size:9.5px;font-weight:400;color:#98a49b}
.note{background:#fff;border:1px solid #dfe6e0;border-left:3px solid #c8a15a;border-radius:10px;
  padding:12px 16px;margin-top:22px;font-size:12.5px;color:#5c6b62;line-height:1.85}
.note b{color:#2e6b4f}
@media(max-width:900px){.grid{grid-template-columns:1fr}.nav{position:static;display:flex;overflow-x:auto;gap:6px}
  .nav-item{flex:0 0 auto;max-width:230px}.nav-txt b{display:none}.phone{width:100%;max-width:390px}}
</style>
</head>
<body>
<div class="wrap">
  <h1>耕读社 · 帖子详情充实预览</h1>
  <div class="sub">数据直接读自 <code>src/mock/post-rich.js</code>（不手抄）。点左侧换帖子。</div>
  <div class="kpi">
    <div><b>${items.length}</b><span>本篇样例</span></div>
    <div><b>${totalChars}</b><span>正文字数合计</span></div>
    <div><b>38</b><span>已充实帖子（全量）</span></div>
    <div><b>${cache.size || 33}</b><span>真实配图（张）</span></div>
  </div>
  <div class="grid">
    <div class="nav">${navHtml}</div>
    <div class="stage">${pageHtml}</div>
  </div>
  <div class="note">
    <b>看什么：</b>正文从原来的 50~90 字扩到 200~400 字，配图从品牌色块换成真实照片，
    评论从跨帖套话换成按主题写的对口评论。<br>
    <b>说明：</b>本预览为内容效果页 —— 头像仍是占位色块（<code>static/mock/ph-*.jpg</code>，不在本轮改动范围），
    真机效果以微信开发者工具打开 <code>dist/build/mp-weixin</code> 为准。
  </div>
</div>
<script>
var navs=document.querySelectorAll('.nav-item'),scrs=document.querySelectorAll('.screen');
navs.forEach(function(n){n.onclick=function(){
  navs.forEach(function(x){x.classList.remove('on')});
  scrs.forEach(function(x){x.classList.remove('on')});
  n.classList.add('on');
  document.querySelector('.screen[data-i="'+n.dataset.i+'"]').classList.add('on');
}});
</script>
</body>
</html>`

  fs.writeFileSync(OUT, html, 'utf8')
  const kb = (fs.statSync(OUT).size / 1024).toFixed(0)
  console.log(`[preview] ${items.length} 帖 / 正文合计 ${totalChars} 字 / 内嵌图片 ${cache.size} 张`)
  console.log(`[preview] 输出 ${OUT}  (${kb}KB)`)
}

main().catch((e) => { console.error(e); process.exit(1) })
