# -*- coding: utf-8 -*-
"""生成带 10% 网格的预览拼图，用来读出手部锚点和道具握点。输出到 tools/_preview/。"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATHS = os.path.join(ROOT, "public", "assets", "paths")
OUT = os.path.join(ROOT, "tools", "_preview")
os.makedirs(OUT, exist_ok=True)
FONT = ImageFont.truetype(r"C:\Windows\Fonts\consola.ttf", 15)
IDS = ["destruction", "preservation", "harmony", "elation", "remembrance"]


def grid(im, step=10):
    d = ImageDraw.Draw(im)
    w, h = im.size
    for i in range(step + 1):
        x = round(w * i / step)
        y = round(h * i / step)
        col = (255, 255, 0, 255) if i % 5 == 0 else (255, 255, 255, 110)
        d.line([(x, 0), (x, h)], fill=col, width=1)
        d.line([(0, y), (w, y)], fill=col, width=1)
        d.text((x + 2, 2), str(i), font=FONT, fill=(255, 255, 0, 255))
        d.text((2, y + 2), str(i), font=FONT, fill=(255, 255, 0, 255))
    return im


def sheet(kind, cell_w, cell_h, ids):
    cells = []
    for pid in ids:
        p = os.path.join(PATHS, pid, kind + ".webp")
        cell = Image.new("RGBA", (cell_w, cell_h), (12, 14, 20, 255))
        if os.path.exists(p):
            im = Image.open(p).convert("RGBA").resize((cell_w, cell_h), Image.LANCZOS)
            cell.alpha_composite(im)
        grid(cell)
        ImageDraw.Draw(cell).text((6, cell_h - 20), pid, font=FONT, fill=(0, 255, 255, 255))
        cells.append(cell)
    out = Image.new("RGBA", (cell_w * len(cells), cell_h), (0, 0, 0, 255))
    for i, c in enumerate(cells):
        out.alpha_composite(c, (i * cell_w, 0))
    path = os.path.join(OUT, kind + "_sheet.png")
    out.convert("RGB").save(path)
    print("saved", path, out.size)


sheet("weapon", 384, 384, IDS)
sheet("char", 384, 480, IDS)
