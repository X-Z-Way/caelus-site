/** 验证：手机点链接只播蒙版（不下载视频），桌面仍走视频过场 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2];
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

async function run(label, mobile, throttled = true) {
  const PORT = mobile ? 9460 : 9461;
  const b = spawn(EDGE, ['--headless=new','--disable-gpu','--no-first-run','--hide-scrollbars','--autoplay-policy=no-user-gesture-required',
    `--user-data-dir=${process.env.TEMP}\\edge-nav-${PORT}-${Date.now()}`,`--remote-debugging-port=${PORT}`,'about:blank'], { stdio: 'ignore' });
  for (let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)break;}catch{}await sleep(200);}
  const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  let id=0; const p=new Map(); const reqs=new Map();
  ws.onmessage=(e)=>{const m=JSON.parse(e.data);
    if(m.id&&p.has(m.id)){const q=p.get(m.id);p.delete(m.id);m.error?q.reject(new Error(m.error.message)):q.resolve(m.result);}
    if(m.method==='Network.responseReceived'){const r=m.params.response; if(!/^(data|blob):/.test(r.url)) reqs.set(m.params.requestId,{url:r.url,type:m.params.type,bytes:0});}
    if(m.method==='Network.loadingFinished'){const rec=reqs.get(m.params.requestId); if(rec) rec.bytes=m.params.encodedDataLength;}
  };
  const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;p.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method:m,params}));});
  const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};

  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', mobile
    ? {width:390,height:844,deviceScaleFactor:3,mobile:true}
    : {width:1920,height:1080,deviceScaleFactor:1,mobile:false});
  if (mobile) await send('Emulation.setUserAgentOverride',{userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'});
  if (throttled) await send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:Math.round(1.6*1024*1024/8),uploadThroughput:Math.round(750*1024/8)});
  else await send('Network.emulateNetworkConditions',{offline:false,latency:20,downloadThroughput:Math.round(20*1024*1024/8),uploadThroughput:Math.round(10*1024*1024/8)});

  await send('Page.navigate',{url:base+'/'});
  await sleep(4000);
  await send('Page.bringToFront').catch(()=>{});
  const before = Array.from(reqs.values()).length;
  await ev(`document.querySelector('a[data-path-id="preservation"]').click(); true`);
  await sleep(7000);
  const after = Array.from(reqs.values());
  const media = after.filter((r)=>r.type==='Media').reduce((n,r)=>n+(r.bytes||0),0);
  const img = after.filter((r)=>r.type==='Image').reduce((n,r)=>n+(r.bytes||0),0);
  const path = await ev('location.pathname');
  console.log(`--- ${label} ---`);
  console.log('  跳转后路径:', path);
  console.log('  视频字节:', Math.round(media/1024) + 'KB', ' 图片字节:', Math.round(img/1024) + 'KB');
  console.log('  新增请求:', after.length - before);
  ws.close(); b.kill();
  return { media, img, path };
}

const m = await run('手机（390×844，1.6Mbps）', true);
const d = await run('桌面（1920×1080，20Mbps）', false, false);
console.log('--- 判定 ---');
console.log('手机不下载视频:', m.media === 0 ? '✓' : '✗（' + Math.round(m.media/1024) + 'KB）');
console.log('桌面仍走视频:', d.media > 1000000 ? '✓' : '✗（' + Math.round(d.media/1024) + 'KB）');
process.exit(0);
