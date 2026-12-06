# -*- coding: utf-8 -*-
"""把透明道具按画布内的握点、方向、长度摆好，生成与角色层逐像素对齐的道具层。

输出：
  public/assets/paths/<id>/weapon.webp     1600x1500，过场动画用；静止时隐藏（角色层已含道具）
  tools/_preview/prop_sheet.png            道具原图 / 角色层 / 叠加效果 预览
"""
import math
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "tools", "_src", "props")
OUT = os.path.join(ROOT, "public", "assets", "paths")
PRE = os.path.join(ROOT, "tools", "_preview")
CW, CH = 1600, 1500
FONT = ImageFont.truetype(r"C:\Windows\Fonts\consola.ttf", 14)

# grip：握点（画布内 %）；dir_deg：握点指向远端的角度（度，屏幕坐标顺时针为正，270=正上）
# length：道具在画布里的长度（像素）；grip_end：握点端（thin/thick/center）；grip_frac：握点距握点端的比例
CFG = {
    "destruction": {
        "file": "90314407-089b-461d-b99c-af3dfb53b49b-no-bg.png",
        "grip": (14.0, 30.0), "dir_deg": 34.5, "length": 1243, "grip_end": "thin", "grip_frac": 0.06,
    },
    "harmony": {
        "file": "28d1bd8b-5e01-4def-91ac-1a2cb0f75e95-no-bg.png",
        "grip": (44.0, 25.0), "dir_deg": 0, "length": 460, "grip_end": "center", "grip_frac": 0.5,
    },
    "preservation": {
        "file": "6cb382e7-fcc2-49e6-972e-14eeba3f444b-no-bg.png",
        "grip": (18.5, 26.0), "dir_deg": 90, "length": 2000, "grip_end": "thin", "grip_frac": 0.445,
    },
    "remembrance": {
        "file": "92fd55df-f4cd-4f9d-b604-e40ad7186212-no-bg.png",
        "grip": (22.0, 82.0), "dir_deg": -122.6, "length": 510, "grip_end": "lower", "grip_frac": 0.12,
    },
    "elation": {
        "file": "fda97d0d-7840-425e-b6fc-b1a9f95dc31f-no-bg.png",
        "grip": (14.0, 47.0), "dir_deg": -99.6, "length": 504, "grip_end": "thick", "grip_frac": 0.10,
    },
}


def axis_info(im):
    """返回长轴两端点、方向单位向量、每个端点附近的宽度。"""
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
    proj = [((p[0] - mx) * ux + (p[1] - my) * uy, -(p[0] - mx) * uy + (p[1] - my) * uy) for p in pts]
    t_min = min(p[0] for p in proj)
    t_max = max(p[0] for p in proj)
    span = t_max - t_min
    near_min = [abs(p[1]) for p in proj if p[0] < t_min + 0.12 * span]
    near_max = [abs(p[1]) for p in proj if p[0] > t_max - 0.12 * span]
    w_min = max(near_min) if near_min else 0.0
    w_max = max(near_max) if near_max else 0.0
    e1 = (mx + t_min * ux, my + t_min * uy)
    e2 = (mx + t_max * ux, my + t_max * uy)
    return e1, e2, (ux, uy), w_min, w_max


