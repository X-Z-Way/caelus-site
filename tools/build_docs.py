"""把 docs/ 下的 5 份 markdown 转成「浏览器阅读版 HTML」和「Word 文档」。

用法：
    python tools/build_docs.py

- 原文（.md）不动
- 输出到 docs/readable/<名字>.html 与 docs/readable/<名字>.docx
- 只用标准库 + python-docx
"""

from __future__ import annotations

import html
import re
import sys

try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path

try:
    from docx import Document
    from docx.enum.table import WD_TABLE_ALIGNMENT
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    from docx.shared import Pt, RGBColor
except ImportError:  # pragma: no cover
    print("需要 python-docx：pip install python-docx")
    sys.exit(1)

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
OUT = DOCS / "readable"

DOC_FILES = [
    ("计划书", "计划书.md"),
    ("设计规格", "设计规格.md"),
    ("开发思路", "开发思路.md"),
    ("架构与实现-初学者版", "架构与实现-初学者版.md"),
    ("进度", "进度.md"),
]

INLINE_CODE = re.compile(r"`([^`]+)`")
BOLD = re.compile(r"\*\*([^*]+)\*\*")
ITALIC = re.compile(r"(?<!\*)\*([^*]+)\*(?!\*)")
LINK = re.compile(r"\[([^\]]+)\]\(([^)]+)\)")
CHECKBOX = re.compile(r"^\[( |x|X)\]\s+")


@dataclass
class Block:
    kind: str  # heading / para / list / table / code / quote / hr
    text: str = ""
    level: int = 0
    lang: str = ""
    ordered: bool = False
    items: list[tuple[int, str]] = field(default_factory=list)
    rows: list[list[str]] = field(default_factory=list)
    header: list[str] = field(default_factory=list)

    @property
    def plain(self) -> str:
        if self.kind == "heading":
            return self.text
        return ""


def split_row(line: str) -> list[str]:
    s = line.strip()
    if s.startswith("|"):
        s = s[1:]
    if s.endswith("|"):
        s = s[:-1]
    # 支持 \| 转义
    parts = re.split(r"(?<!\\)\|", s)
    return [p.strip().replace("\\|", "|") for p in parts]


def is_sep(line: str) -> bool:
    s = line.strip()
    if "|" not in s:
        return False
    return bool(re.fullmatch(r"\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?", s))


def parse(md: str) -> list[Block]:
    lines = md.splitlines()
    blocks: list[Block] = []
    i = 0
    n = len(lines)

    while i < n:
        line = lines[i]
        stripped = line.strip()

        # 代码块
        if stripped.startswith("```"):
            lang = stripped[3:].strip()
            i += 1
            buf: list[str] = []
            while i < n and not lines[i].strip().startswith("```"):
                buf.append(lines[i])
                i += 1
            i += 1
            blocks.append(Block("code", "\n".join(buf), lang=lang))
            continue

        # 空行
        if not stripped:
            i += 1
            continue

        # 分隔线
        if re.fullmatch(r"(-{3,}|\*{3,}|_{3,})", stripped):
            blocks.append(Block("hr"))
            i += 1
            continue

        # 标题
        m = re.match(r"^(#{1,6})\s+(.*)$", stripped)
        if m:
            blocks.append(Block("heading", m.group(2).strip(), level=len(m.group(1))))
            i += 1
            continue

        # 表格
        if "|" in stripped and i + 1 < n and is_sep(lines[i + 1]):
            header = split_row(line)
            i += 2
            rows: list[list[str]] = []
            while i < n and lines[i].strip() and "|" in lines[i]:
                rows.append(split_row(lines[i]))
                i += 1
            blocks.append(Block("table", header=header, rows=rows))
            continue

        # 引用
        if stripped.startswith(">"):
            buf = []
            while i < n and lines[i].strip().startswith(">"):
                buf.append(re.sub(r"^>\s?", "", lines[i].strip()))
                i += 1
            blocks.append(Block("quote", " ".join(buf).strip()))
            continue

        # 列表
        lm = re.match(r"^(\s*)([-*+]|\d+\.)\s+(.*)$", line)
        if lm:
            ordered = lm.group(2)[0].isdigit()
            items: list[tuple[int, str]] = []
            while i < n:
                lm2 = re.match(r"^(\s*)([-*+]|\d+\.)\s+(.*)$", lines[i])
                if not lm2:
                    if lines[i].strip() and items and lines[i].startswith((" ", "\t")):
                        # 续行
                        prev_indent, prev_text = items[-1]
                        items[-1] = (prev_indent, prev_text + " " + lines[i].strip())
                        i += 1
                        continue
                    break
                indent = len(lm2.group(1).replace("\t", "  ")) // 2
                items.append((indent, lm2.group(3).strip()))
                i += 1
            blocks.append(Block("list", ordered=ordered, items=items))
            continue

        # 段落（合并到空行）
        buf = [stripped]
        i += 1
        while i < n and lines[i].strip() and not re.match(r"^(\s*)([-*+]|\d+\.)\s+", lines[i]) \
                and not lines[i].strip().startswith(("#", "```", ">")) \
                and not (i + 1 < n and is_sep(lines[i + 1])):
            buf.append(lines[i].strip())
            i += 1
        blocks.append(Block("para", " ".join(buf)))

    return blocks


