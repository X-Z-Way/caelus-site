# -*- coding: utf-8 -*-
"""生成静态预览页（徽记 + 角色与道具合成），用无头浏览器截图检查。"""
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRE = os.path.join(ROOT, "tools", "_preview")
IDS = ["destruction", "preservation", "harmony", "elation", "remembrance"]
ACCENT = {"destruction": "#96D6FF", "preservation": "#FF7A2F", "harmony": "#FFD23F", "elation": "#C77DFF", "remembrance": "#6BE3FF"}

emblem_cells = "".join(
    '<div class="em"><div class="disc on"><img src="../../public/emblems/{0}.svg"></div>'
    '<div class="disc off"><img src="../../public/emblems/{0}.svg"></div><span>{0}</span></div>'.format(i)
    for i in IDS
)
char_cells = "".join(
    '<div class="cell" style="--accent:{0}"><div class="box">'
    '<img class="c" src="../../public/assets/paths/{1}/char.webp">'
    '<img class="w" src="../../public/assets/paths/{1}/weapon.webp" onerror="this.style.display=\'none\'">'
    '</div><span>{1}</span></div>'.format(ACCENT[i], i)
    for i in IDS
)

TEMPLATE = """<!doctype html><meta charset="utf-8"><title>preview</title>
<style>
body{margin:0;background:#090A0B;color:#fff;font:14px/1.2 "Microsoft YaHei",sans-serif;padding:24px}
.row{display:flex;gap:20px;margin-bottom:24px}
.em{display:flex;flex-direction:column;align-items:center;gap:8px}
.disc{width:96px;height:96px;border-radius:50%;display:grid;place-items:center}
.disc.on{background:#fff;color:#0C0C0C}
.disc.off{background:rgba(0,0,0,.35);color:rgba(255,255,255,.75);box-shadow:inset 0 0 0 1px rgba(255,255,255,.25)}
.disc img{width:58px;height:58px}
.cell{position:relative;width:300px;height:375px;background:radial-gradient(120% 90% at 36% 62%, #1b2550, #050608);overflow:hidden;border:1px solid #222}
.cell .box{position:absolute;bottom:0;left:50%;transform:translateX(-50%);height:100%;aspect-ratio:4/5}
.cell img{position:absolute;inset:0;width:100%;height:100%}
.cell .w{filter:drop-shadow(0 0 3px var(--accent))}
.cell span{position:absolute;left:8px;top:6px;font:12px Consolas,monospace;color:var(--accent)}
</style>
<div class="row">__EMBLEMS__</div>
<div class="row">__CHARS__</div>
"""

html = TEMPLATE.replace("__EMBLEMS__", emblem_cells).replace("__CHARS__", char_cells)
with open(os.path.join(PRE, "preview.html"), "w", encoding="utf-8") as f:
    f.write(html)
print("wrote preview.html")
