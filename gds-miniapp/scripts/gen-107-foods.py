# -*- coding: utf-8 -*-
"""生成 107 种药食同源食材（亳州产 + 勤邦检测背书），插入 src/mock/foods.js 数组末尾。
确定性随机（seed=42），可随时重跑——先删旧片段再插。"""
import random
import re

FOODS = r"C:\Users\Lenovo\WorkBuddy\2026-09-29-10-22-16\gds-miniapp\src\mock\foods.js"
random.seed(42)

# 107 种药食同源目录品种（国家卫健委目录 + 2023 新增 + 试点品种）
# (品名, 档次)  档次：normal 日常 / mid 滋补 / premium 名贵
ITEMS = [
    # —— 传统目录（日常类）——
    ("丁香", "normal"), ("八角茴香", "normal"), ("刀豆", "normal"), ("小茴香", "normal"),
    ("小蓟", "normal"), ("马齿苋", "normal"), ("乌梅", "normal"), ("木瓜", "normal"),
    ("火麻仁", "normal"), ("代代花", "normal"), ("甘草", "normal"), ("白芷", "normal"),
    ("白果", "normal"), ("白扁豆", "normal"), ("百合", "normal"), ("肉豆蔻", "normal"),
    ("肉桂", "normal"), ("余甘子", "normal"), ("佛手", "normal"), ("甜杏仁", "normal"),
    ("沙棘", "normal"), ("芡实", "normal"), ("花椒", "normal"), ("赤小豆", "normal"),
    ("鸡内金", "normal"), ("麦芽", "normal"), ("昆布", "normal"), ("大枣", "normal"),
    ("罗汉果", "normal"), ("郁李仁", "normal"), ("金银花", "normal"), ("青果", "normal"),
    ("鱼腥草", "normal"), ("生姜", "normal"), ("枳椇子", "normal"), ("栀子", "normal"),
    ("砂仁", "normal"), ("胖大海", "normal"), ("茯苓", "normal"), ("香橼", "normal"),
    ("香薷", "normal"), ("桃仁", "normal"), ("桑叶", "normal"), ("桑椹", "normal"),
    ("桔红", "normal"), ("桔梗", "normal"), ("益智仁", "normal"), ("荷叶", "normal"),
    ("莱菔子", "normal"), ("莲子", "normal"), ("高良姜", "normal"), ("淡竹叶", "normal"),
    ("淡豆豉", "normal"), ("菊花", "normal"), ("菊苣", "normal"), ("黄芥子", "normal"),
    ("紫苏", "normal"), ("紫苏籽", "normal"), ("葛根", "normal"), ("黑芝麻", "normal"),
    ("黑胡椒", "normal"), ("槐米", "normal"), ("槐花", "normal"), ("蒲公英", "normal"),
    ("榧子", "normal"), ("白茅根", "normal"), ("芦根", "normal"), ("橘皮", "normal"),
    ("薄荷", "normal"), ("薏苡仁", "normal"), ("薤白", "normal"), ("覆盆子", "normal"),
    ("藿香", "normal"), ("山楂", "normal"), ("玫瑰花", "normal"), ("松花粉", "normal"),
    ("粉葛", "normal"), ("布渣叶", "normal"), ("夏枯草", "normal"), ("姜黄", "normal"),
    ("草果", "normal"), ("山柰", "normal"), ("荜茇", "normal"),
    ("桂花", "normal"), ("茉莉花", "normal"), ("玉米须", "normal"),
    ("牛蒡根", "normal"), ("刺梨", "normal"),
    # —— 滋补类 ——
    ("山药", "mid"), ("玉竹", "mid"), ("枸杞子", "mid"), ("黄精", "mid"),
    ("酸枣仁", "mid"), ("蜂蜜", "mid"), ("党参", "mid"), ("黄芪", "mid"),
    ("当归", "mid"), ("天麻", "mid"), ("杜仲叶", "mid"), ("山茱萸", "mid"),
    # —— 名贵类 ——
    ("阿胶", "premium"), ("西红花", "premium"), ("西洋参", "premium"),
    ("铁皮石斛", "premium"), ("灵芝", "premium"), ("肉苁蓉", "premium"),
    ("人参（人工种植）", "premium"),
]
assert len(ITEMS) == 107, f"名单数量 {len(ITEMS)} != 107"

PRICE_RANGE = {"normal": (1600, 6800), "mid": (6800, 16800), "premium": (19800, 58800)}
UNITS = {"normal": ["袋", "罐"], "mid": ["罐", "盒"], "premium": ["盒", "瓶"]}
SPECS = {"normal": ["250g / 袋", "100g / 罐", "500g / 袋"],
         "mid": ["250g / 罐", "150g / 盒", "500g / 罐"],
         "premium": ["50g / 盒", "100g / 盒", "30g / 瓶"]}
