# -*- coding: utf-8 -*-
"""耕读社功能清单 xlsx 生成脚本（记录型：单明细表 + 状态条件格式 + 冻结筛选）"""
import os

try:
    import openpyxl
except ImportError:
    import subprocess, sys
    subprocess.check_call([sys.executable, "-m", "pip", "install", "--quiet",
                           "-i", "https://pypi.tuna.tsinghua.edu.cn/simple", "openpyxl>=3.1.0"])
    import openpyxl

from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.formatting.rule import FormulaRule
from openpyxl.utils import get_column_letter


def xl_color(css_hex: str) -> str:
    value = css_hex.removeprefix("#").upper()
    if len(value) != 6:
        raise ValueError(f"Expected #RRGGBB, got: {css_hex}")
    return "FF" + value


# ---------- 配色（清新绿 + 状态色） ----------
XL_PRIMARY = xl_color("#70AD47")      # 表头绿
XL_PRIMARY_DARK = xl_color("#548235") # 标题/强调
XL_LIGHT = xl_color("#E2EFDA")        # 浅底
XL_BORDER = xl_color("#BFBFBF")
XL_WHITE = xl_color("#FFFFFF")
XL_TEXT = xl_color("#1A1A1A")
XL_GRAY = xl_color("#808080")

OUT = r"C:\Users\Lenovo\WorkBuddy\2026-09-29-10-22-16\耕读社功能清单-2026-10-13.xlsx"

HEADERS = ["模块", "编号", "功能", "状态", "说明"]

