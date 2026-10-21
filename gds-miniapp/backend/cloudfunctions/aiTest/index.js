/**
 * 临时验证函数：云函数通道真·混元调用（node-sdk AI+，验证后可删）
 */
const tcb = require('@cloudbase/node-sdk')
const app = tcb.init({ env: tcb.SYMBOL_CURRENT_ENV })

exports.main = async (event = {}) => {
  try {
    // 生图探针：event.mode === 'image'
    if (event.mode === 'image') {
      const imgModel = app.ai().createModel('hunyuan-image')
      const img = await imgModel.generateImage({
        model: 'hunyuan-image',
        prompt: event.prompt || '一幅水墨画风格的农耕小院，院前稻田金黄，一名农人荷锄而立，远山如黛',
      })
      return { ok: true, channel: 'hunyuan-image', data: img }
    }
    // 生文探针（默认）
    const model = app.ai().createModel(event.aiProvider || 'cloudbase')
    const res = await model.streamText({
      model: 'hy3-preview',
      messages: [
        { role: 'system', content: '你是耕读社的AI助手' },
        { role: 'user', content: '用一句话介绍耕读小院' },
      ],
    })
    let full = ''
    for await (const text of res.textStream) full += text
    return { ok: true, channel: 'hunyuan', reply: full }
  } catch (e) {
    return { ok: false, error: e.message || String(e) }
  }
}
