# -*- coding: utf-8 -*-
"""生成 tabBar 新图标：健康食材(叶子) / 耕读小院(院子+栅栏)
81x81 PNG，透明底，描边风格对齐现有图标（灰 #9a9a9a / 绿 #2e6b4f）。
"""
from PIL import Image, ImageDraw
import math, os

OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'static', 'tabbar')
SIZE = 81
STROKE = 6
GRAY = (154, 154, 154, 255)
GREEN = (46, 107, 79, 255)


def quad(p0, p1, p2, n=24):
    """二次贝塞尔采样"""
    pts = []
    for i in range(n + 1):
        t = i / n
        x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t ** 2 * p2[0]
        y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t ** 2 * p2[1]
        pts.append((x, y))
    return pts


def draw_leaf(d, c):
    # 叶形：左下到右上的尖椭圆
    a, b = (17, 63), (63, 17)
    upper = quad(a, (22, 22), b)
    lower = quad(b, (58, 58), a)
    d.line(upper + lower, fill=c, width=STROKE, joint='curve')
    # 中脉
    d.line([(22, 58), (56, 24)], fill=c, width=STROKE - 1)
    # 叶柄
    d.line([(17, 63), (12, 69)], fill=c, width=STROKE)
    # 侧脉两根
    d.line([(33, 46), (38, 40)], fill=c, width=4)
    d.line([(45, 35), (50, 29)], fill=c, width=4)


def draw_yard(d, c):
    # 屋顶
    d.line([(12, 38), (40, 14), (68, 38)], fill=c, width=STROKE, joint='curve')
    # 房身
    d.rectangle([20, 38, 60, 66], outline=c, width=STROKE)
    # 门
    d.rectangle([35, 48, 45, 66], outline=c, width=4)
    # 栅栏：两侧立柱 + 横杆
    for x in (8, 72):
        d.line([(x, 48), (x, 72)], fill=c, width=4)
    d.line([(6, 54), (74, 54)], fill=c, width=4)
    d.line([(6, 64), (74, 64)], fill=c, width=4)


def make(name, painter, color):
    img = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    painter(d, color)
    path = os.path.join(OUT, name)
    img.save(path)
    print('ok', path)


for suffix, color in (('', GRAY), ('-active', GREEN)):
    make(f'food{suffix}.png', draw_leaf, color)
    make(f'yard{suffix}.png', draw_yard, color)
print('done')
