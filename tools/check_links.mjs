/** T6-fix：检查 dist 里所有站内绝对地址是否都带 base */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const base = (process.argv[2] ?? '/caelus-site').replace(/\/$/, '');
const dist = path.resolve('dist');

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const files = walk(dist).filter((f) => /\.(html|css|xml|json)$/.test(f));
const bad = [];
let checked = 0;

for (const file of files) {
  const text = readFileSync(file, 'utf8');
  const rel = path.relative(dist, file).split(path.sep).join('/');

  const re = /\b(?:href|src)="(\/[^"]*)"/g;
  let m;
  while ((m = re.exec(text))) {
    const url = m[1];
    checked++;
    if (url.startsWith('//')) continue;
    if (!url.startsWith(`${base}/`)) bad.push(`${rel}  ${url}`);
  }

  const reCss = /url\((["']?)(\/[^)"']*)\1\)/g;
  while ((m = reCss.exec(text))) {
    const url = m[2];
    checked++;
    if (url.startsWith('//')) continue;
    if (!url.startsWith(`${base}/`)) bad.push(`${rel}  url(${url})`);
  }
}

console.log(`base=${base}  files=${files.length}  urls=${checked}`);
if (bad.length) {
  console.log(`FAIL: ${bad.length} urls without base`);
  for (const b of bad.slice(0, 25)) console.log('  ' + b);
  process.exit(1);
}
console.log('OK: all absolute urls carry base');
