/** 首页加载时是否还会下载视频（应为 0） */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2];
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9495;
const b = spawn(EDGE, ['--headless=new','--disable-gpu','--no-first-run','--hide-scrollbars',
  `--user-data-dir=${process.env.TEMP}\\edge-load-${Date.now()}`,`--remote-debugging-port=${PORT}`,'about:blank'], { stdio: 'ignore' });
for (let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)break;}catch{}await sleep(200);}
const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
let id=0; const p=new Map(); const reqs=[];
ws.onmessage=(e)=>{const m=JSON.parse(e.data);
  if(m.id&&p.has(m.id)){const q=p.get(m.id);p.delete(m.id);m.error?q.reject(new Error(m.error.message)):q.resolve(m.result);}
  if(m.method==='Network.responseReceived') reqs.push({url:m.params.response.url,type:m.params.type,status:m.params.response.status});
};
const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;p.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method:m,params}));});
const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};

await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:base+'/'});
await sleep(8000);
const media = reqs.filter(r=>r.type==='Media');
console.log('首屏请求总数:', reqs.length);
console.log('视频请求:', media.length, media.map(m=>m.url.split('/').pop()).join(', ') || '（无）');
console.log('图片:', reqs.filter(r=>r.type==='Image').map(r=>r.url.split('/').pop()).join(', '));
console.log('判定：', media.length === 0 ? '✓ 首屏不下载视频' : '✗ 仍在下载视频');
ws.close(); b.kill(); process.exit(0);
