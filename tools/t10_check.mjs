/**
 * T10 验收：背景过渡 / 装饰进出 / 视频透底 / 兜底复位（含 T9 回归）
 * 用法：node tools/t10_check.mjs <baseUrl> [outDir]
 */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2];
const outDir = process.argv[3] ?? 'tools/_shots/T10';
await mkdir(outDir, { recursive: true });

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9390;

const b = spawn(EDGE, ['--headless=new','--disable-gpu','--hide-scrollbars','--autoplay-policy=no-user-gesture-required','--no-first-run',
  `--user-data-dir=${process.env.TEMP}\\edge-t10`,`--remote-debugging-port=${PORT}`,'about:blank'], { stdio: 'ignore' });
for (let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)break;}catch{}await sleep(200);}
const tgt = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tgt.webSocketDebuggerUrl);
await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
let id=0; const p=new Map(); const errs=[]; const frames=[];
ws.onmessage=(e)=>{const m=JSON.parse(e.data);
  if(m.id&&p.has(m.id)){const q=p.get(m.id);p.delete(m.id);m.error?q.reject(new Error(m.error.message)):q.resolve(m.result);}
  if(m.method==='Page.screencastFrame'){frames.push({ts:m.params.metadata.timestamp*1000,data:m.params.data});ws.send(JSON.stringify({id:++id,method:'Page.screencastFrameAck',params:{sessionId:m.params.sessionId}}));}
  if(m.method==='Runtime.exceptionThrown')errs.push((m.params.exceptionDetails?.exception?.description||'').slice(0,200));
  if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errs.push(m.params.args.map(a=>a.value??'').join(' ').slice(0,200));};
const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;p.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method:m,params}));});
const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};
const shot=async(n)=>{const {data}=await send('Page.captureScreenshot',{format:'png'});await writeFile(path.join(outDir,n),Buffer.from(data,'base64'));};

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});
await send('Emulation.setFocusEmulationEnabled',{enabled:true}).catch(()=>{});

const state = () => ev(`(function(){
  var c=document.querySelector('[data-char-img]');
  var d=document.querySelector('[data-char-video="discard"]');
  var pk=document.querySelector('[data-char-video="pickup"]');
  var be=document.querySelector('.bg-base');
  var nx=document.querySelector('.bg-base--next');
  var decos=['.bg-band','.bg-stars','.bg-word','.bg-emblem','.bg-film'].map(function(s){var e=document.querySelector(s);return e?{o:+getComputedStyle(e).opacity, t:e.style.transform||''}:null;});
  return {
    path: document.body.dataset.path,
    charOp: c?getComputedStyle(c).opacity:null, charSrc: c?c.getAttribute('src'):null, natural: c?c.naturalWidth:0,
    dOp: d?getComputedStyle(d).opacity:null, pOp: pk?getComputedStyle(pk).opacity:null,
    nextOp: nx?getComputedStyle(nx).opacity:null, nextFrom: nx?(nx.style.getPropertyValue('--bg-from')||''):null,
    baseFrom: be?(be.style.getPropertyValue('--bg-from')||''):null, baseTransition: be?be.style.transition:'',
    decos: decos, cls: document.body.className
  };
})()`);

async function goto(url){
  await send('Page.navigate',{url});
  for(let i=0;i<40;i++){ if(await ev('!!window.__t6optReady')) break; await sleep(500); }
  await send('Page.bringToFront').catch(()=>{});
  await send('Page.setWebLifecycleState',{state:'active'}).catch(()=>{});
  await shot('_warm.png');
  return ev('document.hidden');
}

/* ---------- 1) 静止 + 采样轨迹 ---------- */
await goto(base+'/');
await sleep(2500);
const st0 = await state();
console.log('static:', JSON.stringify({charOp:st0.charOp,natural:st0.natural,nextOp:st0.nextOp,decos:st0.decos.map(d=>d.o)}));
console.log('ASSERT 静止可见:', st0.charOp==='1' && st0.natural>0);
console.log('ASSERT ease 生效:', await ev('JSON.stringify([__t8.ease(0.25),__t8.ease(0.5),__t8.ease(0.75)].map(function(v){return Math.round(v*1000)/1000}))'));

const oldFrom = await ev(`getComputedStyle(document.querySelector('.bg-base')).getPropertyValue('--bg-from').trim()`);
console.log('old --bg-from:', oldFrom);

await send('Page.startScreencast',{format:'png',quality:85,everyNthFrame:1});
const clickWall = Date.now();
const samples = JSON.parse(await ev(`(async function(){
  var out=[];
  var nx=document.querySelector('.bg-base--next'), be=document.querySelector('.bg-base');
  var d=document.querySelector('[data-char-video="discard"]'), pk=document.querySelector('[data-char-video="pickup"]');
  var tClick=performance.now();
  var iv=setInterval(function(){
    var hasNext = nx && nx.style.getPropertyValue('--bg-from') ? 1 : 0;
    out.push([Math.round(performance.now()-tClick), nx?+getComputedStyle(nx).opacity:0, d?+getComputedStyle(d).opacity:0, pk?+getComputedStyle(pk).opacity:0, be.style.getPropertyValue('--bg-from')||'', hasNext]);
  }, 20);
  document.querySelector('a[data-path-id="preservation"]').click();
  await new Promise(function(r){setTimeout(r,2600)});
  clearInterval(iv);
  return JSON.stringify(out);
})()`));
await sleep(3200);

