import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
const base=process.argv[2], outDir=process.argv[3];
const EDGE='C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'; const PORT=9341;
const b=spawn(EDGE,['--headless=new','--disable-gpu','--hide-scrollbars','--no-first-run',`--user-data-dir=${process.env.TEMP}\\edge-t5b`,`--remote-debugging-port=${PORT}`,'about:blank'],{stdio:'ignore'});
for(let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)break;}catch{}await sleep(200);}
const t=await(await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
let id=0;const p=new Map();const errors=[];
ws.onmessage=e=>{const m=JSON.parse(e.data);
 if(m.id&&p.has(m.id)){const q=p.get(m.id);p.delete(m.id);m.error?q.reject(new Error(m.error.message)):q.resolve(m.result);}
 if(m.method==='Runtime.exceptionThrown')errors.push((m.params.exceptionDetails?.exception?.description||'').slice(0,160));};
const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;p.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method:m,params}));});
const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};
const shot=async(n)=>{const {data}=await send('Page.captureScreenshot',{format:'png'});await writeFile(path.join(outDir,n),Buffer.from(data,'base64'));};
await send('Page.enable');await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});

await send('Page.navigate',{url:base+'/blog'});await sleep(1300);
await ev(`document.querySelector('a[href^="/blog/"]').click(); true`);
await sleep(1500);
console.log('blog detail url:', await ev('location.pathname'));
await shot('blog-detail-1920.png');

await send('Page.navigate',{url:base+'/projects'});await sleep(1300);
await ev(`document.querySelector('a[href^="/projects/"]').click(); true`);
await sleep(1500);
console.log('project detail url:', await ev('location.pathname'));
await shot('project-detail-1920.png');

await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await send('Page.navigate',{url:base+'/blog/hello-world/'});await sleep(1400);
await shot('blog-detail-390.png');
console.log('errors', errors.length);
ws.close();b.kill();process.exit(0);