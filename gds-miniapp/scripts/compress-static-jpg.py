# -*- coding: utf-8 -*-
"""把 src/static 下 jpg 最长边缩到 360px，并重压质量72。演示图够用，主包瘦身。"""
import os
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'static')
MAXEDGE = 300
total_before = total_after = 0
changed = 0
for dp, _, fs in os.walk(ROOT):
    for n in fs:
        if not n.lower().endswith('.jpg'):
            continue
        p = os.path.join(dp, n)
        before = os.path.getsize(p)
        im = Image.open(p).convert('RGB')
        w, h = im.size
        if max(w, h) > MAXEDGE:
            r = MAXEDGE / max(w, h)
            im = im.resize((int(w * r), int(h * r)), Image.LANCZOS)
        tmp = p + '.tmp.jpg'
        im.save(tmp, 'JPEG', quality=72, optimize=True, progressive=True)
        after = os.path.getsize(tmp)
        os.replace(tmp, p)
        total_before += before
        total_after += after
        changed += 1
print(f'resized/compressed {changed} files: {total_before/1024:.0f}KB -> {total_after/1024:.0f}KB (saved {(total_before-total_after)/1024:.0f}KB)')