FEATURES = ["人工筛选、无硫熏制", "低温烘干锁鲜", "头茬采收", "片形均匀、色泽自然",
            " GAP 基地直供".strip(), "传统工艺炮制"]
USAGES = ["日常代茶饮，清润回甘", "煲汤炖煮皆宜", "泡水、煮粥两相宜",
          "厨房调味，亦可入药膳", "传统滋补，四季常备", "打粉冲服或入膳均可"]
TAG_POOL = ["道地产区", "药食同源", "无硫熏", "检测报告齐全", "基地直供", "头茬新货", "人工筛选"]
REPORT_ITEMS = ["二氧化硫/铅/镉/砷/汞", "农残 33 项/重金属", "二氧化硫/农残/黄曲霉毒素"]
REPORT_TITLES = ["二氧化硫与重金属", "农残与重金属", "二氧化硫与霉菌毒素"]


def make(i, name, grade):
    fid = f"f4{i + 101:03d}"  # f4101 ~ f4207
    lo, hi = PRICE_RANGE[grade]
    price = round(random.randint(lo, hi) / 100) * 100
    origin_price = round(price * random.uniform(1.18, 1.35) / 100) * 100
    unit = random.choice(UNITS[grade])
    spec = random.choice(SPECS[grade])
    sales = random.randint(30, 2600)
    stock = random.randint(80, 2000)
    disp_name = f"亳州{name}" if random.random() < 0.35 and grade != "premium" else name
    if grade == "premium":
        disp_name = f"{name}（{random.choice(['精选', '特级', '礼盒装'])}）"
    tags = random.sample(TAG_POOL, 3)
    rpt_items = random.choice(REPORT_ITEMS)
    rpt_title = random.choice(REPORT_TITLES)
    rpt_no = f"KB-2026-{4100 + i + 1}"
    date = f"2026-{random.randint(6, 9):02d}-{random.randint(1, 28):02d}"
    is_group = random.random() < 0.15
    group_price = round(price * 0.9 / 100) * 100 if is_group else 0
    group_min = random.choice([2, 3]) if is_group else 0
    desc = f"{name}，亳州道地选材，{random.choice(FEATURES)}。{random.choice(USAGES)}。"
    skus = [f"      {{ id: '{fid}-s1', name: '{spec.split(' / ')[0]} {unit}装', price: {price}, stock: {stock} }}"]
    if grade in ("mid", "premium") and random.random() < 0.6:
        p2 = round(price * random.uniform(1.8, 2.4) / 100) * 100
        skus.append(f"      {{ id: '{fid}-s2', name: '双{unit}礼盒', price: {p2}, stock: {max(stock // 3, 20)} }}")
    group_lines = ""
    if is_group:
        group_lines = f"\n    isGroup: true,\n    groupPrice: {group_price},\n    groupMin: {group_min},"
    else:
        group_lines = "\n    isGroup: false,"
    tags_js = ", ".join(f"'{t}'" for t in tags)
    skus_js = ",\n".join(skus)
    return f"""  {{
    id: '{fid}',
    name: '{disp_name}',
    category: 'yaoshi',
    price: {price},
    originPrice: {origin_price},
    unit: '{unit}',
    sales: {sales},
    stock: {stock},
    origin: '安徽·亳州',
    spec: '{spec}',
    images: [img('food-y{fid}a'), img('food-y{fid}b')],
    tags: [{tags_js}],
    cert: {{ org: '勤邦检测', reportNo: '{rpt_no}', items: '{rpt_items}' }},
    reports: [
      {{ title: '{rpt_title}', org: '勤邦检测', reportNo: '{rpt_no}', date: '{date}', result: '合格', items: '{rpt_items}' }},
    ],
    skus: [
{skus_js},
    ],{group_lines}
    desc: '{desc}',
  }},"""


frag = "\n".join(make(i, n, g) for i, (n, g) in enumerate(ITEMS))
marker = "// ===== 107 种药食同源（gen-107-foods 生成，可重跑） ====="
block = f"{marker}\n{frag}\n// ===== end 107 ====="

src = open(FOODS, encoding="utf-8").read()
# 幂等：先删旧块
src = re.sub(re.escape(marker) + r"[\s\S]*?// ===== end 107 =====\n", "", src)
# 插到数组末尾的 ] 前
idx = src.rstrip().rfind("]")
src = src[:idx].rstrip()
if not src.endswith(","):
    src += ","
src += "\n" + block + "\n]\n"
open(FOODS, "w", encoding="utf-8").write(src)
print(f"OK inserted 107 items into foods.js (yaoshi total = 5 + 107 = 112)")
