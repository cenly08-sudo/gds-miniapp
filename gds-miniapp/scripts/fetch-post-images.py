# -*- coding: utf-8 -*-
"""
从 Pixabay CDN 下载免费授权真实照片，压缩后落地到 src/static/posts/

- 图源：Pixabay（Pixabay Content License，免费商用、无需署名）
- 处理：等比缩放到最长边 MAXSIDE，JPEG 质量 QUALITY，optimize
- 主包红线 2MB，务必控制总量

用法：
  <venv-python> scripts/fetch-post-images.py
"""
import os
import sys
import time
import urllib.request
import io

from PIL import Image

# 限流友好：单张最多重试 5 次，指数退避；每张之间固定间隔
RETRIES = 5
BACKOFF = [3, 6, 12, 20, 30]
GAP = 1.5

OUT = os.path.join(os.path.dirname(__file__), "..", "src", "static", "posts")
os.makedirs(OUT, exist_ok=True)

MAXSIDE = 640
QUALITY = 58

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/136.0.7103.177 Safari/537.36")

GET = "https://pixabay.com/get/"

# (输出文件名, pixabay get hash 文件名, 中文说明)
ITEMS = [
    # ---------- 院子 / 田园场景 ----------
    ("yard-village",   "g434e30889c4c3ac270a2b45be9328cbdef38c06e37b1d3eb342a819d3474f11199530f6f6981a3b010249b4997bc78f8_1920.jpg", "徽派古村落"),
    ("yard-classic",   "gd8cf66a79c336b30840855a3281567a918642d710153be74b8dd3508051be97ba42a9c0f10aa0257b632274b6394d482_1920.jpg", "中式古典园林"),
    ("yard-pond",      "gf29107ef476d58977d70bc575bb46af180937e9b43b3a58539bbc523954e131524a2ed30eeb76605a7590ff58921b83b_1920.jpg", "园林池塘"),
    ("yard-lantern",   "g90c46744b8658f8b9584f5922d8d2b53368e8494e23f4c9970e3e7a1259a83f5ecda1b39f84559de56a9566d544b1941_1920.jpg", "土楼与红灯笼"),
    ("yard-bamboo",    "gd730fee35f2d7d548eb213386998ad58fbde11f1c2d964085de710ce70bb51e3b7a5d4c748dafb49e4654d13e28c251d_1920.jpg", "竹林小径"),
    ("yard-bamboo2",   "gbe8b1e6cdac817a45a635edc284484bedfef61ea24f2ec6bfa34e25e02a39affd2f13e8732ae2612bb89a4e79a46f2cf_1920.jpg", "竹林"),
    ("field-rice",     "g7a89885eb3c320178105c12e30b22109d85efeda1de02ff4217da39c4bc6773545dcf699afd5bd1462d553691db610eb_1920.jpg", "稻田风景"),
    ("field-terrace",  "g03c704f83a2e15a1cee76124a8c3263e7b462daac2b170c65e293d6a335efc4380c5bc34385bf4cbd4194a0a12d5dec8_1920.jpg", "梯田"),
    ("field-farm",     "g5e6336365b1be97e2ff8aabddc8c4dfc9d469df1655bc3449b3ac321b846f07607499eac5eb8e4dc50dddd152c88dd22_1920.jpg", "稻田与农舍"),
    ("garden-beds",    "gbd59b156f1f715f6fc9becda9ce9ff51a6922caa7b103a915bf9b9a8af18d69786ab9fbf0b6c0e15b374ee1856057849_1920.jpg", "屋旁菜园"),
    ("garden-lettuce", "ga47bf995a6a5628ea49b38c751a3a467477cbfca5c1122e2b1f1329b2901c2cf79f9023d1a305355a8fb6ebcb9b731a8_1920.jpg", "菜园生菜"),
    ("garden-water",   "gf00398b73a18762025f4bfbe2335ea67b8e0a2d77816fdf9f96d485bcd897f0645905e6e2e54eac38f55725b96fbfd6f_1920.jpg", "菜园浇水"),
    ("garden-onion",   "g46e59d30d0a232a267f29c724fc8e71c5f4d968a5ac7d7908de1d59aaf50246cc473140ebd80e86fa24051b4fe150e81_1920.jpg", "洋葱大葱"),
    # ---------- 药食同源 ----------
    ("herb-goji",      "gdfcdccfb291a10bcb7b1f7f0fb6363494750d2a9ad24ecb3b9e7b5a82bef88fd33675ae9275798b2c2600769f992ea27_1920.jpg", "枸杞干果"),
    ("herb-goji-tea",  "gf5d601c52c1a16c30022d40af2315e9d95e025f6f04e96ac5808aa55e4d1f57386f0a52e2bf7d99f2c222d90ed02dfff_1920.jpg", "枸杞热茶"),
    ("herb-juhua",     "g9a7905008ce744d85868e0d24671ea0ab911572ae7ef97f90842e73c288b522764ebe08f76d321a83f8a70a8cd7bce9b_1280.jpg", "菊花茶"),
    ("herb-juhua-tea", "gfa749391d4b571c01cc8cce898a3e13531963832579c0ca2fcf5be9e45d146551cfff283a6b672ef86920959feaf0e2c_1280.jpg", "枸杞菊花茶"),
    ("herb-teapot",    "gbb4172915a9492d5a33e74b0909612e550f53a3ba9b00e321240a87ee5be74165aaf9f102b3d776300f801614ac098c1_1280.jpg", "玻璃茶壶"),
    ("herb-herbs",     "g3bca5318c34c4a007d84f65b6141ba9231e6939bae35324042ce955ebee7f7f0f386197e0d50b5d491cd9d2aaea92f99_1920.jpg", "中草药"),
    ("herb-oriental",  "g98853a40b6c7bf8698dc68fe5e4b312f97e011f92247aa2b4456d055d6af690a5089b338af93fc69db7cf4dcd3fe7d1d_1920.jpg", "中药材"),
    ("herb-yam-soup",  "g7130467fe2c2191e45e4da9736cbeed0c8cf65b45312315c189f94f90cb2fc5cd64345e5ea1d0c0147b29e2b82c573ad_1920.jpg", "山药汤"),
    ("herb-honey",     "g3835a6c385b5a5814ec1759afa546dc2a739b5cc1e41914354c022ce3e1f9db890dd8dccb69ec199c3dc1a083eaa1933_1920.jpg", "蜂蜜罐"),
    ("herb-honey2",    "g7dacb297a1fabdade9730e1942453d3354db05cf37f600b426a87c86e430b7c15a3289d7cd11a71ba4c9f26b18bb92c3_1920.jpg", "多个蜂蜜罐"),
    ("herb-honeysuckle", "ge1d293a064ac9685737cec3d0dbbed5254f1d61c5706c2267ddd0ed7ea01cc742f69fff12ab3ffa95e5895213647a26c_1920.jpg", "金银花"),
    ("herb-rose-dry",  "gcd183fa3c96a0a44387edd07bb2e463f2b1cb812058f70209654b99977e848a8c8c4ceb0db94eddf93d120f5d9c85bf1_1920.jpg", "玫瑰花干茶"),
    ("herb-rose-cup",  "g72e5cbf812d0470f3189a237a3e6d2f6738c676bcbe94da868f256c9f966e2693cc1fe4265d21d01efbe8a0cab574b63_1920.jpg", "玫瑰花茶"),
    ("grain-millet",   "ge402ff420b92a5a354a0aca82843fda84950181b46851829d40a2807c8b1339c13f2e54a2a2aa7c1f6a5ef759927eabe_1920.jpg", "小米谷物"),
    ("grain-millet2",  "g2a307d6622c9a2fd98ab467836fa7df23d3c8d251bf7298e007418153e674685485086cd66df7ea6ab384d33b200189e_1920.jpg", "小米谷子"),
    ("grain-mix",      "g0e355059e9ee6c9124962ab1e966fd7ac2638b69007eca2326a30b68ca924e26b6ac7e1f428aae030a43bdfc4ad41e4f_1920.jpg", "各式谷物"),
    ("grain-seeds",    "g4fd9b416af422900c1c35131c4b92ca717cb6ec89d38be91d4a9546078ca6651314b5e6cab3630385e6545be1b170f3f_1920.jpg", "种子坚果"),
    ("food-soup",      "g387d95ed70ee631a99daea18dc2844ae37c439b96b201fcd3a2be61c02f5ae1d1165ec6919a7549b6832d057f4681b4a_1920.jpg", "中式药膳汤"),
    ("food-dimsum",    "g850f15ad9b2054ea113197c689a0819f301085adcb508b052641ac0d5cfea6cb8b22131bfcfe84e21cdae451776492de_1920.jpg", "广式点心"),
    ("food-mooncake",  "g2542a388cffdd116d7a9acf7c676c15bec0d461dbbfe29adfa445f7d4579c5b1bd2e0acc4c31fdb331fdd40de42787e2_1920.jpg", "点心配茶"),
]


