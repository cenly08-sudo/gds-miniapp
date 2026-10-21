/**
 * 临时验证函数：云函数通道真·混元调用（node-sdk AI+，验证后可删）
 */
const tcb = require('@cloudbase/node-sdk')
const app = tcb.init({ env: tcb.SYMBOL_CURRENT_ENV })

exports.main = async (event = {}) => {
  try {
    const model = app.ai().createModel(process.env.AI_PROVIDER || 'cloudbase')
    const res = await model.streamText({
      data: {
        model: 'hy3-preview',
        messages: [
          { role: 'system', content: '你是耕读社的AI助手' },
          { role: 'user', content: '用一句话介绍耕读小院' },
        ],
        stream: true,
      },
    })
    let full = ''
    for await (const text of res.textStream) full += text
    return { ok: true, channel: 'hunyuan', reply: full }
  } catch (e) {
    return { ok: false, error: e.message || String(e) }
  }
}
