# -*- coding: utf-8 -*-
"""生成 30 篇示例帖子（院子/生鲜/药食同源/综合），幂等插入 src/mock/posts.js。
同时扩充 commentSeed 评论。确定性 seed=7。"""
import re
import random

POSTS = r"C:\Users\Lenovo\WorkBuddy\2026-09-29-10-22-16\gds-miniapp\src\mock\posts.js"
random.seed(7)

AUTHORS = [
    ("u2001", "阿禾", "会员"), ("u2003", "沁园食记", "会员"), ("u2004", "林一", "社员"),
    ("u2005", "小满", "会员"), ("u2006", "铁蛋", "社员"), ("u2007", "山月", "会员"),
    ("u2008", "禾下", "社员"), ("u2009", "知耕", "会员"), ("u2010", "半亩", "社员"),
    ("u2011", "溪云", "会员"), ("u2012", "种豆南山", "社员"), ("u2002", "老周种田", "管理员"),
]
AVATAR_SEED = {"阿禾": "ahe", "沁园食记": "qinyuan", "林一": "lin", "小满": "xiaoman", "铁蛋": "tietie"}

# (topicKey, 标题, 正文, linkedGoods(id,name,price)|None, linkedYard(id,name)|None, 互动量级hot/mid/new)
T = []
# ===== 院子类 10 篇 =====
T += [
    ("tianyuan", "在婺源山居小院住了一周，说说真实感受",
     "冲着油菜花尾巴去的，结果住下就不想走。\n清晨推窗是山雾，晚上抬头是星星。房东阿元的菜园随摘随吃，孩子第一次知道黄瓜是有刺的。\n要说缺点：山路窄，新手司机慢点开。",
     None, ("y4001", "婺源山居小院"), "hot"),
    ("tianyuan", "莫干山竹林院的清晨，是被鸟叫醒的",
     "五点半，竹林里一层薄雾，鸟叫得比闹钟准。\n泡一壶白茶坐在廊下，什么都不干，也不觉得浪费。\n二十个人住得下，我们十二个大人五个孩子，烧烤架都用上了。",
     None, ("y4002", "莫干山竹林院"), "hot"),
    ("gengdu", "紫阳书院月度共读，这期读《齐民要术》",
     "每月一期的共读雷打不动。\n这期读《齐民要术》卷二，讲到古人怎么选种、怎么观土，一屋子人听得入神。\n山长说：耕读不是复古，是把快丢掉的本事捡回来。",
     None, ("y4003", "紫阳书院"), "mid"),
    ("tianyuan", "带孩子在从化分院过了个周末",
     "周六摘菜、喂鸡、溯溪，周日睡到自然醒。\n孩子回去路上问：爸爸我们下次什么时候再来？\n这大概就是分院存在的意义。",
     None, ("y4004", "从化分院"), "mid"),
    ("laodong", "城市别墅院子也能种菜？我的 30 天实验",
     "搬进带院子的房子第一件事：翻了 20 平米土。\n30 天，小白菜收了两茬，番茄挂了果。\n物业来看了三次，最后问能不能也给他们划一块。",
     None, ("y4005", "城市别墅·禾风院"), "hot"),
    ("gengdu", "老周的书房院子，适合闭关写作",
     "三面书一面田，wifi 有但你会主动关掉。\n在这住了五天，写完拖了半年的两章。\n月租比市区一个工位还便宜，安静是最大的奢侈品。",
     None, ("y4006", "老周的书房院子"), "mid"),
    ("tianyuan", "洱海边的院子，十月最舒服",
     "风停了，游客散了，洱海把安静还给本地人。\n阿野的院子在村子高处，看海不看人头。\n十月来的话，记得带件外套，早晚凉。",
     None, ("y4007", "洱海听风院"), "mid"),
    ("jiankang", "本草药园院子，跟着老师认药的一天",
     "薄荷和留兰香怎么分？车前草长在哪？\n老师带着在园子里转了一天，认了三十多种药食同源的本草。\n原来我们喝的花草茶，活体的样子这么精神。",
     None, ("y4008", "本草药园"), "mid"),
    ("gengdu", "选院子三看：看水、看土、看邻居",
     "看了十几个院子，总结三条：\n一看水——有没有活水，夏天蚊子多不多；二看土——能种东西的院子才有生命力；三看邻居——半夜狗叫和清晨鸡鸣，你总得接受一样。\n其余的，都是锦上添花。",
     None, ("y4001", "婺源山居小院"), "mid"),
    ("tianyuan", "周租和月租哪个划算？算笔账",
     "以山居小院为例：周租 2800，月租 8800。\n住满 4 周，月租省 2400，还送两次菜园采摘。\n我的建议：第一次先周租试住，对眼了再签月。",
     None, ("y4005", "城市别墅·禾风院"), "new"),
]
# ===== 生鲜/供港类 8 篇 =====
T += [
    ("shian", "供港蔬菜到底好在哪？检测员朋友说了实话",
     "朋友在检测机构干了八年，原话：供港菜不是不打药，是每一次打药都有记录、每一批都留样。\n68 项农残筛查合格才放行。\n所以那箱菜贵在哪？贵在可追溯。",
     ("f3001", "供港蔬菜礼盒", 12800), None, "hot"),
    ("laodong", "增城供港基地一日记：凌晨四点的采摘",
     "凌晨四点，头灯一亮，菜农就开始下棚了。\n菜要在太阳出来前采完，6 小时内进冷链，这是供港的硬规矩。\n我们中午吃到的那口脆甜，是别人摸黑抢出来的。",
     ("f3001", "供港蔬菜礼盒", 12800), None, "hot"),
    ("shian", "时令六品开箱：这一箱够我家吃四天",
     "两大一小，一箱六品：菜心、芥蓝、奶白菜、秋葵、彩椒、菌菇。\n第一天白灼菜心，第二天蒜蓉芥蓝，第四天彩椒炒蛋收尾。\n冷链箱到家还是凉的，菜梗切口都是新鲜的。",
     ("f3001", "供港蔬菜礼盒", 12800), None, "mid"),
    ("shian", "给孩子选菜，我只看这三个指标",
     "一看检测报告有没有编号，二看产地能不能追溯，三看损耗——运输三天还水灵的，要么冷链好，要么泡过东西。\n前两条耕读社的供港菜都满足，第三条我盯了半年，没踩过雷。",
     ("f3001", "供港蔬菜礼盒", 12800), None, "mid"),
    ("shian", "活鱼到家还蹦跶：冷链不是玄学",
     "下单的鲈鱼，到家电解水充氧袋还冒着凉气。\n杀鱼的时候鱼尾巴还在动。\n以前觉得「鲜活直达」是广告词，这次是真服了。",
     ("f3007", "鲜活鲈鱼·冷链直达", 8800), None, "mid"),
    ("jiankang", "杂粮怎么搭？五种粗粮的黄金比例",
     "营养师朋友给的配比：燕麦 3、糙米 3、黑米 2、红豆 1、薏米 1。\n提前泡两小时，电饭煲杂粮模式，出锅又糯又香。\n血糖高的长辈把白米减半掺着吃，一个月后指标好看了。",
     ("f3006", "五谷杂粮组合装", 9600), None, "mid"),
    ("jiankang", "小米熬粥出油的关键，在水也在米",
     "新米、矿泉水、水开下米、小火四十分钟，米油厚得能挂勺。\n去年囤的陈米怎么熬都清汤寡水，换了当季新米才明白：不是手艺问题，是米的问题。",
     ("f3006", "五谷杂粮组合装", 9600), None, "new"),
    ("shian", "收到菜先别急着洗，保存有讲究",
     "绿叶菜别洗！厨房纸包好装保鲜袋，冷藏能挺四天。\n菌菇纸袋装别密封，番茄别进冰箱。\n一箱供港菜吃五天不坏的秘诀，全在这了。",
     ("f3001", "供港蔬菜礼盒", 12800), None, "new"),
]
# ===== 药食同源类 10 篇 =====
T += [
    ("jiankang", "枸杞泡水，别再用 100 度开水了",
     "滚水一冲，枸杞里的甜菜碱和类胡萝卜素先死一半。\n60 度左右温水，泡 5 分钟，水色微黄透亮才对。\n最后把枸杞嚼了，精华一大半在果肉里。",
     ("f4191", "枸杞子", 8600), None, "hot"),
    ("jiankang", "山药这样吃，健脾不滞气",
     "铁棍山药蒸着吃最养人，但一次别超过两段。\n和小米同煮成糊，早上喝一碗，胃里一整天都舒服。\n切片晒干的怀山片，煲骨头汤记得最后半小时再放。",
     ("f4189", "山药", 7200), None, "mid"),
    ("jiankang", "黄芪配枸杞，我喝了一个冬天的感受",
     "黄芪 5 片、枸杞一小把，保温杯焖一晚，第二天当水喝。\n一个冬天下来，往年必感冒两次的我，今年全勤。\n个体差异大，容易上火的朋友减半喝。",
     ("f4196", "黄芪", 9800), None, "hot"),
    ("shian", "胎菊和贡菊分不清？一文讲透",
     "胎菊是未开的花蕾，贡菊是全开的花。\n泡茶选胎菊，汤色清亮回甘；煮梨汤选贡菊，味浓耐煮。\n亳州胎菊看朵形：完整、米黄、不碎，就是好货。",
     ("f3002", "亳州黄菊（胎菊）", 3800), None, "mid"),
    ("jiankang", "酸枣仁助眠，喝对时间才有效",
     "不是困了才喝，是晚饭后一小时喝。\n酸枣仁 10g 捣碎，配百合 5g，煮 20 分钟。\n连喝两周，躺下到睡着从一小时缩到二十分钟。亲测，贵在坚持。",
     ("f4193", "酸枣仁", 11800), None, "mid"),
    ("jiankang", "土蜂蜜和浓缩蜜，怎么一眼分辨",
     "三招：一看结晶，土蜂蜜冬天天冷自然结晶，细腻如脂；二摇瓶子，真蜜气泡细而持久；三滴纸巾，不渗开成珠。\n超市浓缩蜜三样全反。",
     ("f4194", "蜂蜜", 8800), None, "mid"),
    ("jiankang", "阿胶糕自己熬，成本省一半",
     "阿胶块打粉，黄酒泡 48 小时，加核桃、黑芝麻、红枣、枸杞，小火熬到挂旗。\n模具一压，切片装罐。算下来一罐成本不到成品价一半。\n就是费工夫，周末腾出半天刚刚好。",
     ("f4201", "阿胶", 46800), None, "new"),
    ("jiankang", "金银花加薄荷，夏天的救命茶",
     "暑气最盛那几天，金银花一小撮、薄荷叶三片，冷水下壶煮开就关火。\n放温了喝，从喉咙凉到胃里。\n孩子户外回来喝一杯，比冰饮料强百倍。",
     ("f3002", "亳州黄菊（胎菊）", 3800), None, "new"),
    ("jiankang", "三伏天的祛湿茶方：薏米赤小豆",
     "薏米先炒到微黄去寒性，和赤小豆 1:1，养生壶煮 40 分钟。\n喝一天，小便都通畅些。\n注意：赤小豆不是红豆，细长的那个才是。",
     ("f3006", "五谷杂粮组合装", 9600), None, "mid"),
    ("shian", "玫瑰花茶怎么选，看这三点",
     "一看色：自然暗紫红，太鲜艳的可能熏过；二闻香：清甜不冲鼻；三泡水：花瓣慢慢舒展、水色浅金。\n硫磺熏过的，第一泡就有股呛味，直接退。",
     None, None, "new"),
]
# ===== 综合 2 篇 =====
T += [
    ("gengdu", "回村三年，我的收入结构变了",
     "第一年吃老本，第二年靠接单，第三年：院子月租 + 食材团购 + 内容分成，三笔钱都活了。\n收入总数没比城里高多少，但每一分钱都赚得踏实。\n耕读这条路，慢，但它是条路。",
     None, None, "hot"),
    ("gengdu", "耕读社一周年，谢谢每一位同路人",
     "从 3 个人的小群，到今天 2000 多位社员。\n有人在这里找到了院子，有人找到了食材，更多人找到了一种不慌不忙的日子。\n一周年，没什么大活动，给大家鞠躬了。路还长，一起慢慢走。",
     None, None, "hot"),
]
assert len(T) == 30, f"帖子数 {len(T)} != 30"