def fetch(url):
    last = None
    for i in range(RETRIES):
        try:
            req = urllib.request.Request(url, headers={
                "User-Agent": UA,
                "Referer": "https://pixabay.com/",
                "Accept": "image/avif,image/webp,image/*,*/*;q=0.8",
            })
            with urllib.request.urlopen(req, timeout=40) as r:
                return r.read()
        except Exception as e:
            last = e
            if i < RETRIES - 1:
                time.sleep(BACKOFF[min(i, len(BACKOFF) - 1)])
    raise last


def main():
    only_missing = "--missing" in sys.argv
    ok, fail, skip = 0, 0, 0
    total = 0
    for name, fname, desc in ITEMS:
        dst = os.path.join(OUT, name + ".jpg")
        if only_missing and os.path.exists(dst) and os.path.getsize(dst) > 0:
            skip += 1
            total += os.path.getsize(dst)
            print("SKIP %-18s %5dB  %s" % (name, os.path.getsize(dst), desc))
            continue
        try:
            raw = fetch(GET + fname)
            im = Image.open(io.BytesIO(raw))
            im = im.convert("RGB")
            w, h = im.size
            scale = MAXSIDE / float(max(w, h))
            if scale < 1:
                im = im.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.LANCZOS)
            im.save(dst, "JPEG", quality=QUALITY, optimize=True, progressive=True)
            sz = os.path.getsize(dst)
            total += sz
            ok += 1
            print("OK   %-18s %5dB  %s" % (name, sz, desc))
        except Exception as e:
            fail += 1
            print("FAIL %-18s %s: %s" % (name, desc, e))
        time.sleep(GAP)

    print("-" * 60)
    print("新增 %d / 跳过 %d / 失败 %d" % (ok, skip, fail))
    print("总计 %.0fKB (%.2fMB)" % (total / 1024.0, total / 1048576.0))
    if ok:
        print("平均 %.0fKB/张" % (total / (ok + skip) / 1024.0))


if __name__ == "__main__":
    main()