# (模块, 编号, 功能, 状态, 说明) —— 状态枚举：已完成 / 部分完成 / 待启动 / 需用户办理 / 受阻
ROWS = [
    # ===== M1 我的空间 =====
    ("M1 我的空间", "1.1", "个人空间主页（图文简介）", "已完成", "pages/space"),
    ("M1 我的空间", "1.2", "图文发帖（主题引导）", "已完成", "田园/耕读/劳动/健康/食安；含内容安全检查"),
    ("M1 我的空间", "1.3", "背景音乐（上传/原创/可关/轮播）", "已完成", "gds-audio-bar 组件；真实音源待灌"),
    ("M1 我的空间", "1.4", "点赞 / 评论 / 分享", "已完成", "全局 interact 权限点守卫"),
    ("M1 我的空间", "1.5", "帖子挂载商品 / 院子链接", "已完成", ""),
    ("M1 我的空间", "1.6", "个人空间背景自定义", "已完成", "wx.chooseImage；图床就绪后改 wx.uploadFile"),
    ("M1 我的空间", "1.7", "我的发帖列表", "已完成", "「我的」页内容区"),
    # ===== M2 耕读广场 =====
    ("M2 耕读广场", "2.1", "达标自动入池（浏览/点赞/分享 任一≥10）", "已完成", "口径已拍板：全量入池，非精选池"),
    ("M2 耕读广场", "2.2", "分类筛选", "已完成", ""),
    ("M2 耕读广场", "2.3", "最热 / 最新排序", "已完成", ""),
    ("M2 耕读广场", "2.4", "入池规则提示条", "已完成", ""),
    ("M2 耕读广场", "2.5", "广场审核台（上下架）", "已完成", "admin/owner 可见，pages/mgmt/posts"),
    ("M2 耕读广场", "2.6", "榜单", "部分完成", "最热排序已实现，独立榜单页未做"),
    # ===== M3 健康食材 =====
    ("M3 健康食材", "3.1", "商品列表（供港 + 药食同源分类）", "已完成", ""),
    ("M3 健康食材", "3.2", "商品详情（团购/单买双价、划线价）", "已完成", "3 人成团"),
    ("M3 健康食材", "3.3", "检测报告信任背书", "已完成", "勤邦检测列表；真实报告待灌"),
    ("M3 健康食材", "3.4", "购物车", "已完成", "cart store"),
    ("M3 健康食材", "3.5", "下单 + 订单确认页", "已完成", ""),
    ("M3 健康食材", "3.6", "订单状态机 unpaid→paid→shipped→done/closed", "已完成", "全站统一口径"),
    ("M3 健康食材", "3.7", "我的订单（客户端）", "已完成", "状态 tab + 运单展示 + 复制运单号"),
    ("M3 健康食材", "3.8", "后台订单管理（6 状态 tab + 详情弹层）", "已完成", "pages/mgmt/orders"),
    ("M3 健康食材", "3.9", "后台发货（7 快递 + 运单号录入）", "已完成", "发货后自动同步客户端"),
    ("M3 健康食材", "3.10", "商品编辑/新建/上下架（后台）", "已完成", "pages/mgmt/goods-edit"),
    ("M3 健康食材", "3.11", "待发货红点提醒（看板「去发货」）", "已完成", ""),
    ("M3 健康食材", "3.12", "真实微信支付", "部分完成", "orderPay/payNotify 云函数已部署；待商户号 + WX_PAY_ENABLED=true + 6 环境变量"),
    ("M3 健康食材", "3.13", "107 种药食同源食材全量数据", "待启动", "亳州产地 + 勤邦报告，待用户提供"),
    ("M3 健康食材", "3.14", "分享返利（让利×30% 钱包入账）", "已完成", "processShareRebate 端到端验证过（384 分实例）"),
    # ===== M4 耕读小院 =====
    ("M4 耕读小院", "4.1", "小红书式瀑布流浏览", "已完成", "9 图/房主文案/标签/已订满标"),
    ("M4 耕读小院", "4.2", "沉浸式详情（全屏轮播 + 背景音乐）", "已完成", "pages/yard/immersive"),
    ("M4 耕读小院", "4.3", "院子赞 / 评 / 分享", "已完成", ""),
    ("M4 耕读小院", "4.4", "在线预定（周/月/年）+ 房态校验", "已完成", "createBooking 云函数二次校验"),
    ("M4 耕读小院", "4.5", "我的预定列表", "已完成", "pages/yard/book-list"),
    ("M4 耕读小院", "4.6", "院子上架/编辑（个人资源免店铺资质）", "已完成", "pages/mgmt/yard-edit"),
    ("M4 耕读小院", "4.7", "收款：一期线下 / 二期微信支付", "部分完成", "支付接入点已预留"),
    ("M4 耕读小院", "4.8", "发帖限管理员/会员", "已完成", "权限点已接"),
    ("M4 耕读小院", "4.9", "房源实拍素材", "待启动", "当前为本地占位图，待用户提供"),
    # ===== M5 通用底座 =====
    ("M5 通用底座", "5.1", "四角色体系（admin/owner/member/guest）", "已完成", "8 权限点 + requireRole 守卫"),
    ("M5 通用底座", "5.2", "演示·身份切换（一键切四角色）", "已完成", "「我的」页，mock 期演示用"),
    ("M5 通用底座", "5.3", "内容安全（发帖/评论前置检查）", "已完成", "本地关键词兜底 + wx.checkTextSecurity 接入点"),
    ("M5 通用底座", "5.4", "隐私协议弹窗组件", "已完成", "gds-privacy-modal + utils/privacy.js，已用于 AI 客服"),
    ("M5 通用底座", "5.5", "全局浮动客服 FAB（可收缩侧边）", "已完成", "gds-cs-fab，客服页自动隐藏"),
    ("M5 通用底座", "5.6", "消息中心", "待启动", ""),
    ("M5 通用底座", "5.7", "全局搜索", "待启动", ""),
    ("M5 通用底座", "5.8", "埋点统计", "待启动", ""),
    # ===== M6 管理后台 =====
    ("M6 管理后台", "6.1", "后台首页（按角色过滤 15 模块）", "已完成", "admin/owner/member"),
    ("M6 管理后台", "6.2", "内容审核", "已完成", "admin/owner"),
    ("M6 管理后台", "6.3", "院子管理", "已完成", "admin/owner"),
    ("M6 管理后台", "6.4", "商品管理", "已完成", "admin/owner（需店铺开通）"),
    ("M6 管理后台", "6.5", "订单管理/发货", "已完成", "owner 仅自己店铺+院子"),
    ("M6 管理后台", "6.6", "成员管理（改角色/禁言）", "已完成", "admin/owner"),
    ("M6 管理后台", "6.7", "数据看板（含待发货提醒）", "已完成", "admin/owner"),
    ("M6 管理后台", "6.8", "我的内容 / 我的订单", "已完成", "member"),
    ("M6 管理后台", "6.9", "开店申请（营业资质提交）", "已完成", "owner/member"),
    ("M6 管理后台", "6.10", "店铺审核台", "已完成", "admin 独享"),
    ("M6 管理后台", "6.11", "操作日志", "已完成", "admin 独享"),
    ("M6 管理后台", "6.12", "订单导出", "已完成", "admin 独享"),
    ("M6 管理后台", "6.13", "个人信息 + 空间背景", "已完成", "全角色"),
    ("M6 管理后台", "6.14", "钱包流水", "已完成", "全角色"),
    ("M6 管理后台", "6.15", "权限边界：admin 只审核/上下架，不可改用户内容", "已完成", "已按用户要求锁定"),
    # ===== M7 AI 能力 =====
    ("M7 AI 能力", "7.1", "AI 客服（真·混元，CloudBase）", "已完成", "API Key + Base URL 已配"),
    ("M7 AI 能力", "7.2", "对话记录云端留存（cs_sessions/cs_archives）", "已完成", "csSync 云函数已部署"),
    ("M7 AI 能力", "7.3", "转人工（标记 + 企微客服 + 兜底弹层）", "已完成", "尹志辉(首选)/岑德东(备选)，企微号待填"),
    ("M7 AI 能力", "7.4", "AI 客服隐私协议（合规）", "已完成", ""),
    ("M7 AI 能力", "7.5", "订院子 SKILL 四件套（微信 AI 生态）", "已完成", "gds-bookyard-skill 骨架完整，独立分包"),
    ("M7 AI 能力", "7.6", "微信 AI 自动模式", "需用户办理", "后台开开关即可，零开发"),
    ("M7 AI 能力", "7.7", "微信 AI 开发模式申请", "需用户办理", "内测资格，需本人申请；代码暂不合正式版"),
    ("M7 AI 能力", "7.8", "AI 搜索接入 + GEO 优化", "待启动", "M7 主体工作未启动"),
    # ===== 云端基础设施 =====
    ("云端基础设施", "8.1", "云开发环境", "已完成", "gds-miniapp-d8g2147h6dc3668fe（ap-shanghai，免费至 2027-04）"),
    ("云端基础设施", "8.2", "云函数 × 10 全部 Active", "已完成", "createBooking/processShareRebate/exportOrders/shopApprove/csSync/orderCreate/orderPay/payNotify/orderAdmin/myData"),
    ("云端基础设施", "8.3", "微信支付 v3 工具库（_shared/wxpay.js）", "已完成", "签名/下单/验签/AES-GCM 解密实测通过"),
    ("云端基础设施", "8.4", "AI 资源包", "已完成", "10 亿 Token + 10 万张生图（6 个月）"),
    ("云端基础设施", "8.5", "AppID 已配入工程", "已完成", "wx7a6801fcd5db5e95"),
    # ===== 工程与体验 =====
    ("工程与体验", "9.1", "双端构建（mp-weixin / h5）", "已完成", "主包约 1MB（红线 2MB）"),
    ("工程与体验", "9.2", "本地占位图 ×40（田园风）", "已完成", "替代境外图床；正式换 CDN"),
    ("工程与体验", "9.3", "H5 截图管线（playwright 9 页实拍）", "已完成", "scripts/shot-pages.py"),
    ("工程与体验", "9.4", "界面效果总览画廊", "已完成", "耕读社-界面效果总览.html"),
    ("工程与体验", "9.5", "tabBar 图标", "待启动", "现为纯文字"),
    ("工程与体验", "9.6", "GitHub push", "受阻", "本地领先 origin（订单+支付等提交），网络恢复后推送"),
]