def inline_html(text: str) -> str:
    """先处理行内代码，再处理其余标记，避免代码里的 * 被当成强调。"""
    slots: list[str] = []

    def stash(m: re.Match) -> str:
        slots.append(m.group(1))
        return f"\x00{len(slots) - 1}\x00"

    text = INLINE_CODE.sub(stash, text)
    text = html.escape(text)
    text = LINK.sub(lambda m: f'<a href="{html.escape(m.group(2))}" target="_blank" rel="noreferrer">{m.group(1)}</a>', text)
    text = BOLD.sub(r"<strong>\1</strong>", text)
    text = ITALIC.sub(r"<em>\1</em>", text)

    def restore(m: re.Match) -> str:
        return f'<code>{html.escape(slots[int(m.group(1))])}</code>'

    return re.sub(r"\x00(\d+)\x00", restore, text)


def slugify(text: str, used: dict[str, int]) -> str:
    base = re.sub(r"[^\w\u4e00-\u9fa5]+", "-", text).strip("-").lower() or "section"
    count = used.get(base, 0) + 1
    used[base] = count
    return base if count == 1 else f"{base}-{count}"


def render_html(title: str, src_name: str, blocks: list[Block]) -> str:
    used: dict[str, int] = {}
    toc: list[str] = []
    body: list[str] = []

    skipped_first_h1 = False
    for b in blocks:
        if b.kind == "heading" and b.level == 1 and not skipped_first_h1:
            skipped_first_h1 = True
            continue
        if b.kind == "heading":
            anchor = slugify(b.text, used)
            if b.level <= 3:
                toc_label = re.sub(r"[`*]", "", b.text)
                toc.append(
                    f'<li class="toc-l{b.level}"><a href="#{anchor}">{html.escape(toc_label)}</a></li>'
                )
            body.append(f'<h{b.level} id="{anchor}">{inline_html(b.text)}</h{b.level}>')
        elif b.kind == "para":
            body.append(f"<p>{inline_html(b.text)}</p>")
        elif b.kind == "code":
            lang = f' data-lang="{html.escape(b.lang)}"' if b.lang else ""
            body.append(f"<pre{lang}><code>{html.escape(b.text)}</code></pre>")
        elif b.kind == "quote":
            body.append(f"<blockquote>{inline_html(b.text)}</blockquote>")
        elif b.kind == "hr":
            body.append("<hr />")
        elif b.kind == "table":
            head = "".join(f"<th>{inline_html(c)}</th>" for c in b.header)
            rows = "".join(
                "<tr>" + "".join(f"<td>{inline_html(c)}</td>" for c in r) + "</tr>"
                for r in b.rows
            )
            body.append(f"<div class='table-wrap'><table><thead><tr>{head}</tr></thead><tbody>{rows}</tbody></table></div>")
        elif b.kind == "list":
            tag = "ol" if b.ordered else "ul"
            items_html: list[str] = []
            for indent, text in b.items:
                check = CHECKBOX.match(text)
                cls = ""
                if check:
                    done = check.group(1).lower() == "x"
                    text = CHECKBOX.sub("", text)
                    cls = " class='is-done'" if done else " class='is-todo'"
                    text = ("☑ " if done else "☐ ") + text
                items_html.append(f"<li{cls} style='margin-left:{indent * 20}px'>{inline_html(text)}</li>")
            body.append(f"<{tag}>" + "".join(items_html) + f"</{tag}>")

    toc_html = "\n".join(toc)
    return f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>{html.escape(title)} · caelus-site</title>
