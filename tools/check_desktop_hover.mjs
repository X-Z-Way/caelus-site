/** 桌面：直接点 / 先悬停再点，过场是否播 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2];
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

async function run(label, hover, port) {
  const b = spawn(EDGE, ['--headless=new','--disable-gpu','--no-first-run','--hide-scrollbars','--autoplay-policy=no-user-gesture-required',
    `--user-data-dir=${process.env.TEMP}\\edge-d-${port}-${Date.now()}`,`--remote-debugging-port=${port}`,'about:blank'], { stdio: 'ignore' });
  for (let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${port}/json/version`);if(r.ok)break;}catch{}await sleep(200);}
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  let id=0; const p=new Map(); let media=0;
  ws.onmessage=(e)=>{const m=JSON.parse(e.data);
    if(m.id&&p.has(m.id)){const q=p.get(m.id);p.delete(m.id);m.error?q.reject(new Error(m.error.message)):q.resolve(m.result);}
    if(m.method==='Network.responseReceived' && m.params.type==='Media') media++;
  };
  const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;p.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method:m,params}));});
  const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};

  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:base+'/'});
  await sleep(3500);
  await send('Page.bringToFront').catch(()=>{});
  if (hover) {
    await ev(`(function(){var a=document.querySelector('a[data-path-id="preservation"]');a.dispatchEvent(new PointerEvent('pointerenter',{bubbles:true}));return true})()`);
    await sleep(2500);
  }
  await ev(`document.querySelector('a[data-path-id="preservation"]').click(); true`);
  let played = 0, switched = null;
  for (let i=0;i<30;i++){
    await sleep(200);
    const st = await ev(`(function(){var d=document.querySelector('[data-char-video="discard"]'),k=document.querySelector('[data-char-video="pickup"]');
      return {d:+d.currentTime.toFixed(2), k:+k.currentTime.toFixed(2), path:document.body.dataset.path, cls:document.body.className}})()`);
    if (st.d > 0.1 || st.k > 0.1) played = Math.max(played, st.d + st.k);
    if (!switched && st.path === 'preservation') switched = true;
    if (switched && !st.cls.includes('is-transitioning')) break;
  }
  const fin = await ev(`(function(){var c=document.querySelector('[data-char-img]');return {path:document.body.dataset.path, charOp:getComputedStyle(c).opacity, cls:document.body.className}})()`);
  console.log(`--- ${label} ---`);
  console.log('  视频播放秒数:', played.toFixed(2), ' 媒体请求:', media);
  console.log('  换页:', switched ? '✓' : '✗', ' 终态:', JSON.stringify(fin));
  console.log('  判定:', (played > 0.5 && switched && fin.charOp === '1' && !fin.cls.includes('is-transitioning')) ? '✓ 过场正常' : '✗ 异常');
  ws.close(); b.kill();
}

await run('直接点（不悬停）', false, 9496);
await run('先悬停 2.5 秒再点', true, 9497);
process.exit(0);
