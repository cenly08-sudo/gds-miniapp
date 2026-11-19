# -*- coding: utf-8 -*-
"""本次审计的人工核对结论（脚本只负责渲染，结论写在这里，改这里即可刷新看板）"""

AUDIT_DATE = "2026-10-27"
PACKAGE_KB = 1645.3
PACKAGE_LIMIT_KB = 2048

# ✅ 经代码实测属实
APPROVED = [
    ("注册页面 52 个",
     "app.json pages 数组实测 52 条（审计写 53，占位页 module-placeholder 已于 2026-10-27 删除）"),
    ("TabBar 5 个",
     "首页 / 耕读广场 / 健康食材 / 耕读小院 / 我的，与审计一致"),
    ("移动端管理后台成体系",
     "pages/mgmt/* 实测 20 个页面（审计写 19，见下方更正），含看板/审核/上架/订单/会员/团长/商家/钱包/日志"),
    ("社区团购闭环已上线",
     "group-plaza / group-detail / group-create / group-leader / group-mine + 后台 mgmt-groups / mgmt-group-leaders"),
    ("小院沉浸式页已落地",
     "pages/yard/immersive/yard-immersive 已注册且有实质实现（非占位）"),
    ("共港专区独立成页",
     "pages/food/gonggang/gonggang-zone 已注册并从食材详情页直达"),
    ("无空壳页面",
     "53 个页面源码全部 ≥90 行，无薄壳/空白页；全站已无「开发中」用户可见提示（仅剩 2 处代码注释）"),
]

# ⚠️ 需更正
FIXES = [
    ("管理后台页面数：19 → 20",
     "审计漏计 mgmt-index（后台首页）与 mgmt-profile（管理员资料），实际 pages/mgmt/ 下共 20 页"),
    ("「占位页风险」的实际结论",
     "module-placeholder 原本仍注册且被首页 goModule 的兜底 else 分支引用，但首页 5 个模块全部配了 url，"
     "当时无任何入口能命中。✅ 2026-10-27 已删除页面目录与 pages.json 注册，兜底分支改为 toast 提示，"
     "这个驳回风险已彻底消除"),
    ("「严禁调用收银台」的准确表述",
     "真扣款需同时满足两个条件：① 云函数 PAY_GATE_MODE ≠ off；② 商户号配置齐全。"
     "⚠️ 云 API 实测：商户号 6 个环境变量已全部配齐（MCH_ID / API_V3_KEY / 证书序列号 / 商户私钥 / 平台公钥 / 回调地址），"
     "也就是说**只要闸门一开就能真扣款**，闸门是唯一防线。2026-10-25 已核实 PAY_GATE_MODE=off（显式设置，非默认值）"),
    ("92% 完成度的口径",
     "阶段基线应按「88 项」口径沟通（原始 78 项 + 首轮新增 10 项）；此前 90.9%（80/88）是当时快照；"
     "当前新增能力应在 88 项之上另列，避免把新增功能重复计入基线。前端骨架 98%，端到端可发布度 72.7% —— "
     "差额全部来自外部资质与真实数据/素材，不是开发问题"),
    ("各板块完成度百分比（95%/90%/92%）",
     "审计给出的分板块百分比为估算值，无逐项证据；本看板改用「页面数 + 可验证状态」呈现，避免主观打分"),
]

# ❌ 有误
WRONG = [
    ("「供港」应为「共港」",
     "src/constants/app.js 主体为「无锡共港食品安全技术服务有限公司」，页面文案为「共港食品」，"
     "app.json 里的 gonggang-zone 只是拼音路径。对外材料统一写「共港」，别写成供港"),
    ("report-list 不是举报入口",
     "pages/report/report-list 是「检测报告列表」（已购/全部检测报告，批次编号可核验）；"
     "举报处理在后台 mgmt-reports，帖子详情页有举报入口"),
    ("「代码完成度 92%，备案一下发即可全量上线」",
     "过于乐观。还有首期 18 种商品的真实图片、房源实拍素材、真实 BGM、真实 CDN 图床、内容审核任务持久化、"
     "审核结果订阅消息等生产化缺口，备案只是其中最长的一根钉子，不是唯一一根"),
]

