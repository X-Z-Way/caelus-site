import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
const base=process.argv[2], outDir=process.argv[3];
const EDGE='C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'; const PORT=9356;
await mkdir(outDir,{recursive:true});
const b=spawn(EDGE,['--headless=new','--disable-gpu','--hide-scrollbars','--no-first-run',`--user-data-dir=${process.env.TEMP}\\edge-t6opt7`,`--remote-debugging-port=${PORT}`,'about:blank'],{stdio:'ignore'});
for(let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)break;}catch{}await sleep(200);}
const t=await(await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
let id=0;const p=new Map();const frames=[];const errors=[];
ws.onmessage=e=>{const m=JSON.parse(e.data);
 if(m.id&&p.has(m.id)){const q=p.get(m.id);p.delete(m.id);m.error?q.reject(new Error(m.error.message)):q.resolve(m.result);}
 if(m.method==='Page.screencastFrame'){frames.push({ts:m.params.metadata.timestamp*1000,data:m.params.data});ws.send(JSON.stringify({id:++id,method:'Page.screencastFrameAck',params:{sessionId:m.params.sessionId}}));}
 if(m.method==='Runtime.exceptionThrown')errors.push((m.params.exceptionDetails?.exception?.description||'').slice(0,200));};
const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;p.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method:m,params}));});
const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};
await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});
await send('Network.emulateNetworkConditions',{offline:false,latency:2000,downloadThroughput:51200,uploadThroughput:51200});
await send('Page.navigate',{url:base+'/'});
console.log('等待模块就绪（慢网）…');
for(let i=0;i<90;i++){ if(await ev(`!!window.__t6optReady`)) break; await sleep(1000); }
console.log('模块就绪:', await ev(`!!window.__t6optReady`));

await ev(`sessionStorage.setItem('tr','[]'); (function loop(){var w=document.getElementById('wipe');var c=document.querySelector('[data-char-img]');var ch=document.querySelector('[data-char]');if(w){var arr=JSON.parse(sessionStorage.getItem('tr')||'[]');if(arr.length<900){var cs=getComputedStyle(w);arr.push([Math.round(performance.now()),parseFloat(cs.opacity),(ch&&ch.className.indexOf('is-pending')>=0)?1:0,(c?parseFloat(getComputedStyle(c).opacity):0),document.body.dataset.path||'']);sessionStorage.setItem('tr',JSON.stringify(arr));}}requestAnimationFrame(loop);})(); true`);
await send('Page.startScreencast',{format:'png',quality:85,everyNthFrame:1});
const t0=Date.now();
await ev(`document.querySelector('a[data-path-id="preservation"]').click(); true`);
await sleep(6000);
await send('Page.stopScreencast');
const raw = await ev(`sessionStorage.getItem('tr')`);
const arr = JSON.parse(raw||'[]');
const tStart = arr.length ? arr[0][0] : 0;
const trace = arr.map(r=>({t:r[0]-tStart, wo:r[1], pend:r[2], co:r[3], path:r[4]}));
const at = (ms) => trace.reduce((best,r)=> Math.abs(r.t-ms)<Math.abs(best.t-ms)?r:best, trace[0]);
for (const ms of [150,500,900,1400,2600]) { const r=at(ms); console.log(`${ms}ms -> wipe=${r.wo.toFixed(2)} pending=${r.pend} charOp=${r.co.toFixed(2)} path=${r.path}`); }
const wipeOut = trace.find(r=>r.t>200 && r.wo===0);
console.log('遮罩扫出完成:', wipeOut? wipeOut.t+'ms':'未完成');
const pend = trace.find(r=>r.pend===1);
console.log('剪影占位出现:', pend? pend.t+'ms':'未出现');
for (const ms of [150,500,900,1400]) {
  let best=frames[0];
  for(const f of frames){ if(Math.abs(f.ts-t0-ms)<Math.abs(best.ts-t0-ms)) best=f; }
  if(best) await writeFile(path.join(outDir,`slow-t${ms}.png`),Buffer.from(best.data,'base64'));
}
console.log('frames', frames.length, 'errors', errors.length);
ws.close();b.kill();process.exit(0);