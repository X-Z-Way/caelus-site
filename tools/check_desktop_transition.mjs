/** 验证：桌面点链接是否真的播「人物过场」（不是退化成蒙版） */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2];
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9470;

const b = spawn(EDGE, ['--headless=new','--disable-gpu','--no-first-run','--hide-scrollbars','--autoplay-policy=no-user-gesture-required',
  `--user-data-dir=${process.env.TEMP}\\edge-desk-${Date.now()}`,`--remote-debugging-port=${PORT}`,'about:blank'], { stdio: 'ignore' });
for (let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)break;}catch{}await sleep(200);}
const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
let id=0; const p=new Map(); const media=[];
ws.onmessage=(e)=>{const m=JSON.parse(e.data);
  if(m.id&&p.has(m.id)){const q=p.get(m.id);p.delete(m.id);m.error?q.reject(new Error(m.error.message)):q.resolve(m.result);}
  if(m.method==='Network.responseReceived' && m.params.type==='Media') media.push(m.params.response.url);
};
const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;p.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method:m,params}));});
const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};

await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:base+'/'});
await sleep(3500);
await send('Page.bringToFront').catch(()=>{});

const before = await ev(`(function(){var d=document.querySelector('[data-char-video="discard"]');return {preload:d.preload, ready:d.readyState, src:(d.getAttribute('src')||'').slice(-30)}})()`);
console.log('点击前:', JSON.stringify(before));

await ev(`document.querySelector('a[data-path-id="preservation"]').click(); true`);
const marks = [];
for (const ms of [300, 800, 1500, 2200, 3200, 5000]) {
  await sleep(ms - (marks.length ? marks[marks.length-1].t : 0));
  const st = await ev(`(function(){
    var d=document.querySelector('[data-char-video="discard"]'), p=document.querySelector('[data-char-video="pickup"]'), c=document.querySelector('[data-char-img]');
    return {cinema: document.querySelector('[data-char]').className.indexOf('is-cinema')>=0,
      dReady: d.readyState, dTime: +d.currentTime.toFixed(2), dOp: getComputedStyle(d).opacity,
      pReady: p.readyState, pTime: +p.currentTime.toFixed(2), pOp: getComputedStyle(p).opacity,
      charOp: getComputedStyle(c).opacity, path: document.body.dataset.path};
  })()`);
  marks.push({t: ms, ...st});
  console.log(ms + 'ms', JSON.stringify(st));
}
await sleep(6000);
const end = await ev(`(function(){var c=document.querySelector('[data-char-img]');return {path:document.body.dataset.path, charOp:getComputedStyle(c).opacity, cls:document.body.className}})()`);
console.log('结束:', JSON.stringify(end));
console.log('媒体请求:', media.length, media.map(u=>u.split('/').pop()).join(', '));
const played = marks.some(m => m.dTime > 0.1 || m.pTime > 0.1);
console.log('判定：人物过场', played ? '✓ 播了' : '✗ 没播（退化成蒙版）');
console.log('判定：终态', end.path === 'preservation' && end.charOp === '1' && !end.cls.includes('is-transitioning') ? '✓' : '✗');
ws.close(); b.kill(); process.exit(0);
