/** T4 过场关键帧截取（CDP） */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2] ?? 'http://127.0.0.1:4321';
const outDir = process.argv[3] ?? 'tools/_shots/T4';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9336;
await mkdir(outDir, { recursive: true });

const b = spawn(EDGE, ['--headless=new','--disable-gpu','--hide-scrollbars','--no-first-run','--no-default-browser-check',
  `--user-data-dir=${process.env.TEMP}\\edge-t4-profile`,`--remote-debugging-port=${PORT}`,'about:blank'], { stdio: 'ignore' });

async function waitVer(){for(let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)return r.json();}catch{}await sleep(200);}throw new Error('devtools timeout');}
const ver = await waitVer();
const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
let id=0; const pend=new Map(); const errors=[];
ws.onmessage=(e)=>{const m=JSON.parse(e.data);
  if(m.id&&pend.has(m.id)){const p=pend.get(m.id);pend.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);}
  if(m.method==='Runtime.exceptionThrown') errors.push((m.params.exceptionDetails?.exception?.description||'').slice(0,300));
  if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error') errors.push(m.params.args.map(a=>a.value??a.description??'').join(' ').slice(0,200));
};
const send=(method,params={})=>new Promise((resolve,reject)=>{const i=++id;pend.set(i,{resolve,reject});ws.send(JSON.stringify({id:i,method,params}));});

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});

const shot = async (name) => {
  const { data } = await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(path.join(outDir, name), Buffer.from(data,'base64'));
  console.log('shot', name);
};
const evaluate = async (expr) => {
  const r = await send('Runtime.evaluate',{expression:expr, awaitPromise:true, returnByValue:true});
  return r.result?.value;
};

// 主页 → 存护：关键帧
await send('Page.navigate',{url:base+'/'});
await sleep(1800);
const t0 = Date.now();
await evaluate(`document.querySelector('a[data-path-id="preservation"]').click(); true`);
for (const ms of [150, 500, 900, 1150, 1400]) {
  const wait = ms - (Date.now() - t0);
  if (wait > 0) await sleep(wait);
  await shot(`t${ms}.png`);
}
await sleep(600);

// 其余命途两两切换：各取 900ms 与稳定态
const seq = [['harmony','/blog'],['elation','/moments'],['remembrance','/about'],['destruction','/']];
for (const [target, route] of seq) {
  await evaluate(`document.querySelector('a[data-path-id="${target}"]').click(); true`);
  await sleep(900);
  await shot(`switch-${target}-900.png`);
  await sleep(900);
  await shot(`final-${target}.png`);
  const prop = await evaluate(`(function(){var i=document.querySelector('#stage [data-weapon]');return i?{src:i.getAttribute('src'),opacity:getComputedStyle(i).opacity}:null})()`);
  const pathId = await evaluate(`document.body.dataset.path`);
  console.log('state', target, 'body.dataset.path=', pathId, 'weapon=', JSON.stringify(prop));
}

console.log('console errors:', errors.length, errors.slice(0,3).join(' | '));
ws.close(); b.kill(); process.exit(0);