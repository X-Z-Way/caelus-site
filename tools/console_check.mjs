import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
const base = process.argv[2];
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9334;
const b = spawn(EDGE, ['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',`--user-data-dir=${process.env.TEMP}\\edge-console-profile`,`--remote-debugging-port=${PORT}`,'about:blank'], { stdio: 'ignore' });
async function wait(){for(let i=0;i<60;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)return r.json();}catch{}await sleep(250);}throw new Error('no devtools');}
await wait();
const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
let id=0; const pend=new Map(); const logs=[];
ws.onmessage=(e)=>{const m=JSON.parse(e.data);
  if(m.id&&pend.has(m.id)){const p=pend.get(m.id);pend.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);}
  if(m.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(m.params.type))logs.push(`[console.${m.params.type}] `+m.params.args.map(a=>a.value??a.description??'').join(' ').slice(0,200));
  if(m.method==='Runtime.exceptionThrown')logs.push('[exception] '+(m.params.exceptionDetails?.exception?.description??'').slice(0,300));
  if(m.method==='Log.entryAdded'&&['error','warning'].includes(m.params.entry.level))logs.push(`[log.${m.params.entry.level}] `+m.params.entry.text.slice(0,200));
};
const send=(method,params={})=>new Promise((resolve,reject)=>{const i=++id;pend.set(i,{resolve,reject});ws.send(JSON.stringify({id:i,method,params}));});
await send('Page.enable');await send('Runtime.enable');await send('Log.enable');
for(const route of ['/','/projects','/blog','/moments','/about']){
  logs.length=0;
  await send('Page.navigate',{url:base+route});
  await sleep(1600);
  console.log(route, logs.length?('问题 '+logs.length+' 条'):'干净', logs.slice(0,3).join(' | '));
}
ws.close(); b.kill(); process.exit(0);