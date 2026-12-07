/** T11 过场断言：R4 入场动画 / R5 reduced 换图 / R6 tail 前不淡入 / R7 连点装饰不抖 */
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2];
const outDir = process.argv[3] ?? 'tools/_shots/T11';
await mkdir(outDir, { recursive: true });

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9402;
const b = spawn(EDGE, ['--headless=new','--disable-gpu','--hide-scrollbars','--autoplay-policy=no-user-gesture-required','--no-first-run',
  `--user-data-dir=${process.env.TEMP}\\edge-t11c`,`--remote-debugging-port=${PORT}`,'about:blank'], { stdio: 'ignore' });
for (let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)break;}catch{}await sleep(200);}
const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
let id=0; const p=new Map(); const errs=[];
ws.onmessage=(e)=>{const m=JSON.parse(e.data);
  if(m.id&&p.has(m.id)){const q=p.get(m.id);p.delete(m.id);m.error?q.reject(new Error(m.error.message)):q.resolve(m.result);}
  if(m.method==='Runtime.exceptionThrown')errs.push((m.params.exceptionDetails?.exception?.description||'').slice(0,160));
  if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errs.push(m.params.args.map(a=>a.value??'').join(' ').slice(0,160));};
const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;p.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method:m,params}));});
const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});
await send('Emulation.setFocusEmulationEnabled',{enabled:true}).catch(()=>{});

async function goto(url){
  await send('Page.navigate',{url});
  for(let i=0;i<40;i++){ if(await ev('!!window.__t6optReady')) break; await sleep(500); }
  await send('Page.bringToFront').catch(()=>{});
  await send('Page.setWebLifecycleState',{state:'active'}).catch(()=>{});
  return ev('document.hidden');
}

/* ---------- R4 + R6：一次完整过场 ---------- */
console.log('hidden?', await goto(base+'/'));
const r = JSON.parse(await ev(`(async function(){
  var out={};
  var t0=performance.now();
  var chr=document.querySelector('[data-char-img]');
  document.querySelector('a[data-path-id="remembrance"]').click();
  // 等到 page-load 后 200ms 看 .row 动画
  await new Promise(function(res){document.addEventListener('astro:page-load', function(){setTimeout(res,200)},{once:true})});
  out.rowsAnim = Array.prototype.reduce.call(document.querySelectorAll('.row'), function(n,el){return n + el.getAnimations().length}, 0);
  out.clsAtEnter = document.body.className;
  // 采样立绘透明度直到结束
  var samples=[]; var iv=setInterval(function(){ samples.push([Math.round(performance.now()-t0), +getComputedStyle(chr).opacity]); }, 30);
  await new Promise(function(r){setTimeout(r,4200)});
  clearInterval(iv);
  out.samples = samples;
  out.endCls = document.body.className;
  out.endSrc = chr.getAttribute('src');
  return JSON.stringify(out);
})()`));

const rowsOk = r.rowsAnim >= 1;
const pickCls = r.clsAtEnter.includes('is-transitioning') && r.clsAtEnter.includes('is-entering');
const enterDur = r.samples.filter((s) => s[0] < 1400);
const tailOk = enterDur.every((s) => s[1] < 0.02);
const endOk = !r.endCls.includes('is-transitioning') && !r.endCls.includes('is-entering');
const last = r.samples[r.samples.length - 1];
console.log('R4 rowsAnim=', r.rowsAnim, 'clsAtEnter=', pickCls, 'endClsClean=', endOk);
console.log('R6 循环点前立绘恒 0:', tailOk, '末值=', last[1]);
console.log('ASSERT R4:', rowsOk && pickCls && endOk);
console.log('ASSERT R6:', tailOk && Number(last[1]) === 1);

/* ---------- R5：reduced motion 换图 ---------- */
await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
await goto(base+'/');
await ev(`document.querySelector('a[data-path-id="harmony"]').click(); true`);
await sleep(2500);
const rm = await ev(`(function(){var c=document.querySelector('[data-char-img]');return {path:document.body.dataset.path, src:c.getAttribute('src'), nat:c.naturalWidth, op:getComputedStyle(c).opacity, cls:document.body.className}})()`);
console.log('R5 reduced:', JSON.stringify(rm));
console.log('ASSERT R5:', String(rm.src).includes('/assets/paths/harmony/char.webp') && rm.nat > 0 && !rm.cls.includes('is-transitioning'));
await send('Emulation.setEmulatedMedia',{features:[]});

/* ---------- R7：连点装饰不抖 ---------- */
await goto(base+'/');
const d = JSON.parse(await ev(`(async function(){
  var out=[];
  var decos=['.bg-band','.bg-stars','.bg-word','.bg-emblem','.bg-film'];
  var t0=performance.now();
  document.querySelector('a[data-path-id="elation"]').click();
  await new Promise(function(r){setTimeout(r,250)});
  document.querySelector('a[data-path-id="remembrance"]').click();
  var iv=setInterval(function(){
    if(performance.now()-t0>900) return;
    out.push([Math.round(performance.now()-t0)].concat(decos.map(function(s){return +getComputedStyle(document.querySelector(s)).opacity})));
  }, 25);
  await new Promise(function(r){setTimeout(r,1200)});
  clearInterval(iv);
  return JSON.stringify(out);
})()`));
let r7ok = true; const detail=[];
for (let i=1;i<d.length;i++){
  for (let k=1;k<=5;k++){
    const prev=d[i-1][k], cur=d[i][k];
    if (cur < prev - 0.05) { r7ok=false; detail.push(`t=${d[i][0]} idx${k}: ${prev.toFixed(2)}->${cur.toFixed(2)}`); }
  }
}
console.log('R7 samples=', d.length, 'dips=', detail.slice(0,3).join(' | ') || 'none');
console.log('ASSERT R7:', r7ok);
await sleep(3000);
const endState = await ev(`(function(){var c=document.querySelector('[data-char-img]');return {path:document.body.dataset.path, op:getComputedStyle(c).opacity, cls:document.body.className, src:c.getAttribute('src')}})()`);
console.log('end:', JSON.stringify(endState));

console.log('console errors:', errs.length, errs.slice(0,3).join(' | '));
ws.close(); b.kill(); process.exit(0);
