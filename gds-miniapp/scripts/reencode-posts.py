# -*- coding: utf-8 -*-
"""把 src/static/posts 下的图就地重编码到目标尺寸/质量，控制主包体积。"""
import os
import io
from PIL import Image

HERE = os.path.dirname(__file__)
OUT = os.path.join(HERE, "..", "src", "static", "posts")
MAXSIDE = int(os.environ.get("RE_MAXSIDE", "480"))
QUALITY = int(os.environ.get("RE_QUALITY", "50"))

before = after = 0
n = 0
for fn in sorted(os.listdir(OUT)):
    if not fn.lower().endswith(".jpg"):
        continue
    p = os.path.join(OUT, fn)
    old = os.path.getsize(p)
    before += old
    im = Image.open(p).convert("RGB")
    w, h = im.size
    s = MAXSIDE / float(max(w, h))
    if s < 1:
        im = im.resize((max(1, int(w * s)), max(1, int(h * s))), Image.LANCZOS)
    im.save(p, "JPEG", quality=QUALITY, optimize=True, progressive=True)
    sz = os.path.getsize(p)
    after += sz
    n += 1
    print("%-20s %6dB -> %6dB" % (fn, old, sz))

print("-" * 46)
print("%d 张   总 %dKB -> %dKB   省 %.0f%%" % (
    n, before / 1024, after / 1024, (1 - after / float(before)) * 100))
