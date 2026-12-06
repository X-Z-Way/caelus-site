# -*- coding: utf-8 -*-
"""把去背景后的角色层放进统一画布（1600x1500），并按头部大小归一。

输出：
  public/assets/paths/<id>/char.webp        角色层（已含道具）
  tools/_preview/fit_sheet.png             带网格和握点标记的预览
"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "tools", "_src", "cut")
OUT = os.path.join(ROOT, "public", "assets", "paths")
PRE = os.path.join(ROOT, "tools", "_preview")
CW, CH = 1600, 1500
FONT = ImageFont.truetype(r"C:\Windows\Fonts\consola.ttf", 15)

# scale：相对源图的缩放；ox/oy：源图左上角在画布里的位置（像素）；grip：握点（源图内 %）
CFG = {
    "destruction": {
        "file": "63dba4eb-1d53-474e-9531-8bc5c39e9248-no-bg.png",
        "scale": 0.846, "ox": -398, "oy": 38, "grip": (27, 31),
    },
    "harmony": {
        "file": "ffbb68fb-f17e-40a3-b26f-e3837cf69f05-no-bg.png",
        "scale": 1.166, "ox": -95, "oy": 30, "grip": (36, 9),
    },
    "preservation": {
        "file": "30762f07-543b-466a-93f4-b1e7fbf1485c-no-bg.png",
        "scale": 1.089, "ox": -105, "oy": 30, "grip": (20, 20),
    },
    "remembrance": {
        "file": "0ed30c52-db04-4a9a-8be0-4bc82f8b3178-no-bg.png",
        "scale": 0.7686, "ox": 58, "oy": 0, "grip": (18, 84),
    },
    "elation": {
        "file": "227c5c0a-bda4-4de4-99b2-a980312c35ea-no-bg.png",
        "scale": 0.718, "ox": -45, "oy": 144, "grip": (13, 37),
    },
}


def fit(pid, cfg):
    src = Image.open(os.path.join(SRC, cfg["file"])).convert("RGBA")
    w, h = src.size
    s = cfg["scale"]
    size = (max(1, round(w * s)), max(1, round(h * s)))
    im = src.resize(size, Image.LANCZOS)
    canvas = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    canvas.alpha_composite(im, (cfg["ox"], cfg["oy"]))
    # 裁掉画布外的部分（alpha_composite 对负坐标会自动裁剪）
    out = os.path.join(OUT, pid, "char.webp")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    canvas.save(out, "WEBP", quality=90, method=6, exact=True)
    gx = cfg["ox"] + s * cfg["grip"][0] / 100.0 * w
    gy = cfg["oy"] + s * cfg["grip"][1] / 100.0 * h
    grip = (round(gx / CW * 100, 2), round(gy / CH * 100, 2))
    print("%-13s src=%dx%d scale=%.3f grip_canvas=%s  %dKB" % (pid, w, h, s, grip, os.path.getsize(out) // 1024))
    return canvas, grip


def preview(items):
    cells = []
    for pid, (canvas, grip) in items:
        cell = Image.new("RGBA", (CW, CH), (16, 20, 34, 255))
        cell.alpha_composite(canvas)
        d = ImageDraw.Draw(cell)
        for i in range(11):
            x = round(CW * i / 10.0)
            y = round(CH * i / 10.0)
            col = (255, 214, 10, 255) if i % 5 == 0 else (255, 255, 255, 80)
            d.line([(x, 0), (x, CH)], fill=col, width=1)
            d.line([(0, y), (CW, y)], fill=col, width=1)
            d.text((x + 3, 3), str(i * 10), font=FONT, fill=(255, 214, 10, 255))
            d.text((3, y + 3), str(i * 10), font=FONT, fill=(255, 214, 10, 255))
        gx, gy = grip[0] / 100.0 * CW, grip[1] / 100.0 * CH
        d.ellipse([gx - 14, gy - 14, gx + 14, gy + 14], outline=(255, 40, 40, 255), width=4)
        d.line([(gx - 22, gy), (gx + 22, gy)], fill=(255, 40, 40, 255), width=2)
        d.line([(gx, gy - 22), (gx, gy + 22)], fill=(255, 40, 40, 255), width=2)
        d.text((10, CH - 24), pid, font=FONT, fill=(0, 255, 255, 255))
        cells.append(cell.resize((400, 375), Image.LANCZOS))
    sheet = Image.new("RGB", (400 * len(cells), 375), (9, 10, 11))
    for i, c in enumerate(cells):
        sheet.paste(c.convert("RGB"), (i * 400, 0))
    p = os.path.join(PRE, "fit_sheet.png")
    sheet.save(p)
    print("saved", p, sheet.size)


def main():
    items = [(pid, fit(pid, cfg)) for pid, cfg in CFG.items()]
    preview(items)


if __name__ == "__main__":
    main()