# 88 项阶段基线之后新增的功能项（不在 88 项内；88 = 原始 78 项 + 首轮新增 10 项）
NEW_FEATURES = [
    dict(module="M2 耕读广场", name="帖子编辑模式（改稿不重审）", status="已完成",
         note="post-edit?postId= + PUT /posts/:id，白名单字段"),
    dict(module="M5 通用底座", name="浏览历史（按天归档，上限 100）", status="已完成",
         note="utils/history.js + pages/history/history"),
    dict(module="M3 健康食材", name="检测报告列表页", status="已完成",
         note="pages/report/report-list"),
    dict(module="M1 我的空间", name="背景音乐曲库（3 组 8 首 + 自定义 + 版权声明）", status="已完成",
         note="constants/music.js + space.vue 曲库面板"),
    dict(module="M2 耕读广场", name="社区团购 / 团长制", status="已完成",
         note="group-* 5 页 + 后台 2 页"),
    dict(module="M5 通用底座", name="UGC 内容安全审核（微信端云函数 + H5/APP 后端双通道）", status="部分完成",
         note="mediaCheck 两通道已通；任务持久化、订阅消息、安全模式解密未做"),
    dict(module="云端基础设施", name="对象存储 COS 直传（服务端只签凭证）", status="部分完成",
         note="链路已通，USE_UPLOAD 默认 false，未启用"),
    dict(module="工程与体验", name="内容审核可见性治理（pass 才对他人可见）", status="已完成",
         note="constants/index.js isVisibleToOthers()"),
    dict(module="M6 管理后台", name="后台占位模块提示定位（带 module key）", status="已完成",
         note="mgmt-index.vue / mine.vue"),
    dict(module="工程与体验", name="模拟器基础库版本钉死（3.17.3）", status="已完成",
         note="scripts/pin-lib-version.cjs 接入 build:mp-weixin"),
    dict(module="M5 通用底座", name="内容域 UGC 写操作上云（contentWrite 云函数）", status="已完成",
         note="15 个显式 action 覆盖发帖/评论/点赞/收藏/分享/举报/屏蔽/消息已读；"
              "服务端二次过 msgSecCheck + openid 强绑定，审核故障时降级 review"),
    dict(module="云端基础设施", name="云库读取强制数据隔离", status="已完成",
         note="dataQuery 对 users/orders/favorites/notifications/reports 等私有集合服务端注入 openid 过滤；"
              "后台跨用户查单需 scope=all + admin/owner 角色校验"),
    dict(module="云端基础设施", name="一键灌库（mock → data.json → 云库）", status="已完成",
         note="npm run seed:cloud / seed:gen / check:seed；已灌 foods 32 / yards 7 / posts 50 / food_reviews 192"),
    dict(module="工程与体验", name="全站体检（UGC 审核 / 登录守卫 / 防重提交 / 图片兜底）", status="已完成",
         note="补 5 处 UGC 文本审核、2 处登录守卫、2 处防重提交锁、库存校验、6 处 image[0] 安全取值"),
    # 2026-11-19 生产运营增量
    dict(module="M6 管理后台", name="Web 运营管理后台（商品 / 订单 / 内容 / 店铺）", status="已完成",
         note="Vue3 + Vite 静态后台已部署，业务入口和权限校验已实测"),
    dict(module="M6 管理后台", name="商品人工审核（详情 / 通过 / 驳回并下架）", status="已完成",
         note="商品管理 → 审核 → 详情 → 通过 / 驳回，已部署并验证"),
    dict(module="M6 管理后台", name="运营账号管理（super_admin 创建 admin）", status="已完成",
         note="admin02 已创建，运营人员微信 openid 待绑定"),
    dict(module="云端基础设施", name="COS Web 直传与跨域配置", status="已完成",
         note="后台商品图片上传成功，CORS 已配置并实测"),
    dict(module="云端基础设施", name="小程序真机 COS 图片上传", status="已完成",
         note="帖子图片真机上传、保存、回显已验证"),
    dict(module="M5 通用底座", name="审核回调云函数 auditCallback", status="已部署",
         note="统一回调入口、验签、traceId 回写审核状态"),
    dict(module="M6 管理后台", name="后台会话持久化与登录态修复", status="已完成",
         note="localStorage + sessionStorage 双存储，解决反复登录过期"),
    dict(module="M6 管理后台", name="历史商品兼容编辑与图片维护", status="已完成",
         note="无 ownerId 历史商品支持管理员编辑、图片上传和保存"),
    dict(module="M5 通用底座", name="帖子发布本地媒体硬拦截", status="已完成",
         note="上传失败时禁止发布 wxfile/http://tmp 本地路径"),
    dict(module="云端基础设施", name="生产云函数部署与 HTTP 网关闭环", status="已完成",
         note="webAdmin / goodsAdmin / auditAdmin 等生产函数已部署并验证"),
]