def compose(pid, cfg):
    im = Image.open(os.path.join(SRC, cfg["file"])).convert("RGBA")
    hx, hy = cfg["grip"][0] / 100.0 * CW, cfg["grip"][1] / 100.0 * CH
    if cfg["grip_end"] == "center":
        bbox = im.getchannel("A").point(lambda v: 255 if v > 10 else 0).getbbox()
        im = im.crop(bbox)
        s = cfg["length"] / float(im.width)
        im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
        canvas = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
        canvas.alpha_composite(im, (round(hx - im.width / 2), round(hy - im.height / 2)))
        marks = None
    else:
        e1, e2, _, w1, w2 = axis_info(im)
        if cfg["grip_end"] == "thin":
            grip_pt, far_pt = (e1, e2) if w1 <= w2 else (e2, e1)
        elif cfg["grip_end"] == "lower":
            grip_pt, far_pt = (e1, e2) if e1[1] >= e2[1] else (e2, e1)
        else:
            grip_pt, far_pt = (e1, e2) if w1 >= w2 else (e2, e1)
        gx = grip_pt[0] + (far_pt[0] - grip_pt[0]) * cfg["grip_frac"]
        gy = grip_pt[1] + (far_pt[1] - grip_pt[1]) * cfg["grip_frac"]
        far_px = math.hypot(far_pt[0] - grip_pt[0], far_pt[1] - grip_pt[1])
        native = math.degrees(math.atan2(far_pt[1] - grip_pt[1], far_pt[0] - grip_pt[0]))
        s = cfg["length"] / far_px
        theta = math.radians(cfg["dir_deg"] - native)
        cos_t, sin_t = math.cos(theta), math.sin(theta)
        a, b = cos_t / s, sin_t / s
        c = gx - (cos_t * hx + sin_t * hy) / s
        d, e = -sin_t / s, cos_t / s
        f = gy - (-sin_t * hx + cos_t * hy) / s
        canvas = im.transform((CW, CH), Image.AFFINE, (a, b, c, d, e, f), resample=Image.BICUBIC)
        marks = (grip_pt, far_pt)
        print("  %-13s native=%6.1f scale=%.2f widths=(%.0f,%.0f)" % (pid, native, s, w1, w2))
    out = os.path.join(OUT, pid, "weapon.webp")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    canvas.save(out, "WEBP", quality=90, method=6, exact=True)
    print("%-13s grip=%s  %dKB" % (pid, cfg["grip"], os.path.getsize(out) // 1024))
    return im, canvas, marks


def preview(items):
    cw, ch = 320, 300
    sheet = Image.new("RGB", (cw * len(items), ch * 3), (9, 10, 11))
    for i, (pid, (sprite, weapon, marks)) in enumerate(items):
        # 第一行：道具原图 + 轴端点
        cell = Image.new("RGBA", (cw, ch), (16, 20, 34, 255))
        sp = sprite.copy()
        sp.thumbnail((cw - 20, ch - 20), Image.LANCZOS)
        cell.alpha_composite(sp, ((cw - sp.width) // 2, (ch - sp.height) // 2))
        if marks:
            k = sp.width / float(sprite.width)
            d = ImageDraw.Draw(cell)
            ox, oy = (cw - sp.width) // 2, (ch - sp.height) // 2
            g = (ox + marks[0][0] * k, oy + marks[0][1] * k)
            fr = (ox + marks[1][0] * k, oy + marks[1][1] * k)
            d.line([g, fr], fill=(0, 255, 255, 255), width=2)
            d.ellipse([g[0] - 5, g[1] - 5, g[0] + 5, g[1] + 5], fill=(255, 40, 40, 255))
        sheet.paste(cell.convert("RGB"), (i * cw, 0))
        # 第二行：角色层；第三行：角色层 + 道具层
        char = Image.open(os.path.join(OUT, pid, "char.webp")).convert("RGBA").resize((cw, ch), Image.LANCZOS)
        for row, extra in ((1, None), (2, weapon.resize((cw, ch), Image.LANCZOS))):
            c2 = Image.new("RGBA", (cw, ch), (16, 20, 34, 255))
            c2.alpha_composite(char)
            if extra is not None:
                c2.alpha_composite(extra)
            ImageDraw.Draw(c2).text((6, ch - 18), pid, font=FONT, fill=(0, 255, 255, 255))
            sheet.paste(c2.convert("RGB"), (i * cw, row * ch))
    p = os.path.join(PRE, "prop_sheet.png")
    sheet.save(p)
    print("saved", p, sheet.size)


def main():
    items = [(pid, compose(pid, cfg)) for pid, cfg in CFG.items()]
    preview(items)


if __name__ == "__main__":
    main()
