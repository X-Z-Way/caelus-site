# -*- coding: utf-8 -*-
"""素材处理：把源图裁切、补边、缩放成网站素材契约的格式（透明底 WebP）。

契约（角色层与道具层同画布、逐像素对齐）：
  public/assets/paths/<id>/char.webp    1200x1500 透明画布，角色底部居中
  public/assets/paths/<id>/weapon.webp  1200x1500 透明画布，道具与角色层对齐，握点落在手部锚点

T1b 的 Blender 定帧渲染完成后，把 CHARS / WEAPON_SRC 指向新渲染图即可。
"""
import math
import os
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = r"E:\users\桌面\桌面文件夹\个人\个人网站\hsr_caelus"
OUT = os.path.join(ROOT, "public", "assets", "paths")

CHAR_W, CHAR_H = 1200, 1500
CHAR_SCALE = 0.84            # 占位角色缩到画布的 84%，给道具留出空间
CHAR_BOTTOM_MARGIN = 0.015

# 占位角色图
CHARS = {
    "destruction": os.path.join(SRC, "主页设计稿", "渲染输入", "毁灭.png"),
    "preservation": os.path.join(SRC, "主页设计稿", "渲染输入", "存护.png"),
    "harmony": os.path.join(SRC, "final_v5.png"),
    "elation": os.path.join(SRC, "主页设计稿", "渲染输入", "欢愉.png"),
    "remembrance": os.path.join(SRC, "主页设计稿", "渲染输入", "记忆.png"),
}

# 占位道具：源图、握点端（upper=上端 / lower=下端）、握点距握点端的比例、是否只留左半边
WEAPON_SRC = {
    "destruction": (os.path.join(SRC, "三视图", "毁灭", "武器_球棒.png"), "upper", 0.10, False),
    "preservation": (os.path.join(SRC, "三视图", "存护", "武器_炎枪.png"), "lower", 0.22, False),
    "elation": (os.path.join(SRC, "三视图", "欢愉", "武器_荧光棒.png"), "lower", 0.14, True),
    "remembrance": (os.path.join(SRC, "三视图", "记忆", "武器_笔.png"), "lower", 0.25, False),
}

# 占位摆放：手部锚点（画布内 %）、握点指向远端的目标角度（度；屏幕坐标顺时针为正，270=正上）、道具长度（画布高度的比例）
PLACEMENT = {
    "destruction": ((12.2, 51.9), 80, 0.45),
    "preservation": ((12.2, 51.9), 315, 0.80),
    "elation": ((12.2, 51.9), 280, 0.55),
    "remembrance": ((12.2, 51.9), 290, 0.42),
}


def trim(im, thresh=10):
    """按 alpha 裁掉四周透明边。"""
    im = im.convert("RGBA")
    alpha = im.getchannel("A")
    bbox = alpha.point(lambda v: 255 if v > thresh else 0).getbbox()
    return im.crop(bbox) if bbox else im


def save_webp(im, path, quality=90):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, "WEBP", quality=quality, method=6, exact=True)
    print("saved %-52s %4d KB  %dx%d" % (os.path.relpath(path, ROOT), os.path.getsize(path) // 1024, im.width, im.height))


def process_chars():
    for pid, src in CHARS.items():
        im = trim(Image.open(src))
        k = (CHAR_H * (1 - CHAR_BOTTOM_MARGIN) * CHAR_SCALE) / im.height
        size = (max(1, round(im.width * k)), max(1, round(im.height * k)))
        im = im.resize(size, Image.LANCZOS)
        canvas = Image.new("RGBA", (CHAR_W, CHAR_H), (0, 0, 0, 0))
        x = round((CHAR_W - size[0]) / 2)
        y = CHAR_H - size[1] - round(CHAR_H * CHAR_BOTTOM_MARGIN)
        canvas.alpha_composite(im, (x, y))
        save_webp(canvas, os.path.join(OUT, pid, "char.webp"), quality=88)


def axis_ends(im):
    """用 alpha 掩膜的主成分方向求道具长轴的两端点（像素）。"""
    alpha = im.getchannel("A")
    w, h = im.size
    px = alpha.load()
    pts = [(x, y) for y in range(0, h, 2) for x in range(0, w, 2) if px[x, y] > 40]
    n = float(len(pts))
    mx = sum(p[0] for p in pts) / n
    my = sum(p[1] for p in pts) / n
    sxx = sum((p[0] - mx) ** 2 for p in pts) / n
    syy = sum((p[1] - my) ** 2 for p in pts) / n
    sxy = sum((p[0] - mx) * (p[1] - my) for p in pts) / n
    theta = 0.5 * math.atan2(2 * sxy, sxx - syy)
    ux, uy = math.cos(theta), math.sin(theta)
    proj = [(p[0] - mx) * ux + (p[1] - my) * uy for p in pts]
    t_min, t_max = min(proj), max(proj)
    return (mx + t_min * ux, my + t_min * uy), (mx + t_max * ux, my + t_max * uy)


def process_weapons():
    for pid, (src, grip_end, grip_t, left_half) in WEAPON_SRC.items():
        if pid not in PLACEMENT:
            continue
        hand, target_deg, length_ratio = PLACEMENT[pid]
        im = trim(Image.open(src))
        if left_half:
            im = im.crop((0, 0, im.width // 2, im.height))
        e1, e2 = axis_ends(im)
        if grip_end == "upper":
            grip_pt, far_pt = (e1, e2) if e1[1] < e2[1] else (e2, e1)
        else:
            grip_pt, far_pt = (e1, e2) if e1[1] > e2[1] else (e2, e1)
        gx = grip_pt[0] + (far_pt[0] - grip_pt[0]) * grip_t
        gy = grip_pt[1] + (far_pt[1] - grip_pt[1]) * grip_t
        far_px = math.hypot(far_pt[0] - grip_pt[0], far_pt[1] - grip_pt[1])
        native_deg = math.degrees(math.atan2(far_pt[1] - grip_pt[1], far_pt[0] - grip_pt[0]))
        s = (length_ratio * CHAR_H) / far_px
        theta = math.radians(target_deg - native_deg)
        hx, hy = hand[0] / 100.0 * CHAR_W, hand[1] / 100.0 * CHAR_H
        cos_t, sin_t = math.cos(theta), math.sin(theta)
        a, b = cos_t / s, sin_t / s
        c = gx - (cos_t * hx + sin_t * hy) / s
        d, e = -sin_t / s, cos_t / s
        f = gy - (-sin_t * hx + cos_t * hy) / s
        out = im.transform((CHAR_W, CHAR_H), Image.AFFINE, (a, b, c, d, e, f), resample=Image.BICUBIC)
        print("  %-13s native=%6.1f scale=%.2f grip=(%.0f,%.0f)" % (pid, native_deg, s, gx, gy))
        save_webp(out, os.path.join(OUT, pid, "weapon.webp"))


def main():
    only = None
    if "--only" in sys.argv:
        only = sys.argv[sys.argv.index("--only") + 1]
    if only in (None, "chars"):
        process_chars()
    if only in (None, "weapons"):
        process_weapons()


if __name__ == "__main__":
    main()