# 78 项基线中「非已完成」9 项的复核结果（id -> (当前状态, 说明)）
RECHECK = {
    "9.5": ("已完成", "tabBar 图标已补齐（iconPath / selectedIconPath 五套）"),
    "9.6": ("已完成", "git push 已打通（强制 HTTP/1.1 + 代理），代码已推至 origin main"),
    "4.7": ("已完成", "一期按「线下收款、不代收房费、不按比例抽佣」落地，二期支付接入点已预留"),
    "3.13": ("已完成", "选品策略已调整为「首期 18 种」：国家 87 种食药物质目录内、非试点品种，已通过 LAUNCH_FOOD_IDS 白名单锁定，对外 32 条（18+共港5+杂粮5+生鲜4）；真实商品图待拍"),
    "7.8": ("部分完成", "全站搜索页已上线；GEO 优化未启动"),
    "3.12": ("部分完成", "orderPay / payNotify 已部署，待商户号 + 6 个环境变量 + 闸门解禁"),
    "4.9": ("待启动", "房源仍为本地占位图，实拍素材待提供"),
    "7.6": ("已完成", "2026-10-25 已在 mp 后台开启（微信 AI 总开关 + 自动模式），零开发接入微信 AI 生态"),
    "7.7": ("需用户办理", "微信 AI 开发模式内测资格需本人申请，代码不进正式版"),
}

# 上线前真实缺口
GAPS = [
    dict(tag="外部资质", title="备案与证照（阻断上线，非开发问题）",
         items=["小程序 ICP 备案（7–20 天，最长的一根钉子）—— 当前唯一阻断项",
                "微信支付商户号：✅ 已批且 6 个环境变量已配到云端（配置侧完成，只等备案解闸）",
                "小程序类目选择与类目资质（选错直接被拒）",
                "住宿相关合规：项目已定「不代收房费、不按比例抽佣」"],
         impact="影响：备案不下发，支付不能开、不能提审正式版"),
    dict(tag="真实数据", title="业务数据已有云端真源，但素材仍是占位图",
         items=["首期 18 种商品的真实商品图（36–54 张，命名 food/{id}-1.jpg；现有为本地占位图，已加 @error 兜底）",
                "房源实拍图 / 真实 CDN 图床（现有为本地占位图）",
                "真实背景音乐（现有为占位曲库）",
                "✅ 云库已灌入与本地同源的种子数据：foods 32 / yards 7 / posts 50 / food_reviews 192（2026-10-27）"],
         impact="影响：演示能跑通，提审时内容真实性可能被质疑"),
    dict(tag="生产化", title="内容审核与对象存储尚未生产化",
         items=["审核任务现为内存 Map，进程重启即丢，需持久化",
                "审核结果订阅消息未做",
                "✅ 文本审核已切 msgSecCheck（2026-10-26）：云函数 msgSecCheck 已上线 + 后端 /security/text/check，"\
                "并修掉前端调用不存在 API 的致命 bug",
                "微信回调安全模式（AES 解密）未实现",
                "USE_UPLOAD=false，图片未真正上云"],
         impact="影响：UGC 上线前必须补齐，否则风险内容无法追溯"),
    dict(tag="用户办理", title="隐私接口声明（提审卡点，需后台操作）",
         items=["小程序后台 → 用户隐私保护指引：勾选「相册」「摄像头」并提交通过",
                "代码侧已就绪：__usePrivacyCheck__ 已开 + ensurePrivacyAuthorize() 已接入选图/保存海报",
                "未用到的别勾：位置、手机号、通讯录、麦克风、用户信息"],
         impact="影响：后台未声明 → 相册接口被禁用 + 提审以「未声明隐私接口」驳回"),
    dict(tag="开关", title="待切换的环境开关",
         items=["PAY_GATE_MODE：备案期间 off → 通过后 on（✅ 已核实 off，2026-10-25）",
                "WX_PAY_ENABLED / 商户号 6 个环境变量（✅ 已配齐，闸门是唯一防线）",
                "USE_UPLOAD：CDN 域名就绪后 true",
                "微信 AI 自动模式：✅ 已开启（2026-10-25，总开关 + 自动模式）",
                "USE_CLOUD_SHOP：✅ 已 true（食材商品域走云）",
                "USE_CLOUD_CONTENT：✅ 2026-10-27 起 true（内容域 UGC 读写均已上云；改回 false 即回滚且有本地兜底）"],
         impact="影响：都是改配置，代码不用动，但需要有人去点"),
]

