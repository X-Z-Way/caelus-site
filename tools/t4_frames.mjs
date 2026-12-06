/** T4：用 CDP screencast 抓真实帧，挑出 150/500/900/1150/1400ms 附近的关键帧 */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2] ?? 'http://127.0.0.1:4321';
const outDir = process.argv[3] ?? 'tools/_shots/T4';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9338;
await mkdir(outDir, { recursive: true });

const b = spawn(EDGE, ['--headless=new','--disable-gpu','--hide-scrollbars','--no-first-run','--no-default-browser-check',
  `--user-data-dir=${process.env.TEMP}\\edge-t4f`,`--remote-debugging-port=${PORT}`,'about:blank'], { stdio: 'ignore' });
async function waitVer(){for(let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)return r.json();}catch{}await sleep(200);}throw new Error('devtools timeout');}
const ver = await waitVer();
const tgt = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tgt.webSocketDebuggerUrl);
await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
let id=0; const pend=new Map(); const frames=[]; const errors=[];
ws.onmessage=(e)=>{const m=JSON.parse(e.data);
  if(m.id&&pend.has(m.id)){const p=pend.get(m.id);pend.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);}
  if(m.method==='Page.screencastFrame'){frames.push({ts:m.params.metadata.timestamp*1000,data:m.params.data});
    ws.send(JSON.stringify({id:++id,method:'Page.screencastFrameAck',params:{sessionId:m.params.sessionId}}));}
  if(m.method==='Runtime.exceptionThrown') errors.push((m.params.exceptionDetails?.exception?.description||'').slice(0,200));
  if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error') errors.push(m.params.args.map(a=>a.value??'').join(' ').slice(0,200));
};
const send=(method,params={})=>new Promise((resolve,reject)=>{const i=++id;pend.set(i,{resolve,reject});ws.send(JSON.stringify({id:i,method,params}));});
const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:base+'/'}); await sleep(1800);

await send('Page.startScreencast',{format:'png',quality:85,everyNthFrame:1});
const t0 = Date.now();
await ev(`document.querySelector('a[data-path-id="preservation"]').click(); true`);
await sleep(1700);
await send('Page.stopScreencast');

const targets = [150, 500, 900, 1150, 1400];
for (const ms of targets) {
  let best = frames[0];
  for (const f of frames) {
    if (Math.abs(f.ts - t0 - ms) < Math.abs(best.ts - t0 - ms)) best = f;
  }
  if (!best) continue;
  await writeFile(path.join(outDir, `t${ms}.png`), Buffer.from(best.data,'base64'));
  console.log(`t${ms} -> 实际 ${Math.round(best.ts - t0)}ms`);
}

// 五命途两两切换后的稳定态检查
await sleep(400);
const seq=[['harmony','/blog'],['elation','/moments'],['remembrance','/about'],['destruction','/']];
for (const [id2] of seq) {
  await ev(`document.querySelector('a[data-path-id="${id2}"]').click(); true`);
  await sleep(1800);
  const st = await ev(`(function(){var w=document.querySelector('[data-weapon]'),c=document.querySelector('[data-char-img]');return {body:document.body.dataset.path,weaponOpacity:w?getComputedStyle(w).opacity:null,weaponSrc:w?w.getAttribute('src'):null,charSrc:c?c.getAttribute('src'):null,filter:c?getComputedStyle(c).filter:null}})()`);
  console.log('final', id2, JSON.stringify(st));
}
console.log('frames', frames.length, 'console errors', errors.length, errors.slice(0,2).join(' | '));
ws.close(); b.kill(); process.exit(0);