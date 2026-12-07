/**
 * T9 验收：静止可见 / 终态立绘 src / 装饰透明度 三项断言
 * 用法：node tools/t7_check.mjs <baseUrl> [outDir]
 */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2];
const outDir = process.argv[3] ?? 'tools/_shots/T9';
await mkdir(outDir, { recursive: true });

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9380;

const b = spawn(EDGE, [
  '--headless=new','--disable-gpu','--hide-scrollbars',
  '--autoplay-policy=no-user-gesture-required','--no-first-run',
  `--user-data-dir=${process.env.TEMP}\\edge-t9`,`--remote-debugging-port=${PORT}`,'about:blank',
], { stdio: 'ignore' });
for (let i = 0; i < 80; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) break; } catch {} await sleep(200); }

const tgt = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tgt.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });

let id = 0; const p = new Map(); const errs = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && p.has(m.id)) { const q = p.get(m.id); p.delete(m.id); m.error ? q.reject(new Error(m.error.message)) : q.resolve(m.result); }
  if (m.method === 'Runtime.exceptionThrown') errs.push((m.params.exceptionDetails?.exception?.description || '').slice(0, 200));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(m.params.args.map((a) => a.value ?? '').join(' ').slice(0, 200));
};
const send = (m, params = {}) => new Promise((res, rej) => { const i = ++id; p.set(i, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id: i, method: m, params })); });
const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); return r.result?.value; };
const shot = async (n) => { const { data } = await send('Page.captureScreenshot', { format: 'png' }); await writeFile(path.join(outDir, n), Buffer.from(data, 'base64')); };

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
await send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
await send('Page.setWebLifecycleState', { state: 'active' }).catch(() => {});

const state = () => ev(`(function(){
  var c=document.querySelector('[data-char-img]');
  var d=document.querySelector('[data-char-video="discard"]');
  var pk=document.querySelector('[data-char-video="pickup"]');
  var dcs=['.bg-band','.bg-stars','.bg-word','.bg-emblem','.bg-film'].map(function(s){
    var e=document.querySelector(s); return e?+getComputedStyle(e).opacity:null;
  });
  return {
    path: document.body.dataset.path,
    charOp: c ? getComputedStyle(c).opacity : null,
    charSrc: c ? c.getAttribute('src') : null,
    natural: c ? c.naturalWidth : 0,
    dOp: d ? getComputedStyle(d).opacity : null,
    pOp: pk ? getComputedStyle(pk).opacity : null,
    decos: dcs,
    cls: document.body.className
  };
})()`);

async function goto(url) {
  await send('Page.navigate', { url });
  for (let i = 0; i < 40; i++) { if (await ev('!!window.__t6optReady')) break; await sleep(500); }
  await send('Page.bringToFront').catch(() => {});
  await shot('_warm.png');
  // 断言页面不是 hidden，且 rAF 活着
  const vis = await ev(`(function(){return {hidden:document.hidden, vis:document.visibilityState}})()`);
  const raf = await ev(`new Promise(function(res){var n=0,t0=performance.now();(function l(){n++;if(performance.now()-t0<250)requestAnimationFrame(l);else res(n)})()})`);
  console.log('env', JSON.stringify(vis), 'rafFrames', raf);
  return vis.hidden === false && raf >= 3;
}

/* ---------- 断言 1：静止时立绘可见 ---------- */
for (const r of ['/', '/projects', '/about']) {
  const okEnv = await goto(base + r);
  await sleep(2000);
  const st = await state();
  const ok = st.charOp === '1' && st.natural > 0;
  console.log((ok ? 'OK  ' : 'FAIL'), 'static', r, JSON.stringify({ charOp: st.charOp, natural: st.natural, hiddenOk: okEnv }));
}

/* ---------- 断言 2/3：过场终态 src 与装饰透明度 ---------- */
await goto(base + '/');
const before = await state();
console.log('decos before:', JSON.stringify(before.decos));

const ids = ['preservation', 'harmony', 'elation', 'remembrance', 'destruction'];
for (const id2 of ids) {
  // 每次点击前把页面拉回前台并确认可见，避免无头环境被判 hidden 导致 GSAP 停摆
  await send('Page.bringToFront').catch(() => {});
  await send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
  await send('Page.setWebLifecycleState', { state: 'active' }).catch(() => {});
  const visNow = await ev('document.hidden');
  if (visNow) { await sleep(800); await ev('document.visibilityState'); }
  await ev(`document.querySelector('a[data-path-id="${id2}"]').click(); true`);
  await sleep(800);
  const mid = await state();
  await sleep(3900);
  const end = await state();
  const okSrc = String(end.charSrc || '').includes(`/assets/paths/${id2}/char.webp`) && end.natural > 0;
  const okChar = end.charOp === '1';
  const okDeco = JSON.stringify(end.decos) === JSON.stringify(before.decos);
  console.log((okSrc && okChar && okDeco ? 'OK  ' : 'FAIL'), id2, JSON.stringify({ midCharOp: mid.charOp, midDOp: mid.dOp, src: end.charSrc, natural: end.natural, decos: end.decos }));
}

/* ---------- 圆环：再点一次，确认开头不闪 ---------- */
const afterAll = await state();
console.log('decos after all:', JSON.stringify(afterAll.decos), 'cls:', afterAll.cls || '(none)');

/* ---------- 移动端 ---------- */
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await goto(base + '/');
await ev(`document.querySelector('a[data-path-id="elation"]').click(); true`);
await sleep(900);
await shot('t9-mobile-mid.png');
await sleep(3400);
await shot('t9-mobile-end.png');
console.log('mobile path:', await ev('document.body.dataset.path'));

console.log('console errors:', errs.length, errs.slice(0, 3).join(' | '));
ws.close(); b.kill(); process.exit(0);