<style>
:root {{
  --paper: #fbf8f1;
  --ink: #26221c;
  --ink-2: #5b5448;
  --line: #e2d9c8;
  --accent: #a8532f;
  --code-bg: #f2ecdf;
}}
* {{ box-sizing: border-box; }}
html {{ scroll-behavior: smooth; }}
body {{
  margin: 0;
  background: var(--paper);
  color: var(--ink);
  font: 16px/1.95 "Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
}}
.wrap {{ display: grid; grid-template-columns: 280px minmax(0, 1fr); gap: 48px; max-width: 1240px; margin: 0 auto; padding: 40px 32px 120px; }}
nav {{ position: sticky; top: 32px; align-self: start; max-height: calc(100vh - 64px); overflow: auto; font-size: 14px; }}
nav .nav-title {{ font-weight: 700; letter-spacing: .12em; color: var(--ink-2); margin-bottom: 12px; }}
nav ul {{ list-style: none; margin: 0; padding: 0; }}
nav li {{ margin: 6px 0; line-height: 1.5; }}
nav li.toc-l3 {{ padding-left: 14px; font-size: 13px; }}
nav a {{ color: var(--ink-2); text-decoration: none; }}
nav a:hover {{ color: var(--accent); }}
main {{ min-width: 0; }}
header.doc {{ border-bottom: 2px solid var(--line); padding-bottom: 18px; margin-bottom: 28px; }}
header.doc h1 {{ font-size: 34px; margin: 0 0 8px; letter-spacing: .02em; }}
header.doc .meta {{ color: var(--ink-2); font-size: 13px; }}
h1, h2, h3, h4 {{ line-height: 1.4; margin: 1.8em 0 .6em; }}
h1 {{ font-size: 30px; }}
h2 {{ font-size: 24px; padding-bottom: 8px; border-bottom: 1px solid var(--line); }}
h3 {{ font-size: 19px; }}
h4 {{ font-size: 17px; color: var(--ink-2); }}
p {{ margin: .8em 0; }}
ul, ol {{ padding-left: 1.4em; }}
li {{ margin: .35em 0; }}
li.is-done {{ color: var(--ink-2); }}
a {{ color: var(--accent); }}
code {{ background: var(--code-bg); padding: 2px 6px; border-radius: 5px; font-family: ui-monospace, Consolas, monospace; font-size: .9em; }}
pre {{ background: var(--code-bg); border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; overflow: auto; }}
pre code {{ background: none; padding: 0; }}
blockquote {{ margin: 1em 0; padding: 10px 16px; border-left: 3px solid var(--accent); background: #f4eee2; color: var(--ink-2); }}
hr {{ border: 0; border-top: 1px solid var(--line); margin: 2em 0; }}
.table-wrap {{ overflow-x: auto; margin: 1em 0; }}
table {{ border-collapse: collapse; width: 100%; font-size: 14px; }}
th, td {{ border: 1px solid var(--line); padding: 9px 12px; text-align: left; vertical-align: top; }}
th {{ background: #f1e9da; font-weight: 700; }}
tbody tr:nth-child(even) {{ background: #f7f2e8; }}
.top {{ position: fixed; right: 24px; bottom: 24px; background: #fff; border: 1px solid var(--line); border-radius: 999px; padding: 10px 16px; font-size: 14px; text-decoration: none; color: var(--ink-2); box-shadow: 0 6px 18px rgba(0,0,0,.08); }}
@media (max-width: 980px) {{
  .wrap {{ grid-template-columns: 1fr; gap: 20px; padding: 24px 18px 100px; }}
  nav {{ position: static; max-height: none; border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; background: #f6f0e4; }}
  header.doc h1 {{ font-size: 26px; }}
  h2 {{ font-size: 21px; }}
}}
@media print {{
  nav, .top {{ display: none; }}
  .wrap {{ display: block; padding: 0; }}
  body {{ background: #fff; }}
}}
</style>
</head>
<body>
<div class="wrap">
  <nav>
    <div class="nav-title">目录</div>
    <ul>
{toc_html}
    </ul>
  </nav>
  <main>
    <header class="doc">
      <h1>{html.escape(title)}</h1>
      <div class="meta">来源：docs/{html.escape(src_name)} · 生成于 {date.today().isoformat()}</div>
    </header>
{"".join(body)}
  </main>
</div>
<a class="top" href="#">↑ 回到顶部</a>
</body>
</html>
"""


def set_cell_bg(cell, color: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), color)
    tc_pr.append(shd)


def add_runs(paragraph, text: str, mono: bool = False) -> None:
    """把 **粗体** / `代码` / [链接](url) 拆成 run。"""
    tokens = re.split(r"(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))", text)
    for tok in tokens:
        if not tok:
            continue
        if tok.startswith("**") and tok.endswith("**"):
            run = paragraph.add_run(tok[2:-2])
            run.bold = True
        elif tok.startswith("`") and tok.endswith("`"):
            run = paragraph.add_run(tok[1:-1])
            run.font.name = "Consolas"
            run._element.rPr.rFonts.set(qn("w:eastAsia"), "Consolas")
            run.font.size = Pt(10)
        elif tok.startswith("[") and "](" in tok:
            label = tok[1:tok.index("](")]
            run = paragraph.add_run(label)
            run.font.color.rgb = RGBColor(0xA8, 0x53, 0x2F)
            run.underline = True
        else:
            run = paragraph.add_run(tok)
        if mono:
            run.font.name = "Consolas"


def render_docx(title: str, src_name: str, blocks: list[Block], out: Path) -> None:
    doc = Document()

    # 页面与基础样式
    section = doc.sections[0]
    section.left_margin = section.right_margin = Pt(64)
    section.top_margin = section.bottom_margin = Pt(64)

    normal = doc.styles["Normal"]
    normal.font.name = "Microsoft YaHei"
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    normal.font.size = Pt(10.5)
    normal.paragraph_format.line_spacing = 1.6
    normal.paragraph_format.space_after = Pt(6)

    for lvl, size in ((1, 20), (2, 16), (3, 13.5), (4, 12)):
        st = doc.styles[f"Heading {lvl}"]
        st.font.name = "Microsoft YaHei"
        st._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
        st.font.size = Pt(size)
        st.font.bold = True
        st.font.color.rgb = RGBColor(0x26, 0x22, 0x1C)
        st.paragraph_format.space_before = Pt(16 if lvl <= 2 else 12)
        st.paragraph_format.space_after = Pt(6)

    # 封面标题
    h = doc.add_paragraph()
    h.alignment = WD_ALIGN_PARAGRAPH.LEFT
    run = h.add_run(title)
    run.bold = True
    run.font.size = Pt(24)
    meta = doc.add_paragraph()
    mrun = meta.add_run(f"来源：docs/{src_name} · 生成于 {date.today().isoformat()}")
    mrun.font.size = Pt(9)
    mrun.font.color.rgb = RGBColor(0x5B, 0x54, 0x48)
    doc.add_paragraph()

    # 目录（纯文本，便于阅读；Word 里也可自行插入自动目录）
    heads = [b for b in blocks if b.kind == "heading" and b.level <= 3]
    if heads and heads[0].level == 1:
        heads = heads[1:]
    if heads:
        p = doc.add_paragraph()
        r = p.add_run("目录")
        r.bold = True
        r.font.size = Pt(13)
        for b in heads:
            t = doc.add_paragraph()
            t.paragraph_format.space_after = Pt(2)
            t.paragraph_format.left_indent = Pt((b.level - 1) * 16)
            tr = t.add_run(re.sub(r'[*]', '', b.text))
            tr.font.size = Pt(9.5)
            tr.font.color.rgb = RGBColor(0x5B, 0x54, 0x48)
        doc.add_page_break()

    skipped_first_h1 = False
    for b in blocks:
        if b.kind == "heading" and b.level == 1 and not skipped_first_h1:
            skipped_first_h1 = True
            continue
        if b.kind == "heading":
            p = doc.add_heading(level=min(b.level, 4))
            add_runs(p, b.text)
        elif b.kind == "para":
            p = doc.add_paragraph()
            add_runs(p, b.text)
        elif b.kind == "quote":
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Pt(18)
            p.paragraph_format.border_left = None
            add_runs(p, b.text)
            for run in p.runs:
                run.italic = True
                run.font.color.rgb = RGBColor(0x5B, 0x54, 0x48)
        elif b.kind == "hr":
            doc.add_paragraph("—" * 20).alignment = WD_ALIGN_PARAGRAPH.CENTER
        elif b.kind == "code":
            for line in b.text.splitlines() or [""]:
                p = doc.add_paragraph()
                p.paragraph_format.space_after = Pt(0)
                p.paragraph_format.left_indent = Pt(10)
                run = p.add_run(line if line else " ")
                run.font.name = "Consolas"
                run._element.rPr.rFonts.set(qn("w:eastAsia"), "Consolas")
                run.font.size = Pt(9)
                shd = OxmlElement("w:shd")
                shd.set(qn("w:val"), "clear")
                shd.set(qn("w:fill"), "F2ECDF")
                run._element.get_or_add_rPr().append(shd)
            doc.add_paragraph()
        elif b.kind == "list":
            for idx, (indent, text) in enumerate(b.items):
                check = CHECKBOX.match(text)
                prefix = ""
                if check:
                    prefix = "☑ " if check.group(1).lower() == "x" else "☐ "
                    text = CHECKBOX.sub("", text)
                marker = "• " if not b.ordered else f"{idx + 1}. "
                p = doc.add_paragraph()
                p.paragraph_format.left_indent = Pt(18 + indent * 16)
                p.paragraph_format.space_after = Pt(2)
                add_runs(p, prefix + marker + text)
        elif b.kind == "table":
            cols = max(len(b.header), max((len(r) for r in b.rows), default=0))
            table = doc.add_table(rows=1, cols=cols)
            table.style = "Table Grid"
            table.alignment = WD_TABLE_ALIGNMENT.CENTER
            for idx, cell_text in enumerate(b.header + [""] * (cols - len(b.header))):
                cell = table.rows[0].cells[idx]
                cell.text = ""
                p = cell.paragraphs[0]
                add_runs(p, cell_text)
                for run in p.runs:
                    run.bold = True
                    run.font.size = Pt(9)
                set_cell_bg(cell, "F1E9DA")
            for row in b.rows:
                cells = table.add_row().cells
                for idx in range(cols):
                    text = row[idx] if idx < len(row) else ""
                    p = cells[idx].paragraphs[0]
                    add_runs(p, text)
                    for run in p.runs:
                        run.font.size = Pt(9)
            doc.add_paragraph()

    doc.save(str(out))


DOC_CARDS = {
    "计划书": "项目最早的方向与需求：目标、页面结构、素材路线。注意：部分内容已被后续实现取代。",
    "设计规格": "视觉与交互规格：配色、版式、舞台层、过场分镜。注意：属于早期规格，现状以代码为准。",
    "开发思路": "为什么这么做：技术选型、关键决策、踩过的坑、验证方法、已知限制。",
    "架构与实现-初学者版": "给零基础读者：前后端是什么、目录结构、一次切页的完整过程、编辑台原理、改哪里。",
    "进度": "逐条任务与验收记录（最长的一份），查「某件事当时怎么验的」时看它。",
}

INDEX_HTML = """<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>项目文档 · 阅读版</title>
<style>
body{margin:0;background:#fbf8f1;color:#26221c;font:16px/1.8 "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif}
.wrap{max-width:880px;margin:0 auto;padding:56px 24px 100px}
h1{font-size:30px;margin:0 0 6px}
.sub{color:#5b5448;font-size:14px;margin-bottom:30px}
.card{background:#fff;border:1px solid #e2d9c8;border-radius:14px;padding:18px 20px;margin:0 0 14px;box-shadow:0 2px 10px rgba(0,0,0,.03)}
.card:hover{border-color:#a8532f}
.card h2{font-size:19px;margin:0 0 6px}
.card p{margin:0;color:#5b5448;font-size:14px}
.links{margin-top:10px;font-size:13px}
.links a{color:#a8532f;margin-right:18px;text-decoration:none}
.note{margin-top:28px;font-size:13px;color:#5b5448;border-top:1px solid #e2d9c8;padding-top:14px}
</style></head><body><div class="wrap">
<h1>项目文档 · 阅读版</h1>
<div class="sub">由 docs/*.md 自动生成，原文保留不动。点「网页版」直接在浏览器里读。</div>
{cards}
<div class="note">网页版适合日常翻（有目录、表格、代码块）；Word 版适合存档、打印、批注。重新生成：<code>python tools/build_docs.py</code></div>
</div></body></html>
"""


def build_index() -> None:
    cards = []
    for title, _ in DOC_FILES:
        desc = DOC_CARDS.get(title, "")
        cards.append(
            f'<div class="card"><h2>{html.escape(title)}</h2><p>{html.escape(desc)}</p>'
            f'<div class="links"><a href="{html.escape(title)}.html">网页版 →</a>'
            f'<a href="{html.escape(title)}.docx">Word 版 →</a></div></div>'
        )
    (OUT / "index.html").write_text(INDEX_HTML.replace("{cards}", "\n".join(cards)), encoding="utf-8")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for title, name in DOC_FILES:
        md_path = DOCS / name
        if not md_path.exists():
            print(f"跳过（不存在）：{name}")
            continue
        md = md_path.read_text(encoding="utf-8")
        blocks = parse(md)
        html_path = OUT / f"{title}.html"
        docx_path = OUT / f"{title}.docx"
        html_path.write_text(render_html(title, name, blocks), encoding="utf-8")
        render_docx(title, name, blocks, docx_path)
        print(f"[OK] {name}  →  readable/{title}.html（{len(blocks)} 块）  +  readable/{title}.docx")

    build_index()
    print("[OK] readable/index.html（入口页）")


if __name__ == "__main__":
    main()
