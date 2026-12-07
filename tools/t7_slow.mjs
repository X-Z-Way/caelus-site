import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2];
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9363;

const b = spawn(EDGE, ['--headless=new','--disable-gpu','--autoplay-policy=no-user-gesture-required','--no-first-run',
  `--user-data-dir=${process.env.TEMP}\\edge-t7slow`,`--remote-debugging-port=${PORT}`,'about:blank'], { stdio: 'ignore' });
for (let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)break;}catch{}await sleep(200);}
const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
let id=0; const p=new Map();
ws.onmessage=(e)=>{const m=JSON.parse(e.data); if(m.id&&p.has(m.id)){const q=p.get(m.id);p.delete(m.id);m.error?q.reject(new Error(m.error.message)):q.resolve(m.result);}};
const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;p.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method:m,params}));});
const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};

await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});
await send('Network.emulateNetworkConditions',{offline:false,latency:2000,downloadThroughput:51200,uploadThroughput:51200});
await send('Page.navigate',{url:base+'/'});
for (let i=0;i<60;i++){ if(await ev('!!window.__t6optReady')) break; await sleep(1000); }
console.log('ready', await ev('!!window.__t6optReady'));

const t0 = Date.now();
await ev(`document.querySelector('a[data-path-id="preservation"]').click(); true`);
for (const ms of [1000, 2000, 4000, 8000]) {
  const w = ms - (Date.now()-t0); if (w>0) await sleep(w);
  const st = await ev(`(function(){var d=document.querySelector('[data-char-video="discard"]'),p=document.querySelector('[data-char-video="pickup"]'),c=document.querySelector('[data-char-img]');return {path:document.body.dataset.path, dOp:d&&getComputedStyle(d).opacity, pOp:p&&getComputedStyle(p).opacity, cOp:c&&getComputedStyle(c).opacity, dRS:d&&d.readyState, pRS:p&&p.readyState}})()`);
  console.log(ms, JSON.stringify(st));
}
console.log('final path', await ev('document.body.dataset.path'), 'title', await ev('document.title'));
ws.close(); b.kill(); process.exit(0);