COMMENTS_POOL = [
    "写得实在，收藏了。", "同感，慢就是快。", "请问楼主在哪个省？",
    "看了三遍，每遍都有新收获。", "这就是我想要的日子。", "已下单，坐等收货。",
    "学习了，回去就试。", "说到心坎里了。", "图拍得真好。", "蹲一个后续。",
    "我家孩子也是，去了不想走。", "这个价格值。", "检测编号查过了，是真的。",
    "宝妈路过，太需要这种攻略了。", "已分享给家人群。",
]
COMMENTERS = ["阿禾", "沁园食记", "林一", "小满", "铁蛋", "山月", "禾下", "知耕", "半亩", "溪云"]

HOT = (60, 420)
MID = (12, 90)
NEW = (2, 15)


def stats(level):
    lo, hi = {"hot": HOT, "mid": MID, "new": NEW}[level]
    likes = random.randint(lo, hi)
    comments = max(1, int(likes * random.uniform(0.08, 0.25)))
    shares = max(1, int(likes * random.uniform(0.1, 0.35)))
    views = likes * random.randint(6, 12)
    return likes, comments, shares, views


def esc(s):
    return s.replace("\\", "\\\\").replace("'", "\\'").replace("\n", "\\n")


posts_frag = []
comments_frag = []
now_offset = 0
for i, (topic, title, content, goods, yard, level) in enumerate(T):
    pid = f"p1{101 + i}"  # p1101 ~ p1130
    uid, uname, ulevel = random.choice(AUTHORS)
    avaseed = AVATAR_SEED.get(uname, "u" + uname)
    likes, comments, shares, views = stats(level)
    img_n = random.choice([1, 2, 3, 4])
    images = ", ".join(f"img('{pid}-{k + 1}')" for k in range(img_n))
    goods_js = "null"
    if goods:
        goods_js = f"{{ id: '{goods[0]}', name: '{esc(goods[1])}', price: {goods[2]} }}"
    yard_js = "null"
    if yard:
        yard_js = f"{{ id: '{yard[0]}', name: '{esc(yard[1])}' }}"
    # 时间：hot 在近 2 天，mid 近 5 天，new 近 12 小时
    if level == "hot":
        ago = f"{random.randint(2, 40)} * 60 * 60 * 1000"
    elif level == "mid":
        ago = f"{random.randint(1, 5)} * DAY"
    else:
        ago = f"{random.randint(1, 11)} * 60 * 60 * 1000"
    in_plaza = "true" if max(likes, shares) >= 10 or views >= 10 else "false"
    audio_js = "null"
    if i in (0, 1, 5, 30 - 1):
        audio_js = ("{ id: 'bgm-010', name: '山雾', artist: '平台曲库', "
                    "url: 'https://music.163.com/song/media/outer/url?id=0.mp3', source: 'library' }")
    posts_frag.append(f"""  {{
    id: '{pid}',
    authorId: '{uid}',
    authorName: '{uname}',
    authorAvatar: ava('{avaseed}'),
    authorLevel: '{ulevel}',
    topicKey: '{topic}',
    title: '{esc(title)}',
    content:
      '{esc(content)}',
    images: [{images}],
    audio: {audio_js},
    likes: {likes},
    comments: {comments},
    shares: {shares},
    views: {views},
    isInPlaza: {in_plaza},
    linkedGoods: {goods_js},
    linkedYard: {yard_js},
    createdAt: now - {ago},
    liked: false,
  }},""")
    # 评论：hot 3 条、mid 2 条、new 0~1 条
    n_c = {"hot": 3, "mid": 2, "new": 1}[level]
    cs = []
    for k in range(n_c):
        cname = random.choice(COMMENTERS)
        ctext = random.choice(COMMENTS_POOL)
        cs.append(f"    {{ id: '{pid}c{k + 1}', userName: '{cname}', avatar: ava('{AVATAR_SEED.get(cname, 'u' + cname)}'), content: '{ctext}', createdAt: now - {random.randint(10, 600)} * 60 * 1000 }},")
    comments_frag.append(f"  {pid}: [\n" + "\n".join(cs) + "\n  ],")

