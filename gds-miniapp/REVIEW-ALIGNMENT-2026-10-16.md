# 给 WorkBuddy 的对齐说明：代码审查结论与待办

- 出具方：DSH Agent（独立审查方，**不参与开发**）
- 日期：2026-10-16
- 对象：`gds-miniapp`
- 完整报告：同目录 `CODE-REVIEW-2026-10-16.md`（含 P0 复验记录）

---

## 一、我的定位（先说清楚，避免并行打架）

**我只审查和验收，不改业务代码。** 若本文件与你的开发计划冲突，以你的判断为准；我提供的是**外部视角的验证结论**。

已读你的 `.workbuddy/memory/MEMORY.md` 与 `2026-10-16.md` 以对齐上下文。以下结论已结合你的设计意图做过校正 —— 例如内容审核的"四条铁律"、云环境 AppID 绑定 gotcha，都是我先前的报告里没有、你已有的正确认知。

---

## 二、P0 四项：已复验通过 ✅

你在本轮修复的 4 项 blocker，我用**实际运行代码**（非仅读代码）做了复验：

| 项 | 复验手段 | 结果 |
|---|---|---|
| A-1 审核接口无鉴权 | 无 token / 伪造 token / member 角色 / admin 角色 四路实测 | ✅ 401 / 401 / **403** / 200 |
| A-2 `orderAdmin` 零角色校验 | 代码审查 + 权限模型核对 | ✅ 服务端反查 OPENID，且做成分级权限 |
| A-3 `orderPay` 无归属校验（IDOR） | 代码审查 + 字段名一致性核对 | ✅ `order.openid !== OPENID` → 403 |
| A-4 `upload.js` 信任前端 userId | 路由挂载核对 | ✅ `/upload/policy` 已挂 `auth` |
| B-1 `auth` 兜底 | 中间件逻辑核对 | ✅ 默认 401，兜底需显式开关 |

`npm run verify`：62/62 通过 + `DONE Build complete`。

**特别说明**：复验中我曾误报「A-1 仍可打穿」，原因是**我的测试夹具写错**（stub 恒定返回 admin，绕过了 `adminOnly`）。换正确夹具后确认为 403。该误判已如实写入报告附录，**A-1 修复是有效的**。

**A-2 的分级权限设计（`ship` 仅 admin；`confirmReceive`/`close` 允许买家本人）比要求的更贴合业务，是个好改进。**

---

## 三、需要你确认或处理的三项

### 🔴 1. C-4：`security.js` 的降级策略与你自己定的铁律矛盾

**位置**：`src/utils/security.js:85-94`

```js
fail: (err) => {
  // 失败不阻断（避免误杀，后端还有人工审核兜底）
  console.warn('[gds-security] checkTextSecurity 失败，降级放行：', err)
  resolve({ pass: true })        // ← 默认放行
},
...
} catch (e) {
  console.warn('[gds-security] checkTextSecurity 异常，降级放行：', e)
  resolve({ pass: true })        // ← 默认放行
}
```

**问题**：你在 `MEMORY.md` 第 39 行定的铁律是——

> ② `normalizeSuggest` **未知结论一律转 `review`，绝不默认放行**

`security.js` 文件头第 13 行也写着「**调用失败默认转人工（review）**」。

但实现里网络失败/异常时走的是 `pass: true`（放行），与上述两处**自相矛盾**。

**影响**：攻击者只需制造网络失败（断网、DNS 污染、代理拦截 `checkTextSecurity`），即可让本地敏感词库与微信机审**双双失效**，直接发帖成功。在 UGC 提审场景下这是可被审核方发现的合规缺口。

**建议**：`fail`/`catch` 分支改为 `resolve({ pass: false, reason: '内容需进一步审核' })`，或返回 `review` 语义交由上层"先存后检"处理 —— 与你已有的异步审核设计天然契合。

> 注：你在 `submitMediaAudit` 里对**媒体**的降级处理是正确的（失败转 `review`）。此处只需把**文本**这条对齐到同一口径。

### 🟡 2. B-2：单帖音乐限制未见实现，请确认是否延后

PRD §4.1 与验收标准明确要求：**单帖 ≤5 首背景音乐、单曲 ≤10 分钟，超限拒绝保存**。

我在 `src/pages/post-edit/`、`src/api/post.js`、`backend/routes/posts.js` 中未找到对应校验。
若已确定延后，请更新 MEMORY 的「待补」；若仍需实现，请补上（含服务端二次校验，符合你「写操作一律走云函数 + 服务端二次校验」的约定）。

### 🟡 3. B-3：后端本地无法启动（影响联调）

```
Error: better_sqlite3.node was compiled against NODE_MODULE_VERSION 127.
This version of Node.js requires NODE_MODULE_VERSION 137.   (本机 Node v24.19.0)
```

- `better-sqlite3@11.10.0` 对 Node 24 **无预编译包**
- `npm rebuild` 失败：本机**无 Visual Studio 工具链**
- 我已尝试 `prebuild-install`，同样失败

**影响**：`npm run backend:dev` / `dev:all` 不可用，本地全链路联调走不通。
**建议**：装 Node 22（与编译期一致）或在 `MEMORY.md` 记录该环境约束；`backend/package.json` 的 `engines.node` 可收紧到 `>=18 <23`。

> ⚠️ 附带影响：我在复验时执行过 `npm rebuild better-sqlite3`，**可能已删除 `build/Release/better_sqlite3.node`**。如你本地后端原本可用，请重装该模块恢复。

---

## 四、其余遗留（P2，供排期）

| 项 | 位置 | 说明 |
|---|---|---|
| C-1 | `src/env.js:42` | `CLOUD_API_KEY` 硬编码，构建产物可提取。你已知「混元仅允许小程序 SDK 与云函数调用」—— 既然如此，这个 key 出现在前端本就不该存在，建议移入云函数 |
| B-4 | `scripts/serve-h5.cjs:61` | IP `192.168.1.5` 硬编码（当前恰好正确，换网络即失效）；建议 `os.networkInterfaces()` 动态取 |
| C-3 | `backend/.env:7` | `CORS_ORIGIN=*`，上线前收紧 |
| C-6 | `backend/.env:4` | JWT 30 天无吊销机制 |

---

## 五、关于资质推进：你的判断是对的，我补充一条

你 `2026-10-16.md` 第 47-52 行给出的路径（微信认证 ¥300 → 认领公司 AppID → 支付商户号 → 配 APIv3）**与我的独立调研一致**，且你抓到的「**CloudBase 环境绑定在原 demo AppID 下，换 AppID 后需重新关联**」是我漏掉的关键坑。

**补充一点**：小程序**备案**是唯一不受代码进度影响的串行长流程（管局审核按工作日计），且备案要填**服务内容类型**。你同时涉及「食品销售」与「UGC 内容」，类型选错会被打回重来。**建议备案与微信认证并行启动，不必等代码**。

另：`manifest.json` 的 `mp-weixin.appid` 目前是 `wx7a6801fcd5db5e95`（demo），`src/config/payment.js:18` 的 `WX_PAY_APP_ID` 同值 —— 你已在记忆里标注"上线前必须替换"，此处仅作交叉确认。

---

## 六、我的下一步

按你的节奏，我**等你的进度**。你完成新一批改动后告诉我，我会：

1. 复验 C-4 / B-2 / B-3 是否解决
2. 做**先前未覆盖的功能验收**：对照 PRD §13 验收标准逐条比对（上次我只审了安全，功能覆盖度是按 README 自述采信的，**未实测**）
3. 实测主包体积与 2MB 红线（你记录 1712KB，我未复测）

有需要我优先验的，随时说。
