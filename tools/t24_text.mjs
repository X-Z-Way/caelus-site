/** 提取 dist 里五个页面的可见文字（去脚本/样式/标签），用于改动前后逐字比对 */
import { readFileSync, writeFileSync } from 'node:fs';

const dist = process.argv[2] ?? 'dist';
const out = process.argv[3];

const pages = {
  home: `${dist}/index.html`,
  projects: `${dist}/projects/index.html`,
  blog: `${dist}/blog/index.html`,
  moments: `${dist}/moments/index.html`,
  about: `${dist}/about/index.html`,
};

const strip = (html) => {
  let s = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
  s = s.replace(/<!--[\s\S]*?-->/g, ' ');
  s = s.replace(/<[^>]+>/g, ' ');
  s = s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
  return s.replace(/\s+/g, ' ').trim();
};

const result = {};
for (const [k, f] of Object.entries(pages)) {
  result[k] = strip(readFileSync(f, 'utf8'));
}

if (out) writeFileSync(out, JSON.stringify(result, null, 2) + '\n', 'utf8');
for (const [k, v] of Object.entries(result)) console.log(k, v.length, 'chars');