marker = "// ===== 30 篇示例帖子（gen-30-posts 生成，可重跑） ====="
cmarker = "// ===== 30 篇评论种子 ====="
src = open(POSTS, encoding="utf-8").read()
# 幂等清旧块
src = re.sub(re.escape(marker) + r"[\s\S]*?// ===== end 30 posts =====\n", "", src)
src = re.sub(re.escape(cmarker) + r"[\s\S]*?// ===== end 30 comments =====\n", "", src)

# 帖子插到 export default 数组末尾（export const commentSeed 之前的最后一个 ]）
cs_pos = src.index("export const commentSeed")
arr_end = src.rfind("]", 0, cs_pos)
tail_after_arr = src[arr_end:]  # 先保存尾部，再改 src
src = src[:arr_end].rstrip()
if not src.endswith(","):
    src += ","
src += "\n" + marker + "\n" + "\n".join(posts_frag) + "\n// ===== end 30 posts =====\n" + tail_after_arr

# 评论插到 commentSeed 对象末尾 } 前
cs_end = src.rfind("}")
tail_after_cs = src[cs_end:]  # 先保存尾部，再改 src
src = src[:cs_end].rstrip()
if not src.endswith(","):
    src += ","
src += "\n" + cmarker + "\n" + "\n".join(comments_frag) + "\n// ===== end 30 comments =====\n" + tail_after_cs

open(POSTS, "w", encoding="utf-8").write(src)
print("OK inserted 30 posts + comments into posts.js")
