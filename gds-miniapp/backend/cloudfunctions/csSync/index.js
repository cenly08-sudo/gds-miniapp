/**
 * 微信云函数：AI 客服咨询记录的云端留存（按账号跨设备）
 *
 * 集合：
 *   cs_sessions  当前会话，每用户一篇（_id = 'cs_' + OPENID）
 *   cs_archives  已清空的历史会话存档（按 _openid 归档，清空不丢记录）
 *
 * 入参 / 动作：
 *   { action:'save',     messages:[{role,content,needHuman?}], humanTransferred? }
 *   { action:'load' }
 *   { action:'clear' }                     // 归档当前会话 → 清空当前对话
 *   { action:'archives' }                  // 历史会话摘要列表
 *   { action:'archive', archiveId }        // 某条存档全文
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const SESSIONS = 'cs_sessions'
const ARCHIVES = 'cs_archives'
const MAX_MSGS = 300       // 单会话最多保留条数（防止文档过大）
const MAX_CONTENT = 2000   // 单条消息最大字符数

/** 只保留 role/content，剔除流式占位等字段，并做条数/长度截断 */
function sanitize(messages) {
  if (!Array.isArray(messages)) return []
  return messages
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-MAX_MSGS)
    .map((m) => ({
      role: m.role,
      content: m.content.slice(0, MAX_CONTENT),
      ...(m.needHuman ? { needHuman: true } : {}),
    }))
}

async function ensureCollection(name) {
  try {
    await db.createCollection(name)
  } catch (e) {
    /* 已存在则忽略 */
  }
}

exports.main = async (event) => {
  const { action } = event || {}
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) return { ok: false, code: 401, message: '无法识别用户身份' }
  const sessionId = 'cs_' + OPENID

  try {
    if (action === 'save') {
      await ensureCollection(SESSIONS)
      const messages = sanitize(event.messages)
      const now = Date.now()
      const cur = await db.collection(SESSIONS).doc(sessionId).get().catch(() => null)
      const createdAt = (cur && cur.data && cur.data.created_at) || now
      await db.collection(SESSIONS).doc(sessionId).set({
        data: {
          _id: sessionId,
          messages,
          human_transferred: !!event.humanTransferred,
          msg_count: messages.length,
          created_at: createdAt,
          updated_at: now,
        },
      })
      return { ok: true, updatedAt: now, count: messages.length }
    }

    if (action === 'load') {
      await ensureCollection(SESSIONS)
      const res = await db.collection(SESSIONS).doc(sessionId).get().catch(() => null)
      const d = res && res.data
      if (!d) return { ok: true, messages: [], sessionId: null }
      return { ok: true, messages: d.messages || [], sessionId, updatedAt: d.updated_at }
    }

    if (action === 'clear') {
      await ensureCollection(SESSIONS)
      await ensureCollection(ARCHIVES)
      const res = await db.collection(SESSIONS).doc(sessionId).get().catch(() => null)
      const messages = sanitize((res && res.data && res.data.messages) || [])
      let archived = 0
      if (messages.length) {
        await db.collection(ARCHIVES).add({
          data: {
            _openid: OPENID,
            messages,
            msg_count: messages.length,
            start_at: (res && res.data && res.data.created_at) || Date.now(),
            end_at: Date.now(),
            created_at: Date.now(),
          },
        })
        archived = messages.length
      }
      await db.collection(SESSIONS).doc(sessionId).set({
        data: {
          _id: sessionId,
          messages: [],
          human_transferred: false,
          msg_count: 0,
          created_at: Date.now(),
          updated_at: Date.now(),
        },
      })
      return { ok: true, archived }
    }

    if (action === 'archives') {
      await ensureCollection(ARCHIVES)
      const res = await db
        .collection(ARCHIVES)
        .where({ _openid: OPENID })
        .orderBy('end_at', 'desc')
        .limit(30)
        .get()
      const list = (res.data || []).map((a) => ({
        id: a._id,
        msgCount: a.msg_count || (a.messages || []).length,
        startAt: a.start_at,
        endAt: a.end_at,
        lastMessage:
          a.messages && a.messages.length
            ? a.messages[a.messages.length - 1].content.slice(0, 40)
            : '',
      }))
      return { ok: true, list }
    }

    if (action === 'archive') {
      await ensureCollection(ARCHIVES)
      const res = await db.collection(ARCHIVES).doc(event.archiveId).get().catch(() => null)
      if (!res || !res.data || res.data._openid !== OPENID) {
        return { ok: false, code: 404, message: '记录不存在' }
      }
      return {
        ok: true,
        messages: res.data.messages || [],
        startAt: res.data.start_at,
        endAt: res.data.end_at,
      }
    }
  } catch (e) {
    console.error('[csSync] error', e)
    return { ok: false, code: 500, message: e && e.message ? e.message : String(e) }
  }

  return { ok: false, code: 400, message: '未知操作: ' + action }
}
