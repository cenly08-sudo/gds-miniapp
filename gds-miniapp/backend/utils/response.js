/**
 * 工具：返回结构化响应
 */
function ok(res, data) {
  res.json(data)
}
function fail(res, code, message) {
  res.status(code >= 400 ? code : 200).json({ code, message })
}

module.exports = { ok, fail }
