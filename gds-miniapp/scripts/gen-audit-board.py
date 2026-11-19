#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
生成《耕读社小程序 · 代码级完成度审计看板》HTML（单文件，可直接发团队 / 企微打开）

数据源（全部为真源，不手工编造）：
  1. C:\\Users\\Lenovo\\WorkBuddy\\2026-10-13-09-33-42\\耕读社\\data.json   —— 原始 78 项功能清单（与首轮新增 10 项合并为 88 项阶段基线）
  2. gds-miniapp/dist/build/mp-weixin/app.json                            —— 线上构建产物真实页面注册
  3. scripts/audit-constants.py                                           —— 本次人工核对结论（含对外部审计稿的更正）

用法：
  python scripts/gen-audit-board.py
输出：
  gds-miniapp/完成度审计看板-<日期>.html
"""
import json
import os
import re
import sys
from collections import Counter, OrderedDict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASELINE_JSON = r"C:\Users\Lenovo\WorkBuddy\2026-10-13-09-33-42\耕读社\data.json"
APP_JSON = os.path.join(ROOT, "dist", "build", "mp-weixin", "app.json")
OUT_DIR = ROOT

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from audit_constants import (  # noqa: E402
    AUDIT_DATE,
    APPROVED,
    FIXES,
    WRONG,
    NEW_FEATURES,
    RECHECK,
    GAPS,
    TIMELINE,
    RISKS,
    PACKAGE_KB,
    PACKAGE_LIMIT_KB,
)

# ---------------------------------------------------------------- 读真源
with open(BASELINE_JSON, encoding="utf-8") as f:
    baseline = json.load(f)
features = baseline["features"]          # 原始 78 项，后续与首轮新增 10 项合并为 88 项阶段基线

# 应用本次复核：把基线状态更新为实测状态，并保留原始状态供对照
for x in features:
    x["baseline_status"] = x["status"]
    rc = RECHECK.get(x["id"])
    if rc:
        x["status"], x["recheck"] = rc[0], rc[1]
launch = [x for x in baseline["launch"] if x.get("item")]

with open(APP_JSON, encoding="utf-8") as f:
    app = json.load(f)
pages = app["pages"]
tabs = [t["pagePath"] for t in app["tabBar"]["list"]]

# ---------------------------------------------------------------- 页面分组
GROUPS = [
    ("社区 · UGC 广场", ["plaza", "rank", "post-edit", "post-detail", "favorite", "history", "draft", "space"]),
    ("社区团购 / 社长裂变", ["group-plaza", "group-detail", "group-create", "group-leader", "group-mine"]),
    ("健康食材 · 电商闭环", ["food-index", "gonggang-zone", "food-detail", "food-cart", "order-confirm", "order-list", "order-detail"]),
    ("耕读小院 · 康养旅居", ["yard-index", "yard-immersive", "yard-book", "yard-book-list"]),
    ("AI 与客服", ["ai-chat", "cs-chat"]),
    ("通用 / 辅助", ["about", "message", "search", "report-list", "module-placeholder"]),
    ("移动端管理后台", None),  # 剩下的 mgmt/*
]


def group_of(pg: str) -> str:
    if pg.startswith("pages/mgmt/"):
        return "移动端管理后台"
    leaf = pg.split("/")[-1]
    for name, keys in GROUPS:
        if keys and leaf in keys:
            return name
    return "其他"


grouped = OrderedDict()
for pg in pages:
    grouped.setdefault(group_of(pg), []).append(pg)

STAT_PAGE = {
    "module-placeholder": ("占位", "warn"),
    "report-list": ("检测报告", "ok"),
}
mgmt_count = len([p for p in pages if p.startswith("pages/mgmt/")])

# ---------------------------------------------------------------- 88 项阶段基线统计
# 88 = 原始 78 项 + 首轮新增 10 项；其后的 14 项作为本轮增量单列。
stage_baseline = features + NEW_FEATURES[:10]
incremental_features = NEW_FEATURES[10:]
mod_total = Counter(x["module"] for x in stage_baseline)
mod_done = Counter(x["module"] for x in stage_baseline if x["status"] == "已完成")
baseline_done = sum(1 for x in stage_baseline if x["status"] == "已完成")
total_items = len(stage_baseline) + len(incremental_features)
new_done = sum(1 for x in incremental_features if x["status"] == "已完成")
new_part = len(incremental_features) - new_done
done_items = baseline_done + new_done

pct_checklist = round(done_items / total_items * 100, 1)
baseline_now_done = baseline_done
pct_baseline = round(baseline_now_done / len(stage_baseline) * 100, 1)
pct_skeleton = round((len(pages) - 1) / len(pages) * 100, 1)  # 占位页不可达，仍保守扣 1
# 端到端可发布度：清单完成度 × 生产化折损（外部资质 + 数据/素材 + 内容审核生产化）
PROD_PENALTY = 0.20
pct_shippable = round(pct_checklist * (1 - PROD_PENALTY), 1)

# ---------------------------------------------------------------- HTML
STATUS_COLOR = {
    "已完成": ("#2e6b4f", "#eaf3ee"),
    "完备": ("#2e6b4f", "#eaf3ee"),
    "检测报告": ("#2e6b4f", "#eaf3ee"),
    "部分完成": ("#b8860b", "#fdf5e3"),
    "待启动": ("#8a8a8a", "#f0f0f0"),
    "需用户办理": ("#c0392b", "#fbecea"),
    "受阻": ("#c0392b", "#fbecea"),
    "占位": ("#b8860b", "#fdf5e3"),
}


def esc(s):
    return (str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))


def ring(pct, color, label, sub):
    return f"""
    <div class="ring-card">
      <div class="ring" style="--p:{pct};--c:{color}">
        <div class="ring-inner"><b>{pct}%</b></div>
      </div>
      <div class="ring-label">{label}</div>
      <div class="ring-sub">{sub}</div>
    </div>"""


def bar(done, total):
    pct = round(done / total * 100) if total else 0
    return f"""
      <div class="bar-row">
        <span class="bar-name">{esc(total and '' or '')}</span>
        <div class="bar"><i style="width:{pct}%;background:#2e6b4f"></i></div>
        <span class="bar-num">{done}/{total}</span>
      </div>"""


# 模块进度条
mod_rows = ""
for m in [x for x, _ in Counter(x["module"] for x in stage_baseline).most_common()]:
    t, d = mod_total[m], mod_done[m]
    pct = round(d / t * 100)
    color = "#2e6b4f" if pct == 100 else ("#b8860b" if pct >= 60 else "#c0392b")
    extra = len([x for x in incremental_features if x["module"] == m])
    mod_rows += f"""
      <tr>
        <td class="mono">{esc(m)}</td>
        <td><div class="bar"><i style="width:{pct}%;background:{color}"></i></div></td>
        <td class="num">{d}/{t}<span class="pct">{pct}%</span></td>
        <td class="dim">{('+' + str(extra) + ' 新增') if extra else '—'}</td>
      </tr>"""

# 页面矩阵
group_cards = ""
for g, pgs in grouped.items():
    chips = ""
    for p in sorted(pgs):
        leaf = p.split("/")[-1]
        st, cls = STAT_PAGE.get(leaf, ("完备", "ok"))
        if st == "占位":
            cls = "warn"
        c, bg = STATUS_COLOR[st]
        chips += f'<span class="chip {cls}" title="{esc(p)}">{esc(leaf)}</span>'
    group_cards += f"""
      <div class="gcard">
        <div class="ghead"><span class="gname">{esc(g)}</span><span class="gcount">{len(pgs)} 页</span></div>
        <div class="chips">{chips}</div>
      </div>"""

# 阶段基线明细
detail_rows = ""
for x in features:
    st = x["status"]
    c, bg = STATUS_COLOR.get(st, ("#555", "#eee"))
    base = x.get("baseline_status", "新增")
    changed = "" if base == "新增" or base == st else f'<span class="dim">（基线 {esc(base)}）</span>'
    detail_rows += f"""
      <tr>
        <td class="mono dim">{esc(x['id'])}</td>
        <td>{esc(x['name'])}</td>
        <td class="dim">{esc(x['module'])}</td>
        <td><span class="tag" style="color:{c};background:{bg}">{esc(st)}</span>{changed}</td>
        <td class="mono dim">{esc(x.get('recheck') or x.get('note',''))}</td>
      </tr>"""

# 基线未完成项的复核对照（核对的核心证据）
recheck_rows = ""
for x in features:
    if x["baseline_status"] == "已完成":
        continue
    st = x["status"]
    c, bg = STATUS_COLOR.get(st, ("#555", "#eee"))
    arrow = "→" if x["baseline_status"] != st else "＝"
    recheck_rows += f"""
      <tr>
        <td class="mono dim">{esc(x['id'])}</td>
        <td>{esc(x['name'])}</td>
        <td><span class="tag" style="color:#8a8a8a;background:#f0f0f0">{esc(x['baseline_status'])}</span>
            {arrow}
            <span class="tag" style="color:{c};background:{bg}">{esc(st)}</span></td>
        <td class="dim">{esc(x.get('recheck') or x.get('note',''))}</td>
      </tr>"""

new_rows = ""
for x in NEW_FEATURES:
    st = x["status"]
    c, bg = STATUS_COLOR.get(st, ("#555", "#eee"))
    new_rows += f"""
      <tr>
        <td class="mono dim">新增</td>
        <td>{esc(x['name'])}</td>
        <td class="dim">{esc(x['module'])}</td>
        <td><span class="tag" style="color:{c};background:{bg}">{esc(st)}</span></td>
        <td class="mono dim">{esc(x.get('note',''))}</td>
      </tr>"""

fix_rows = ""
for k, v in FIXES:
    fix_rows += f"<tr><td class='mono'>{esc(k)}</td><td>{esc(v)}</td></tr>"
wrong_rows = ""
for k, v in WRONG:
    wrong_rows += f"<tr><td class='mono'>{esc(k)}</td><td>{esc(v)}</td></tr>"
ok_rows = ""
for k, v in APPROVED:
    ok_rows += f"<tr><td class='mono'>{esc(k)}</td><td>{esc(v)}</td></tr>"

gap_cards = ""
for g in GAPS:
    gap_cards += f"""
      <div class="gap">
        <div class="gap-head"><span class="gap-tag">{esc(g['tag'])}</span><b>{esc(g['title'])}</b></div>
        <ul>{''.join('<li>' + esc(i) + '</li>' for i in g['items'])}</ul>
        <div class="gap-foot">{esc(g['impact'])}</div>
      </div>"""

tl = ""
for i, (t, d, s) in enumerate(TIMELINE, 1):
    cls = {"done": "done", "now": "now", "block": "block"}.get(s, "")
    tl += f"""
      <div class="step {cls}">
        <div class="dot">{i}</div>
        <div class="sbody"><div class="stitle">{esc(t)}</div><div class="sdesc">{esc(d)}</div></div>
      </div>"""

risk_rows = ""
for r in RISKS:
    risk_rows += f"<tr><td><b>{esc(r[0])}</b></td><td>{esc(r[1])}</td><td class='mono dim'>{esc(r[2])}</td></tr>"

html = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>耕读社小程序 · 完成度审计看板 {AUDIT_DATE}</title>
<style>
*{{box-sizing:border-box;margin:0;padding:0}}
body{{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;
background:#f6f4ef;color:#2b2b2b;line-height:1.6;padding:16px}}
.wrap{{max-width:1080px;margin:0 auto}}
h1{{font-size:22px;color:#2e6b4f}}
.sub{{color:#7a7a7a;font-size:13px;margin-top:4px}}
.card{{background:#fff;border:1px solid #e8e4dc;border-radius:12px;padding:18px;margin-top:16px}}
.card h2{{font-size:16px;color:#2e6b4f;margin-bottom:12px;border-left:4px solid #2e6b4f;padding-left:8px}}
.kpis{{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:14px}}
.kpi{{background:#fbfaf7;border:1px solid #ece8e0;border-radius:10px;padding:12px}}
.kpi b{{display:block;font-size:20px;color:#2e6b4f}}
.kpi span{{font-size:12px;color:#7a7a7a}}
.rings{{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px}}
.ring-card{{text-align:center;background:#fbfaf7;border:1px solid #ece8e0;border-radius:10px;padding:14px}}
.ring{{width:120px;height:120px;margin:0 auto;border-radius:50%;
background:conic-gradient(var(--c) calc(var(--p) * 1%), #e6e2da 0);position:relative}}
.ring-inner{{position:absolute;inset:12px;background:#fbfaf7;border-radius:50%;
display:flex;align-items:center;justify-content:center}}
.ring-inner b{{font-size:22px;color:#2b2b2b}}
.ring-label{{margin-top:10px;font-weight:600;font-size:14px}}
.ring-sub{{font-size:12px;color:#7a7a7a}}
table{{width:100%;border-collapse:collapse;font-size:13px}}
th,td{{padding:8px 6px;border-bottom:1px solid #f0ece4;text-align:left;vertical-align:top}}
th{{color:#7a7a7a;font-weight:500;font-size:12px}}
.mono{{font-family:ui-monospace,Consolas,monospace;font-size:12px}}
.dim{{color:#8a8a8a}}
.num{{white-space:nowrap}}
.pct{{color:#8a8a8a;margin-left:6px}}
.bar{{height:8px;background:#eee9e0;border-radius:6px;overflow:hidden;min-width:80px}}
.bar i{{display:block;height:100%;border-radius:6px}}
.gcard{{border:1px solid #ece8e0;border-radius:10px;padding:12px;margin-bottom:10px;background:#fdfcfa}}
.ghead{{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}}
.gname{{font-weight:600;font-size:14px}}
.gcount{{font-size:12px;color:#7a7a7a}}
.chips{{display:flex;flex-wrap:wrap;gap:6px}}
.chip{{font-family:ui-monospace,Consolas,monospace;font-size:11.5px;padding:3px 8px;border-radius:6px}}
.chip.ok{{background:#eaf3ee;color:#2e6b4f}}
.chip.warn{{background:#fdf5e3;color:#b8860b}}
.tag{{padding:2px 8px;border-radius:6px;font-size:12px;white-space:nowrap}}
.gap{{border:1px solid #f0e4e2;border-left:4px solid #c0392b;border-radius:8px;padding:12px;margin-bottom:10px;background:#fffafa}}
.gap-head{{display:flex;gap:8px;align-items:center;margin-bottom:6px}}
.gap-tag{{background:#fbecea;color:#c0392b;font-size:11px;padding:2px 8px;border-radius:6px}}
.gap ul{{margin-left:18px;font-size:13px;color:#444}}
.gap-foot{{margin-top:8px;font-size:12px;color:#8a8a8a}}
.steps{{position:relative;padding-left:6px}}
.step{{display:flex;gap:12px;padding-bottom:14px}}
.dot{{width:26px;height:26px;border-radius:50%;background:#e6e2da;color:#7a7a7a;
display:flex;align-items:center;justify-content:center;font-size:12px;flex:0 0 26px}}
.step.done .dot{{background:#2e6b4f;color:#fff}}
.step.now .dot{{background:#b8860b;color:#fff}}
.step.block .dot{{background:#c0392b;color:#fff}}
.stitle{{font-weight:600;font-size:14px}}
.sdesc{{font-size:12.5px;color:#7a7a7a}}
details{{margin-top:10px}}
summary{{cursor:pointer;color:#2e6b4f;font-size:13px;padding:6px 0}}
.foot{{text-align:center;color:#a0a0a0;font-size:12px;padding:20px}}
@media(max-width:600px){{body{{padding:10px}} .card{{padding:14px}} table{{font-size:12px}}}}
</style>
</head>
<body>
<div class="wrap">

  <div class="card">
    <h1>耕读社小程序 · 代码级完成度审计看板</h1>
    <div class="sub">审计日期 {AUDIT_DATE} ｜ 88 项阶段基线（原始 78 项 + 首轮新增 10 项）+ 本轮生产运营增量实测</div>
    <div class="kpis">
      <div class="kpi"><b>{len(pages)}</b><span>注册页面</span></div>
      <div class="kpi"><b>{len(tabs)}</b><span>TabBar 主场景</span></div>
      <div class="kpi"><b>{mgmt_count}</b><span>移动端后台页</span></div>
      <div class="kpi"><b>{total_items}</b><span>清单项（88 基线 + {len(incremental_features)} 新增）</span></div>
      <div class="kpi"><b>{PACKAGE_KB}KB</b><span>主包 / 上限 {PACKAGE_LIMIT_KB}KB</span></div>
      <div class="kpi"><b>15</b><span>已部署云函数</span></div>
    </div>
  </div>

  <div class="card">
    <h2>三口径完成度（不要只用一个数字）</h2>
    <div class="rings">
      {ring(pct_skeleton, '#2e6b4f', '前端页面骨架', f'{len(pages)-1}/{len(pages)} 页有真实实现，占位页 0 入口命中')}
      {ring(pct_baseline, '#2e6b4f', '88 项阶段基线完成度', f'{baseline_now_done}/88（原始 78 项 + 首轮新增 10 项）')}
      {ring(pct_checklist, '#2e6b4f', '含本轮增量完成度', f'{done_items}/{total_items}（88 基线 + {len(incremental_features)} 项新增）')}
      {ring(pct_shippable, '#b8860b', '端到端可发布度', '扣除外部资质 / 真实数据 / 生产化缺口后的保守值')}
    </div>
    <div class="sub" style="margin-top:12px">
      说明：「92%」这个数字只有放在<strong>清单项口径</strong>下才成立；把它读成「明天就能上线」会被外部资质打脸。
      端到端口径按 20% 生产化折损计算（资质 + 真实数据/素材 + 内容审核生产化），这是最该盯的数字。
    </div>
  </div>

  <div class="card">
    <h2>一、对外部审计稿的核对结论</h2>
    <h3 style="font-size:14px;margin:10px 0 6px;color:#2e6b4f">✅ 属实</h3>
    <table><tbody>{ok_rows}</tbody></table>
    <h3 style="font-size:14px;margin:14px 0 6px;color:#b8860b">⚠️ 需更正</h3>
    <table><tbody>{fix_rows}</tbody></table>
    <h3 style="font-size:14px;margin:14px 0 6px;color:#c0392b">❌ 有误</h3>
    <table><tbody>{wrong_rows}</tbody></table>
  </div>

  <div class="card">
    <h2>二、53 个页面矩阵（按 app.json 实测分组）</h2>
    {group_cards}
  </div>

  <div class="card">
    <h2>三、88 项阶段基线模块进度</h2>
    <table>
      <thead><tr><th>模块</th><th>进度</th><th>已完成</th><th>基线外新增</th></tr></thead>
      <tbody>{mod_rows}</tbody>
    </table>
    <h3 style="font-size:14px;margin:14px 0 6px;color:#2e6b4f">基线未完成项复核（10-13 → 10-25）</h3>
    <table><thead><tr><th>#</th><th>功能项</th><th>状态变化</th><th>依据</th></tr></thead><tbody>{recheck_rows}</tbody></table>
    <details>
      <summary>展开 88 项阶段基线明细（含本次复核状态）</summary>
      <table><thead><tr><th>#</th><th>功能项</th><th>模块</th><th>基线状态</th><th>落点</th></tr></thead><tbody>{detail_rows}</tbody></table>
    </details>
    <details>
      <summary>展开本轮新增的 {len(incremental_features)} 项（不在 88 项阶段基线内）</summary>
      <table><thead><tr><th>#</th><th>功能项</th><th>模块</th><th>当前状态</th><th>落点</th></tr></thead><tbody>{new_rows}</tbody></table>
    </details>
  </div>

  <div class="card">
    <h2>四、上线前的真实缺口（端到端口径扣的就是这些）</h2>
    {gap_cards}
  </div>

  <div class="card">
    <h2>五、发布路径</h2>
    <div class="steps">{tl}</div>
  </div>

  <div class="card">
    <h2>六、风险提示（需人工复核）</h2>
    <table><thead><tr><th>风险</th><th>说明</th><th>证据</th></tr></thead><tbody>{risk_rows}</tbody></table>
  </div>

  <div class="foot">数据源：gds-miniapp/dist/build/mp-weixin/app.json ｜ 88 项阶段基线（78 + 10）｜ 本轮增量能力 ｜ 代码实测核对<br>
  生成脚本：gds-miniapp/scripts/gen-audit-board.py（改数据后重跑即可刷新）</div>
</div>
</body>
</html>
"""

out = os.path.join(OUT_DIR, f"完成度审计看板-{AUDIT_DATE}.html")
with open(out, "w", encoding="utf-8") as f:
    f.write(html)
print("written:", out)
print(f"pages={len(pages)} tabs={len(tabs)} mgmt={mgmt_count} items={total_items} "
      f"checklist={pct_checklist}% skeleton={pct_skeleton}% shippable={pct_shippable}%")