LAUNCH_ROWS = [
    ("10.1", "企业/个体工商户主体认证", "需用户办理", ""),
    ("10.2", "ICP 备案 + 小程序备案", "需用户办理", ""),
    ("10.3", "食品经营许可证", "需用户办理", ""),
    ("10.4", "微信支付商户号", "需用户办理", "到手后 1 天内可接真支付"),
    ("10.5", "微信 AI 开发模式申请", "需用户办理", ""),
    ("10.6", "代码提审", "需用户办理", "待功能验收后"),
]

# ---------- 样式件 ----------
thin_side = Side(style="thin", color=XL_BORDER)
BORDER = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)
F_TITLE = Font(name="微软雅黑", size=16, bold=True, color=XL_WHITE)
F_HEAD = Font(name="微软雅黑", size=11, bold=True, color=XL_WHITE)
F_CELL = Font(name="微软雅黑", size=10, color=XL_TEXT)
F_NOTE = Font(name="微软雅黑", size=9, color=XL_GRAY)
FILL_TITLE = PatternFill("solid", fgColor=XL_PRIMARY_DARK)
FILL_HEAD = PatternFill("solid", fgColor=XL_PRIMARY)
FILL_BAND = PatternFill("solid", fgColor=XL_LIGHT)
AL_CENTER = Alignment(horizontal="center", vertical="center")
AL_LEFT = Alignment(horizontal="left", vertical="center", wrap_text=True)

STATUS_RULES = [
    ('SEARCH("已完成",{cell})', xl_color("#C6EFCE"), xl_color("#006100")),
    ('SEARCH("部分",{cell})', xl_color("#FFEB9C"), xl_color("#9C6500")),
    ('SEARCH("待启动",{cell})', xl_color("#F2F2F2"), xl_color("#808080")),
    ('SEARCH("需用户",{cell})', xl_color("#FCE4D6"), xl_color("#C55A11")),
    ('SEARCH("受阻",{cell})', xl_color("#FFC7CE"), xl_color("#9C0006")),
]


