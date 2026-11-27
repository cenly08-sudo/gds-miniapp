// 耕读社 AI 助手封装
// 微信小程序端：wx.cloud.extend.AI 直连真·混元（小程序成长计划仅允许小程序 SDK / 云开发 SDK 调用）
// 其他端（H5 / APP）：无 wx.cloud 通道，降级到本地演示回复，保证 UI 不空转
import { CLOUD_ENV } from '@/env'

const SYSTEM_PROMPT = `你是「耕读社」的 AI 助手「耕读小知」。
耕读社是以"耕读"为主题的社区内容 + 健康食材电商 + 耕读小院预定一体化小程序。
四大模块：① 我的空间（图文发帖、背景音乐）；② 耕读广场（浏览/点赞/分享任一≥10 即自动入池的内容集散地）；③ 健康食材（共港食品 + 107 种道地食材，亳州产地、勤邦检测认证，在线购买与社区团购）；④ 耕读小院（乡村院子/城市别墅/书院/分院，在线预定周/月/年，一期线下收款）。
请用亲切、简洁、中文口语化的方式回答用户关于耕读生活、健康食材、田园劳作、小院预定、社区内容的问题。不确定时如实说明，不要编造。

转人工规则：若用户的诉求明确属于需要人工后台处理的事项（例如：退款/退货纠纷、投诉与建议、账号被封禁或异常、支付与线下收款账户问题、订单加急或异常需人工介入），请在回复末尾单独追加一行标记：[转人工]。其它情况正常回答，无需加该标记。`

function isWeixinCloudAI() {
  return (
    typeof wx !== 'undefined' &&
    wx.cloud &&
    wx.cloud.extend &&
    wx.cloud.extend.AI
  )
}

function ensureCloudInit() {
  if (isWeixinCloudAI() && !wx.cloud.inited) {
    wx.cloud.init({ env: CLOUD_ENV, traceUser: false })
  }
}

// 本地演示回复（非微信端降级）
function demoReply(userText) {
  const t = (userText || '').trim()
  if (!t) return '你可以问我关于耕读生活、健康食材、耕读小院预定的问题～'
  if (/演示模式|真的.*混元|接入.*混元|demo|测试模式/.test(t.toLowerCase())) {
    return '当前这个预览环境用的是本地演示回复。在真机的微信里，我会自动接入混元大模型在线回答——你看页面右上角标着「混元在线」就是真模型，「演示模式」就是本地兜底。'
  }
  if (/你好|hi|hello|在吗|您好/.test(t.toLowerCase())) {
    return '你好呀，我是耕读小知 🌿 关于耕读生活、健康食材、小院预定的问题，我都可以聊～'
  }
  if (/食材|吃|健康|共港|药食|团购|买/.test(t)) {
    return '耕读社的健康食材主打「共港食品 + 107 种道地食材」，亳州产地直供、勤邦检测认证，支持在线购买和社区团购。你想了解哪一类食材，或者需要团购建议？'
  }
  if (/小院|院子|预定|住|度假|栖居/.test(t)) {
    return '耕读小院提供乡村院子、城市别墅、书院等多种空间，支持按周 / 月 / 年在线预定，适合周末耕读度假或长期栖居。一期预定走线下收款，你打算什么时间来体验？'
  }
  if (/耕读|种地|田园|劳作|发帖|广场|内容/.test(t)) {
    return '耕读是一种「半耕半读」的生活方式～ 你可以在「我的空间」发图文帖子，达标内容会自动进入「耕读广场」和大家分享。想记录哪段耕读时光？'
  }
  // 需人工处理的事项：带上 [转人工] 标记，前端会自动弹出转接横幅
  if (/退款|退货|投诉|加急|异常|支付|账号|封禁/.test(t)) {
    return '这类问题需要人工客服在后台为你处理，我先帮你转接一下，请稍候～\n[转人工]'
  }
  if (/转人工|人工客服|真人客服|找人工|接人工|要人工|人工服务/.test(t)) {
    return '好的，这就为你转接人工客服～\n[转人工]'
  }
  return '（本地演示回复）我是耕读小知。在真机微信里我会接入混元大模型在线回答。你可以问我「有什么健康食材」或「怎么预定小院」；需要真人帮忙直接说「转人工」即可。'
}

// 演示模式：逐字吐出，模拟流式打字
async function demoStream(history, onToken) {
  const reply = demoReply(history[history.length - 1]?.content || '')
  let full = ''
  const chars = Array.from(reply)
  for (let i = 0; i < chars.length; i++) {
    full += chars[i]
    if (onToken) onToken(chars[i], full)
    await new Promise((r) => setTimeout(r, 16))
  }
  return full
}

// 主入口
// history: [{ role: 'user' | 'assistant', content: string }]
// onToken(chunk, full): 流式回调（微信端与演示模式都会触发）
export async function chatWithAI(history, onToken) {
  const messages = [{ role: 'system', content: SYSTEM_PROMPT }, ...history]
  if (isWeixinCloudAI()) {
    ensureCloudInit()
    try {
      const model = wx.cloud.extend.AI.createModel('cloudbase')
      const res = await model.streamText({
        data: { model: 'hy3-preview', messages, stream: true },
      })
      let full = ''
      for await (const text of res.textStream) {
        full += text
        if (onToken) onToken(text, full)
      }
      return full
    } catch (e) {
      console.error('[ai] 混元调用失败，降级演示回复', e)
      return demoStream(history, onToken)
    }
  }
  return demoStream(history, onToken)
}

// 当前通道：'hunyuan' = 真混元在线；'demo' = 本地演示
export function aiChannelLabel() {
  return isWeixinCloudAI() ? 'hunyuan' : 'demo'
}
