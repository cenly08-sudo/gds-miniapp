# -*- coding: utf-8 -*-
"""生成耕读社 mock 占位图：40 张 800x800 田园风渐变图，输出到 src/static/mock/"""
import os
from PIL import Image, ImageDraw, ImageFont

OUT = os.path.join(os.path.dirname(__file__), "..", "src", "static", "mock")
os.makedirs(OUT, exist_ok=True)

SIZE = 400
N = 40

# 耕读社田园调色板（顶部色, 底部色）
PALETTES = [
    ((46, 91, 63), (143, 180, 142)),    # 深绿 → 抹茶
    ((31, 66, 48), (94, 143, 111)),     # 墨绿 → 草绿
    ((74, 122, 111), (168, 197, 178)),  # 青 → 浅青
    ((139, 107, 74), (217, 185, 138)),  # 棕 → 麦色
    ((90, 143, 111), (232, 220, 196)),  # 草绿 → 米白
    ((58, 94, 78), (180, 199, 168)),    # 松绿 → 豆绿
    ((120, 94, 60), (222, 196, 148)),   # 褐 → 杏
    ((38, 78, 66), (150, 187, 160)),    # 深松 → 灰绿
]
WORDS = list("山田茶菊书院米谷菜花禾溪竹云雁果蜜药谷豆")
FONT_PATH = r"C:\Windows\Fonts\msyh.ttc"


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def make(i):
    top, bottom = PALETTES[i % len(PALETTES)]
    img = Image.new("RGB", (SIZE, SIZE), top)
    d = ImageDraw.Draw(img)

    # 垂直渐变
    for y in range(SIZE):
        d.line([(0, y), (SIZE, y)], fill=lerp(top, bottom, y / SIZE))

    # 太阳/月亮
    sun_x = SIZE - 150 - (i % 3) * 60
    sun_y = 120 + (i % 4) * 30
    sun_r = 55 + (i % 3) * 8
    d.ellipse([sun_x - sun_r, sun_y - sun_r, sun_x + sun_r, sun_y + sun_r],
              fill=lerp(bottom, (255, 255, 255), 0.55))

    # 三层远山剪影
    for layer in range(3):
        base = SIZE - 140 - layer * 90
        color = lerp(top, (0, 0, 0), 0.25 + layer * 0.15)
        pts = [(0, SIZE)]
        x = 0
        k = 0
        while x <= SIZE:
            peak = base - ((i * 37 + layer * 53 + k * 91) % 110)
            pts.append((x, peak))
            x += 130 + ((i + k) % 3) * 40
            pts.append((min(x, SIZE), base + 30))
            k += 1
        pts.append((SIZE, SIZE))
        d.polygon(pts, fill=color)

    # 中央主题大字
    word = WORDS[i % len(WORDS)]
    try:
        f_big = ImageFont.truetype(FONT_PATH, 200)
        f_small = ImageFont.truetype(FONT_PATH, 34)
    except Exception:
        f_big = ImageFont.load_default()
        f_small = ImageFont.load_default()
    bbox = d.textbbox((0, 0), word, font=f_big)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    d.text(((SIZE - tw) / 2 - bbox[0], SIZE * 0.32 - bbox[1]), word,
           font=f_big, fill=(255, 255, 255, 220))

    # 底部品牌小字
    brand = f"耕读社 · {i + 1:02d}"
    bb = d.textbbox((0, 0), brand, font=f_small)
    d.text(((SIZE - (bb[2] - bb[0])) / 2, SIZE - 60), brand,
           font=f_small, fill=(255, 255, 255))

    out = os.path.join(OUT, f"ph-{i + 1:02d}.jpg")
    img.save(out, "JPEG", quality=45)
    return out


if __name__ == "__main__":
    for i in range(N):
        p = make(i)
    print(f"OK generated {N} images -> {os.path.abspath(OUT)}")