# 发布路径
TIMELINE = [
    ("代码骨架封板", "53 页全部有实现，占位入口已清零，主包余量 410KB", "done"),
    ("上传体验版 0.9.13", "已上传，需在小程序后台「设为体验版」并添加体验成员", "now"),
    ("体验版 0.9.13 已设为体验版", "2026-10-25 用户确认；体验成员可在微信内直接打开", "done"),
    ("支付闸门核实为 off", "云 API 实测 PAY_GATE_MODE=off（显式设置）；商户号已配齐，闸门是唯一防线", "done"),
    ("ICP 备案下发", "当前唯一阻断项，7–20 天，建议最早启动", "block"),
    ("全站体检 + UGC 审核补漏", "2026-10-27：补 5 处文本审核、2 处登录守卫、2 处防重提交、库存校验、占位页清理", "done"),
    ("云库灌种子 + 数据隔离加固", "2026-10-27：一键灌库 32 商品 / 50 帖 / 192 评价；私有集合强制 openid 过滤", "done"),
    ("内容域读写全量上云", "2026-10-27：USE_CLOUD_CONTENT=true，修 contentWrite 业务 id 误用与读写开关分叉", "done"),
    ("解闸自测", "PAY_GATE_MODE=whitelist，用自己的 openid 跑 1 元单，确认回调 paid 到账再全量", "block"),
    ("代码提审", "补齐真实素材与内容审核生产化后再提，避免被打回", "block"),
    ("发布正式版并解闸", "先 whitelist 跑 1 元自测（回调 paid 到账），再 PAY_GATE_MODE=on 全量放开", "block"),
]

# 风险提示
RISKS = [
    ("支付闸门已核实为 off（2026-10-25 云 API 实测）",
     "PAY_GATE_MODE=off 为显式设置（不是未设置的默认值），备案期间安全。脚本 scripts/pay-gate.js 可随时复查。"
     "注意：白名单变量 PAY_GATE_ALLOW_OPENIDS 里已有一个测试 openid，切到 whitelist 档时该账号可真付",
     "backend/scripts/pay-gate.js（直连 SCF GetFunction）"),
    ("商户号已配齐，闸门是唯一防线",
     "云端已配置 MCH_ID 与 API_V3_KEY / 证书序列号 / 商户私钥 / 平台公钥 / 回调地址，"
     "不存在「商户号没配所以不会真扣款」的兜底。解闸前必须完成备案 + 1 元自测",
     "SCF 环境变量实测"),
    ("✅ 占位页已彻底下线（原风险已消除）",
     "2026-10-27 已删除 src/pages/module-placeholder 目录与 pages.json 注册，"
     "首页 goModule 兜底分支改为「功能开发中」toast。此项从风险列表移出",
     "src/pages.json / src/pages/index/index.vue"),
    ("内容域已上云，需真机验证读写一致性",
     "USE_CLOUD_CONTENT 已于 2026-10-27 置 true。务必在开发者工具/真机跑一遍「发帖→列表可见→点赞→评论」，"
     "确认 contentWrite 写入的字段能被列表读出来。回滚只需改回 false（读侧有本地兜底）",
     "src/env.js / backend/cloudfunctions/contentWrite"),
    ("88 项阶段基线已锁定",
     "原始 78 项 + 首轮新增 10 项构成当前阶段基线；Web 后台、COS 直传、商品人工审核、运营账号等 11 月新增能力继续单列，避免重复计数",
     "audit_constants.py / 审计看板（2026-11-19）"),
]
