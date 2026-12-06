import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
const base=process.argv[2], outDir=process.argv[3];
const EDGE='C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'; const PORT=9339;
await mkdir(outDir,{recursive:true});
const b=spawn(EDGE,['--headless=new','--disable-gpu','--hide-scrollbars','--no-first-run',`--user-data-dir=${process.env.TEMP}\\edge-t4m`,`--remote-debugging-port=${PORT}`,'about:blank'],{stdio:'ignore'});
for(let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)break;}catch{}await sleep(200);}
const t=await(await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
let id=0;const p=new Map();const frames=[];
ws.onmessage=e=>{const m=JSON.parse(e.data);
 if(m.id&&p.has(m.id)){const q=p.get(m.id);p.delete(m.id);m.error?q.reject(new Error(m.error.message)):q.resolve(m.result);}
 if(m.method==='Page.screencastFrame'){frames.push({ts:m.params.metadata.timestamp*1000,data:m.params.data});ws.send(JSON.stringify({id:++id,method:'Page.screencastFrameAck',params:{sessionId:m.params.sessionId}}));}};
const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;p.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method:m,params}));});
await send('Page.enable');await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await send('Page.navigate',{url:base+'/'});await sleep(1800);
await send('Page.startScreencast',{format:'png',quality:85,everyNthFrame:1});
const t0=Date.now();
await send('Runtime.evaluate',{expression:`document.querySelector('a[data-path-id="harmony"]').click(); true`});
await sleep(1600);
await send('Page.stopScreencast');
let best=frames[0];for(const f of frames){if(Math.abs(f.ts-t0-900)<Math.abs(best.ts-t0-900))best=f;}
if(best) await writeFile(outDir+'/mobile-900.png',Buffer.from(best.data,'base64'));
console.log('mobile frame at', Math.round(best.ts-t0),'ms');
ws.close();b.kill();process.exit(0);