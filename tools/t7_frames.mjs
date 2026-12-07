/** T7：视频过场关键帧（CDP screencast） */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2];
const outDir = process.argv[3] ?? 'tools/_shots/T7';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9360;
await mkdir(outDir, { recursive: true });

const b = spawn(EDGE, ['--headless=new','--disable-gpu','--hide-scrollbars','--autoplay-policy=no-user-gesture-required',
  '--no-first-run',`--user-data-dir=${process.env.TEMP}\\edge-t7`,`--remote-debugging-port=${PORT}`,'about:blank'], { stdio: 'ignore' });
for (let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)break;}catch{}await sleep(200);}
const tgt = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tgt.webSocketDebuggerUrl);
await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
let id=0; const pend=new Map(); const frames=[]; const logs=[];
ws.onmessage=(e)=>{const m=JSON.parse(e.data);
  if(m.id&&pend.has(m.id)){const p=pend.get(m.id);pend.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);}
  if(m.method==='Page.screencastFrame'){frames.push({ts:m.params.metadata.timestamp*1000,data:m.params.data});ws.send(JSON.stringify({id:++id,method:'Page.screencastFrameAck',params:{sessionId:m.params.sessionId}}));}
  if(m.method==='Runtime.exceptionThrown')logs.push('[exception] '+(m.params.exceptionDetails?.exception?.description||'').slice(0,200));
  if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')logs.push('[console] '+m.params.args.map(a=>a.value??'').join(' ').slice(0,200));
};
const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;pend.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method:m,params}));});
const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:base+'/'});
for (let i=0;i<40;i++){ if(await ev('!!window.__t6optReady')) break; await sleep(500); }
console.log('ready', await ev('!!window.__t6optReady'));

await ev(`document.querySelector('a[data-path-id="preservation"]').dispatchEvent(new PointerEvent('pointerenter',{bubbles:true})); true`);
await sleep(1200);

await send('Page.startScreencast',{format:'png',quality:85,everyNthFrame:1});
const t0 = Date.now();
await ev(`document.querySelector('a[data-path-id="preservation"]').click(); true`);
const probes = [50,700,1450,1600,2200,2950,3100];
for (const ms of probes) {
  const w = ms - (Date.now()-t0);
  if (w>0) await sleep(w);
  const st = await ev(`(function(){
    var d=document.querySelector('[data-char-video="discard"]'),p=document.querySelector('[data-char-video="pickup"]'),c=document.querySelector('[data-char-img]');
    return {t:Math.round(performance.now()), dRS:d&&d.readyState, dT:d&&+d.currentTime.toFixed(2), dOp:d&&getComputedStyle(d).opacity,
            pRS:p&&p.readyState, pT:p&&+p.currentTime.toFixed(2), pOp:p&&getComputedStyle(p).opacity,
            charOp:c&&getComputedStyle(c).opacity, path:document.body.dataset.path};
  })()`);
  console.log(ms, JSON.stringify(st));
}
await sleep(600);
await send('Page.stopScreencast');
for (const ms of probes) {
  let best=frames[0];
  for(const f of frames){ if(Math.abs(f.ts-t0-ms)<Math.abs(best.ts-t0-ms)) best=f; }
  if(best) await writeFile(path.join(outDir,`t${ms}.png`),Buffer.from(best.data,'base64'));
}
console.log('frames', frames.length, 'logs', logs.length, logs.slice(0,3).join(' | '));
ws.close(); b.kill(); process.exit(0);