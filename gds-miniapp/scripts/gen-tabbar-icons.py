# -*- coding: utf-8 -*-
"""生成耕读社 tabBar 4 图标 x 双态（灰 #9a9a9a / 绿 #2e6b4f），81x81 PNG。"""
from PIL import Image, ImageDraw
import os

OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'static', 'tabbar')
os.makedirs(OUT, exist_ok=True)

SIZE = 81
LW = 5  # 线宽
GRAY = (154, 154, 154, 255)    # #9a9a9a
GREEN = (46, 107, 79, 255)     # #2e6b4f

def canvas():
    img = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img)

def save(img, name):
    img.save(os.path.join(OUT, name + '.png'))
    print('ok', name)

def home(color):
    img, d = canvas()
    # 房子轮廓：屋顶 + 墙身 + 门
    d.line([(10, 38), (40, 12), (71, 38)], fill=color, width=LW, joint='curve')
    d.rectangle([17, 38, 64, 70], outline=color, width=LW)
    d.rectangle([34, 50, 47, 70], outline=color, width=LW - 1)
    return img

def plaza(color):
    img, d = canvas()
    # 四宫格（广场/网格）
    g = 12  # 左上起点
    s = 26  # 格宽
    gap = 7
    for r in range(2):
        for c in range(2):
            x0 = g + c * (s + gap); y0 = g + r * (s + gap)
            d.rounded_rectangle([x0, y0, x0 + s, y0 + s], radius=6, outline=color, width=LW - 1)
    return img

def space(color):
    img, d = canvas()
    # 幼苗：茎 + 两片杏仁形叶子（多边形逼近）+ 土地线
    d.line([(40, 68), (40, 36)], fill=color, width=LW)
    # 左叶（从茎中部向左下展开的杏仁）
    d.polygon([(38, 44), (28, 40), (19, 32), (20, 26), (27, 25), (36, 32)], outline=color, width=LW - 1)
    # 右叶（从茎顶向右上展开的杏仁）
    d.polygon([(42, 36), (52, 32), (61, 24), (60, 18), (53, 17), (44, 24)], outline=color, width=LW - 1)
    # 土地
    d.line([(20, 70), (61, 70)], fill=color, width=LW)
    return img

def mine(color):
    img, d = canvas()
    # 人形：头 + 肩
    d.ellipse([30, 12, 51, 33], outline=color, width=LW)
    d.arc([20, 40, 61, 82], start=180, end=360, fill=color, width=LW)
    d.line([(20, 61), (20, 61)], fill=color, width=LW)  # noop keep
    return img

ICONS = [('home', home), ('plaza', plaza), ('space', space), ('mine', mine)]

for name, fn in ICONS:
    save(fn(GRAY), name)
    save(fn(GREEN), name + '-active')
print('done ->', os.path.abspath(OUT))