const loopIdx = samples.findIndex((r) => r[5] === 1);
const loopT = loopIdx >= 0 ? samples[loopIdx][0] : 0;
console.log('loop at click+' + loopT + 'ms, samples=' + samples.length);
const rel = samples.slice(loopIdx >= 0 ? loopIdx : 0).map((r) => ({ t: r[0] - loopT, next: r[1], d: r[2], p: r[3], baseFrom: r[4] }));
const at = (ms) => rel.reduce((best, r) => (Math.abs(r.t - ms) < Math.abs(best.t - ms) ? r : best), rel[0]);

for (const ms of [100,250,500]) { const r=at(ms); console.log(`loop+${ms}`, JSON.stringify({next:+r.next.toFixed(3), d:+r.d.toFixed(3), p:+r.p.toFixed(3), baseFrom:r.baseFrom})); }
const x100=at(100).next, x250=at(250).next, x500=at(500).next;
const monotonic = rel.filter((r) => r.t <= 520).every((r, i, a) => i === 0 || r.next >= a[i - 1].next - 0.02);
console.log('monotonic=', monotonic, 'samples=', rel.length);
console.log('ASSERT 缓动曲线:', x100 < 0.25 && x250 > 0.15 && x250 < 0.85 && x500 > 0.95 && monotonic, '100ms=' + x100.toFixed(3), '250ms=' + x250.toFixed(3), '500ms=' + x500.toFixed(3));
console.log('ASSERT 旧底色冻结:', at(250).baseFrom === oldFrom && at(400).baseFrom === oldFrom);
console.log('ASSERT 不透底:', at(250).d >= 0.98 && at(400).d >= 0.98);

/* 关键帧截图：按 loop 相对时间挑帧 */
for (const ms of [-60, 100, 250, 500]) {
  const target = clickWall + loopT + ms; // 用实测的循环点时刻挑帧
  let best = frames[0];
  for (const f of frames) if (Math.abs(f.ts - target) < Math.abs(best.ts - target)) best = f;
  if (best) await writeFile(path.join(outDir, `t10-${ms<0?'before':ms}.png`), Buffer.from(best.data,'base64'));
}

await sleep(1200);
const end = await state();
console.log('end:', JSON.stringify({path:end.path, charOp:end.charOp, src:end.charSrc, nextOp:end.nextOp, nextFrom:end.nextFrom, baseFrom:end.baseFrom, decos:end.decos.map(d=>d.o), cls:end.cls}));
console.log('ASSERT 终态:', end.path==='preservation' && end.charOp==='1' && +end.nextOp===0 && !end.nextFrom && !end.baseFrom && !end.cls.includes('is-transitioning'));

/* ---------- 2) 五命途 + 连点 ---------- */
await goto(base+'/');
for (const id2 of ['preservation','harmony','elation','remembrance','destruction']) {
  await send('Page.bringToFront').catch(()=>{});
  await send('Page.setWebLifecycleState',{state:'active'}).catch(()=>{});
  await ev(`document.querySelector('a[data-path-id="${id2}"]').click(); true`);
  await sleep(800);
  const mid = await state();
  await sleep(4200);
  const e2 = await state();
  const ok = e2.path===id2 && e2.charOp==='1' && String(e2.charSrc).includes(`/assets/paths/${id2}/char.webp`) && e2.natural>0
    && JSON.stringify(e2.decos.map(d=>+d.o.toFixed(2)))===JSON.stringify([0.88,1,1,0.05,1]) && !e2.decos.some(d=>d.t) && !e2.baseFrom && !e2.nextFrom;
  console.log((ok?'OK  ':'FAIL'), id2, JSON.stringify({midD:mid.dOp, midP:mid.pOp, end: {path:e2.path,charOp:e2.charOp,decos:e2.decos.map(d=>+d.o.toFixed(2))}}));
}

await goto(base+'/');
await ev(`document.querySelector('a[data-path-id="harmony"]').click(); true`);
await sleep(250);
await ev(`document.querySelector('a[data-path-id="elation"]').click(); true`);
await sleep(5200);
const rapid = await state();
console.log('rapid:', JSON.stringify({path:rapid.path, charOp:rapid.charOp, cls:rapid.cls}));
console.log('ASSERT 连点不残留:', rapid.charOp==='1' && !rapid.cls.includes('is-transitioning'));

/* ---------- 3) 移动端 ---------- */
await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await goto(base+'/');
await ev(`document.querySelector('a[data-path-id="elation"]').click(); true`);
await sleep(900);
await shot('t10-mobile-mid.png');
await sleep(3600);
await shot('t10-mobile-end.png');
console.log('mobile path:', await ev('document.body.dataset.path'));

/* ---------- 4) reduced motion ---------- */
await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
await goto(base+'/');
await ev(`document.querySelector('a[data-path-id="harmony"]').click(); true`);
await sleep(2500);
const rm = await state();
console.log('reduced:', JSON.stringify({path:rm.path, charOp:rm.charOp, cls:rm.cls, nextOp:rm.nextOp}));
console.log('ASSERT reduced 直接跳页:', rm.path==='harmony' && rm.charOp==='1' && !rm.cls.includes('is-transitioning'));
await send('Emulation.setEmulatedMedia',{features:[]});

console.log('console errors:', errs.length, errs.slice(0,3).join(' | '));
ws.close(); b.kill(); process.exit(0);
