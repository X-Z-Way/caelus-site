# -*- coding: utf-8 -*-
"""把 Blender 渲染的 A/B/C 三张合成为网站素材（角色层 + 道具层，同画布对齐）。

  A = 角色 + 道具    B = 角色（不含道具）    C = 道具
  char.webp   = B
  weapon.webp = C，并把"角色挡在道具前面"的像素（手指等）从 A 补进来

用法： py -3 tools/compose_layers.py [--preview]
"""
import json
import os
import sys
from PIL import Image, ImageChops

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REN = os.path.join(ROOT, "tools", "_render")
OUT = os.path.join(ROOT, "public", "assets", "paths")
MAP = {"bat": "destruction", "lance": "preservation", "sticks": "elation", "quill": "remembrance", "hat": "harmony"}
THRESH = 40  # A 与 B 的颜色差小于该值时，认为该像素是"角色在前"


def compose(preset, preview=False):
    d = os.path.join(REN, preset)
    A = Image.open(os.path.join(d, "A.png")).convert("RGBA")
    B = Image.open(os.path.join(d, "B.png")).convert("RGBA")
    C = Image.open(os.path.join(d, "C.png")).convert("RGBA")
    if preview and A.width > 480:
        A = A.resize((480, 600), Image.LANCZOS)
        B = B.resize((480, 600), Image.LANCZOS)
        C = C.resize((480, 600), Image.LANCZOS)
    w, h = A.size
    pxA, pxB, pxC = A.load(), B.load(), C.load()
    W = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    pxW = W.load()
    front = 0
    for y in range(h):
        for x in range(w):
            c = pxC[x, y]
            if c[3] == 0:
                continue
            b = pxB[x, y]
            if b[3] == 0:
                pxW[x, y] = c
                continue
            a = pxA[x, y]
            diff = abs(a[0] - b[0]) + abs(a[1] - b[1]) + abs(a[2] - b[2])
            if diff < THRESH:
                # 该处看到的是角色（手指等挡在道具前面）
                pxW[x, y] = (a[0], a[1], a[2], b[3])
                front += 1
            else:
                pxW[x, y] = c
    pid = MAP[preset]
    out = os.path.join(OUT, pid)
    os.makedirs(out, exist_ok=True)
    B.save(os.path.join(out, "char.webp"), "WEBP", quality=90, method=6, exact=True)
    W.save(os.path.join(out, "weapon.webp"), "WEBP", quality=90, method=6, exact=True)
    # 合成校验：B + W 应等于 A
    chk = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    chk.alpha_composite(B)
    chk.alpha_composite(W)
    err = sum(sum(abs(p[i] - q[i]) for i in range(4)) for p, q in zip(chk.getdata(), A.getdata())) / float(w * h * 4)
    meta = json.load(open(os.path.join(d, "meta.json"), encoding="utf-8"))
    print("%-13s <- %-7s %dx%d  front_px=%d  roundtrip_err=%.3f  grips=%s" % (pid, preset, w, h, front, err, meta["grips"]))


def main():
    preview = "--preview" in sys.argv
    for preset in MAP:
        if os.path.exists(os.path.join(REN, preset, "A.png")):
            compose(preset, preview)


if __name__ == "__main__":
    main()
