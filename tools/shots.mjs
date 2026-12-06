/**
 * 用 CDP 精确模拟视口截图（Edge --window-size 有 500px 下限，会裁切）。
 * 用法：node tools/shots.mjs <baseUrl> <outDir> [pages]
 */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2] ?? 'http://127.0.0.1:4321';
const outDir = process.argv[3] ?? 'tools/_shots/T3';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9333;

const pages = [
  { id: 'destruction', route: '/' },
  { id: 'preservation', route: '/projects' },
  { id: 'harmony', route: '/blog' },
  { id: 'elation', route: '/moments' },
  { id: 'remembrance', route: '/about' },
];

const sizes = [
  { tag: '1920', w: 1920, h: 1080, dpr: 1 },
  { tag: '390', w: 390, h: 844, dpr: 2 },
];

await mkdir(outDir, { recursive: true });

const browser = spawn(EDGE, [
  '--headless=new',
  '--disable-gpu',
  '--hide-scrollbars',
  '--no-first-run',
  '--no-default-browser-check',
  `--user-data-dir=${path.join(process.env.TEMP ?? '.', 'edge-shot-profile')}`,
  `--remote-debugging-port=${PORT}`,
  'about:blank',
], { stdio: 'ignore' });

async function waitVersion() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (r.ok) return await r.json();
    } catch {}
    await sleep(250);
  }
  throw new Error('DevTools 端口没起来');
}

const ver = await waitVersion();

const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let seq = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
  }
};
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

await send('Page.enable');
await send('Runtime.enable');

const shots = [];
for (const size of sizes) {
  await send('Emulation.setDeviceMetricsOverride', {
    width: size.w, height: size.h, deviceScaleFactor: size.dpr, mobile: size.w < 600,
  });
  for (const p of pages) {
    await send('Page.navigate', { url: base + p.route });
    await sleep(1400);
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const file = path.join(outDir, `${p.id}-${size.tag}.png`);
    await writeFile(file, Buffer.from(data, 'base64'));
    shots.push(file);
    console.log('shot', path.basename(file));
  }
}

ws.close();
browser.kill();
console.log('done', shots.length, 'shots · edge', ver['Browser']);
process.exit(0);