/** 线上过场计时：点一次切换器，记录换图、剪影还原、道具层隐藏的时间点 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2] ?? 'https://x-z-way.github.io/caelus-site';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9340;
const b = spawn(EDGE, ['--headless=new','--disable-gpu','--hide-scrollbars','--no-first-run','--no-default-browser-check',
  `--user-data-dir=${path.join(process.env.TEMP ?? '.', 'edge-live-timing')}`,`--remote-debugging-port=${PORT}`,'about:blank'], { stdio: 'ignore' });
async function waitVer(){for(let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)return r.json();}catch{}await sleep(200);}throw new Error('devtools timeout');}
await waitVer();
const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
let id=0; const pend=new Map();
ws.onmessage=(e)=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){const p=pend.get(m.id);pend.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);}};
const send=(method,params={})=>new Promise((resolve,reject)=>{const i=++id;pend.set(i,{resolve,reject});ws.send(JSON.stringify({id:i,method,params}));});
const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:base+'/'}); await sleep(3000);
const state = `(function(){var w=document.querySelector('[data-weapon]'),c=document.querySelector('[data-char-img]');return {p:document.body.dataset.path,src:c?c.getAttribute('src'):'',filter:c?getComputedStyle(c).filter:'',wo:w?getComputedStyle(w).opacity:'',complete:c?c.complete:null,nw:c?c.naturalWidth:null}})()`;
const samples = [];
const t0 = Date.now();
await ev(`document.querySelector('a[data-path-id="preservation"]').click(); true`);
while (Date.now() - t0 < 4000) {
  const s = await ev(state);
  samples.push({ t: Date.now() - t0, ...s });
  await sleep(40);
}
const first = (pred) => { const s = samples.find(pred); return s ? s.t : null; };
const swapped = first((s) => s.src.includes('preservation'));
const afterSwap = samples.filter((s) => s.src.includes('preservation'));
const resolved = afterSwap.find((s) => s.filter === 'none');
const hidden = afterSwap.find((s) => s.wo === '0');
const complete = afterSwap.find((s) => s.complete && s.nw > 0);
const paths = [...new Set(samples.map((s) => s.p))];
const srcs = [...new Set(samples.map((s) => s.src.split('/').slice(-2).join('/')))];
console.log(JSON.stringify({
  paths,
  srcs,
  first: samples[0],
  last: samples[samples.length - 1],
  swapMs: swapped,
  newImageLoadedMs: complete ? complete.t : null,
  silhouetteResolvedMs: resolved ? resolved.t : null,
  weaponHiddenMs: hidden ? hidden.t : null,
  samples: samples.length,
}));
b.kill();
process.exit(0);
