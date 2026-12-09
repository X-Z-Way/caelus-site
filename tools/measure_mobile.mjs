/** 手机端加载测量：移动仿真 + 限速，统计请求数、字节数、关键时间 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2];
const label = process.argv[3] ?? 'measure';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9450;

const b = spawn(EDGE, ['--headless=new','--disable-gpu','--no-first-run','--hide-scrollbars',
  `--user-data-dir=${process.env.TEMP}\\edge-m-${Date.now()}`,`--remote-debugging-port=${PORT}`,'about:blank'], { stdio: 'ignore' });
for (let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)break;}catch{}await sleep(200);}
const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});

let id=0; const p=new Map(); const reqs=new Map();
ws.onmessage=(e)=>{const m=JSON.parse(e.data);
  if(m.id&&p.has(m.id)){const q=p.get(m.id);p.delete(m.id);m.error?q.reject(new Error(m.error.message)):q.resolve(m.result);}
  if(m.method==='Network.responseReceived'){
    const r=m.params.response; const u=r.url;
    if(!/^(data|blob):/.test(u)) reqs.set(m.params.requestId,{url:u,type:m.params.type,status:r.status,mime:r.mimeType,bytes:0});
  }
  if(m.method==='Network.loadingFinished'){
    const rec=reqs.get(m.params.requestId); if(rec) rec.bytes=m.params.encodedDataLength;
  }
};
const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;p.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method:m,params}));});
const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};

await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:3,mobile:true});
await send('Emulation.setUserAgentOverride',{userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'});
// 手机 4G：下行 1.6 Mbps、往返 150ms
await send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:Math.round(1.6*1024*1024/8),uploadThroughput:Math.round(750*1024/8)});
await send('Page.addScriptToEvaluateOnNewDocument',{source:`
  window.__t = {};
  new PerformanceObserver(function(l){ for (var e of l.getEntries()) { if (e.name === 'largest-contentful-paint') window.__t.lcp = Math.round(e.startTime); } }).observe({type:'largest-contentful-paint', buffered:true});
  new PerformanceObserver(function(l){ for (var e of l.getEntries()) { if (e.name === 'first-contentful-paint') window.__t.fcp = Math.round(e.startTime); } }).observe({type:'paint', buffered:true});
`});

const t0 = Date.now();
await send('Page.navigate',{url:base+'/'});
await sleep(25000);
const perf = await ev(`(function(){
  var nav = performance.getEntriesByType('navigation')[0] || {};
  var res = performance.getEntriesByType('resource');
  var sum = 0; res.forEach(function(r){ sum += r.transferSize || 0 });
  return {
    domContentLoaded: Math.round(nav.domContentLoadedEventEnd || 0),
    loadEvent: Math.round(nav.loadEventEnd || 0),
    transferKB: Math.round(sum/1024),
    resources: res.length,
    fcp: window.__t.fcp || null,
    lcp: window.__t.lcp || null
  };
})()`);

const list = Array.from(reqs.values()).sort((a,b)=>b.bytes-a.bytes);
const total = list.reduce((n,r)=>n+(r.bytes||0),0);
const byType = {};
for (const r of list) { byType[r.type] = (byType[r.type]||0) + (r.bytes||0); }

console.log(`--- ${label} ---`);
console.log('页面指标:', JSON.stringify(perf));
console.log('请求数:', list.length, ' 总字节:', Math.round(total/1024) + 'KB');
console.log('按类型:', Object.entries(byType).map(([k,v])=>k+'='+Math.round(v/1024)+'KB').join('  '));
console.log('最重的 8 个请求:');
for (const r of list.slice(0,12)) {
  console.log('   ' + String(Math.round((r.bytes||0)/1024)).padStart(5) + 'KB  ' + r.type.padEnd(9) + r.url.replace(base,'').slice(0,90));
}
ws.close(); b.kill(); process.exit(0);
