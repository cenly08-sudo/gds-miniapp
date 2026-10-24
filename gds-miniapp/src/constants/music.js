/**
 * 空间背景音乐
 *
 * ⚠️ 版权口径：这里只存「曲名 + 作者 + 可播放 URL」的元数据，
 *    不托管任何音频文件。用户自选音乐必须自行确认已获得授权，UI 上有明示。
 *
 * 平台曲库的 URL 指向公开演示音源；正式上线前需替换为已取得授权的自有资源，
 * 否则小程序提审会因「音频内容版权」被打回。
 */

/** 平台曲库（按意境分组） */
export const MUSIC_LIBRARY = [
  {
    group: '山水 · 古琴',
    tracks: [
      { id: 'm-gq-01', name: '溪山行旅', artist: '平台曲库 · 古琴', url: 'https://music.163.com/song/media/outer/url?id=0.mp3' },
      { id: 'm-gq-02', name: '平沙落雁', artist: '平台曲库 · 古琴', url: 'https://music.163.com/song/media/outer/url?id=0.mp3' },
      { id: 'm-gq-03', name: '山居吟', artist: '平台曲库 · 古琴', url: 'https://music.163.com/song/media/outer/url?id=0.mp3' },
    ],
  },
  {
    group: '田园 · 竹笛',
    tracks: [
      { id: 'm-zd-01', name: '稻香时节', artist: '平台曲库 · 竹笛', url: 'https://music.163.com/song/media/outer/url?id=0.mp3' },
      { id: 'm-zd-02', name: '牧歌晚唱', artist: '平台曲库 · 竹笛', url: 'https://music.163.com/song/media/outer/url?id=0.mp3' },
    ],
  },
  {
    group: '读书 · 白噪音',
    tracks: [
      { id: 'm-bz-01', name: '雨打芭蕉', artist: '平台曲库 · 自然音', url: 'https://music.163.com/song/media/outer/url?id=0.mp3' },
      { id: 'm-bz-02', name: '炉火闲读', artist: '平台曲库 · 自然音', url: 'https://music.163.com/song/media/outer/url?id=0.mp3' },
      { id: 'm-bz-03', name: '春水流', artist: '平台曲库 · 自然音', url: 'https://music.163.com/song/media/outer/url?id=0.mp3' },
    ],
  },
]

/** 默认背景音乐 */
export const DEFAULT_BGM = {
  id: 'm-gq-01',
  name: '溪山行旅',
  artist: '平台曲库 · 古琴',
  url: 'https://music.163.com/song/media/outer/url?id=0.mp3',
  source: 'library',
}

/** 版权提示（用户自选音乐前必须确认） */
export const MUSIC_COPYRIGHT_NOTICE =
  '你添加的音乐将由你本人承担版权责任。请确认该音频已获得合法授权，' +
  '或为你的原创作品。耕读社仅提供播放工具，不托管音频文件。'

/** 合法的外链音频 URL 校验（只放行 http/https，别把 javascript: 之类的塞进来） */
export function isValidMusicUrl(url) {
  if (!url) return false
  const s = String(url).trim()
  // 第一道：只放行 http/https，把 javascript: / data: / file: 全部挡在外面
  if (!/^https?:\/\/[^\s]+$/i.test(s)) return false
  // 第二道不再卡后缀 —— CDN 地址大多不带 .mp3，硬卡会误伤正常资源。
  // 真正的防线是先前的协议白名单 + 播放失败时的兜底提示。
  return true
}

/** 按 id 从曲库里取完整曲目 */
export function findTrack(id) {
  for (const g of MUSIC_LIBRARY) {
    const t = g.tracks.find((x) => x.id === id)
    if (t) return { ...t, source: 'library' }
  }
  return null
}