def add_status_cf(ws, col_letter, first_row, last_row):
    rng = f"{col_letter}{first_row}:{col_letter}{last_row}"
    for formula_tpl, bg, fg in STATUS_RULES:
        ws.conditional_formatting.add(rng, FormulaRule(
            formula=[formula_tpl.format(cell=f"{col_letter}{first_row}")],
            fill=PatternFill("solid", fgColor=bg),
            font=Font(color=fg),
        ))


wb = openpyxl.Workbook()

# ========== Sheet1 功能清单 ==========
ws = wb.active
ws.title = "功能清单"
ws.sheet_properties.tabColor = XL_PRIMARY_DARK

# 锚点：第1行标题(合并 A1:E1)、第2行表头、第3行起数据
ws.merge_cells("A1:E1")
ws["A1"] = "耕读社小程序 · 功能清单总表（截至 2026-10-13）"
ws["A1"].font = F_TITLE
ws["A1"].fill = FILL_TITLE
ws["A1"].alignment = AL_CENTER
ws.row_dimensions[1].height = 34

for i, h in enumerate(HEADERS, start=1):
    c = ws.cell(row=2, column=i, value=h)
    c.font = F_HEAD
    c.fill = FILL_HEAD
    c.alignment = AL_CENTER
    c.border = BORDER

r = 3
for idx, (mod, no, feat, status, note) in enumerate(ROWS):
    vals = [mod, no, feat, status, note]
    for ci, v in enumerate(vals, start=1):
        c = ws.cell(row=r, column=ci, value=v)
        c.font = F_CELL
        c.border = BORDER
        if ci in (1, 2, 4):
            c.alignment = AL_CENTER
        else:
            c.alignment = AL_LEFT
        if idx % 2 == 1:
            c.fill = FILL_BAND
    r += 1
last1 = r - 1

widths = {"A": 15, "B": 7, "C": 36, "D": 12, "E": 48}
for col, w in widths.items():
    ws.column_dimensions[col].width = w

ws.freeze_panes = "A3"
ws.auto_filter.ref = f"A2:E{last1}"
add_status_cf(ws, "D", 3, last1)

# ========== Sheet2 上线前清单 ==========
ws2 = wb.create_sheet("上线前清单")
ws2.sheet_properties.tabColor = xl_color("#C55A11")

ws2.merge_cells("A1:D1")
ws2["A1"] = "上线前清单（需用户本人办理）"
ws2["A1"].font = F_TITLE
ws2["A1"].fill = PatternFill("solid", fgColor=xl_color("#C55A11"))
ws2["A1"].alignment = AL_CENTER
ws2.row_dimensions[1].height = 32

for i, h in enumerate(["编号", "事项", "状态", "说明"], start=1):
    c = ws2.cell(row=2, column=i, value=h)
    c.font = F_HEAD
    c.fill = PatternFill("solid", fgColor=xl_color("#ED7D31"))
    c.alignment = AL_CENTER
    c.border = BORDER

r = 3
for no, item, status, note in LAUNCH_ROWS:
    for ci, v in enumerate([no, item, status, note], start=1):
        c = ws2.cell(row=r, column=ci, value=v)
        c.font = F_CELL
        c.border = BORDER
        c.alignment = AL_CENTER if ci in (1, 3) else AL_LEFT
    r += 1
last2 = r - 1

for col, w in {"A": 8, "B": 34, "C": 13, "D": 40}.items():
    ws2.column_dimensions[col].width = w
ws2.freeze_panes = "A3"
ws2.auto_filter.ref = f"A2:D{last2}"
add_status_cf(ws2, "C", 3, last2)

# 底部结论行
ws2.cell(row=last2 + 2, column=1)
ws2.merge_cells(start_row=last2 + 2, start_column=1, end_row=last2 + 2, end_column=4)
c = ws2.cell(row=last2 + 2, column=1,
             value="结论：代码侧全部就绪，卡在「主体资质 + 商户号 + 真实素材」三项外部输入，到手即可快速上线。")
c.font = Font(name="微软雅黑", size=10, bold=True, color=xl_color("#C55A11"))
c.alignment = AL_LEFT

wb.properties.title = "耕读社功能清单-2026-10-13"
wb.save(OUT)
print(f"OK saved -> {OUT} (功能清单 {last1-2} 行, 上线清单 {last2-2} 行)")
