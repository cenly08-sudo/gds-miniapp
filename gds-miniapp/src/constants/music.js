/**
 * 空间背景音乐
 *
 * ⚠️ 版权口径：首批平台曲库仅收录已取得授权、并上传到生产 COS 的音频。
 *    其他用户自选音乐仍需自行确认已获得授权，UI 上有明示。
 *
 * 平台曲库 URL 指向生产 COS 对象，曲目元数据与授权状态随代码一并维护。
 */

/** 首批平台曲库：已获授权并上传至生产 COS 的音乐 */
export const MUSIC_LIBRARY = [
  {
    group: '院落 · 慢时光',
    tracks: [
      {
        id: 'bgm-yard-03',
        name: '院落慢时光',
        artist: 'The Cynic Project',
        originalTitle: 'Vaporware',
        license: 'CC0-1.0',
        licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
        sourcePage: 'https://opengameart.org/content/calm-piano-1-vaporware',
        url: 'https://gds-ugc2-1329086304.cos.ap-guangzhou.myqcloud.com/ugc/audio/2026/11/bgm_419d8d8ec069.mp3',
        source: 'library',
        licensed: true,
      },
    ],
  },
  {
    group: '田园 · 花园日常',
    tracks: [
      {
        id: 'bgm-garden-01',
        name: '花园日常',
        artist: 'Kistol',
        originalTitle: 'Bluebonnet',
        license: 'CC0-1.0',
        licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
        sourcePage: 'https://opengameart.org/content/bluebonnet',
        url: 'https://gds-ugc2-1329086304.cos.ap-guangzhou.myqcloud.com/ugc/audio/2026/11/bgm_d6190ad8fd37.mp3',
        source: 'library',
        licensed: true,
      },
    ],
  },
  {
    group: '读书 · 温柔时光',
    tracks: [
      {
        id: 'bgm-gentle-02',
        name: '温柔时光',
        artist: 'Kistol',
        originalTitle: 'Forget Me Not',
        license: 'CC0-1.0',
        licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
        sourcePage: 'https://opengameart.org/content/forget-me-not',
        url: 'https://gds-ugc2-1329086304.cos.ap-guangzhou.myqcloud.com/ugc/audio/2026/11/bgm_607bdf834306.mp3',
        source: 'library',
        licensed: true,
      },
    ],
  },
]

/** 空间、发帖与小院共用同一份曲目和默认值。 */
export const MUSIC_TRACKS = MUSIC_LIBRARY.flatMap((group) => group.tracks)
export const DEFAULT_BGM = { ...MUSIC_TRACKS[0] }

/** 版权提示（用户自选音乐前必须确认） */
export const MUSIC_COPYRIGHT_NOTICE =
  '平台曲库音乐已取得授权；你上传或添加的自有音乐，请确认已获得合法授权，' +
  '或为你的原创作品，并自行承担相应版权责任。'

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
  const track = MUSIC_TRACKS.find((item) => item.id === id)
  return track ? { ...track } : null
}

// 仅替换旧版本明确使用过的演示音源，不改动用户自己的音频地址。
const LEGACY_TRACK_IDS = {
  'm-gq-01': 'bgm-yard-03', 'm-gq-02': 'bgm-yard-03', 'm-gq-03': 'bgm-yard-03',
  'm-zd-01': 'bgm-garden-01', 'm-zd-02': 'bgm-garden-01',
  'm-bz-01': 'bgm-gentle-02', 'm-bz-02': 'bgm-gentle-02', 'm-bz-03': 'bgm-gentle-02',
  'bgm-001': 'bgm-yard-03', 'bgm-002': 'bgm-garden-01',
  'bgm-003': 'bgm-gentle-02', 'bgm-004': 'bgm-garden-01', 'bgm-010': 'bgm-yard-03',
}
const LEGACY_TRACK_URLS = {
  'https://cdn.gengdushe.com/bgm/shanwu.mp3': 'bgm-yard-03',
  'https://cdn.gengdushe.com/bgm/fenxiang.mp3': 'bgm-gentle-02',
  'https://cdn.gengdushe.com/bgm/ehai.mp3': 'bgm-garden-01',
}

/** 兼容历史音源、院子的 URL 字符串和完整曲目对象；关闭状态保持关闭。 */
export function resolveMusic(value) {
  if (!value) return null
  const audio = typeof value === 'string' ? { url: value.trim() } : value
  if (typeof audio !== 'object' || audio.source === 'none') return null
  const url = typeof audio.url === 'string' ? audio.url.trim() : ''
  const track = MUSIC_TRACKS.find((item) => item.url === url || item.id === audio.id)
  if (track) return { ...track }

  const legacyUrl = LEGACY_TRACK_URLS[url]
  const placeholder = /^https?:\/\/music\.163\.com\/song\/media\/outer\/url\?id=[0-3]\.mp3$/i.test(url)
  const legacyId = (!url || placeholder || audio.source === 'library') && LEGACY_TRACK_IDS[audio.id]
  if (legacyUrl || legacyId || placeholder) {
    return findTrack(legacyUrl || legacyId || DEFAULT_BGM.id)
  }
  if (!url) return null
  return { ...audio, url, name: audio.name || '自选音乐', source: audio.source || 'custom' }
}
