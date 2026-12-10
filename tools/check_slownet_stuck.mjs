/** 慢网 / 视频不可用时的「不卡死」验证 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2];
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

async function scenario(label, { kbps, blockVideo, port }) {
  const b = spawn(EDGE, ['--headless=new','--disable-gpu','--no-first-run','--hide-scrollbars','--autoplay-policy=no-user-gesture-required',
    `--user-data-dir=${process.env.TEMP}\\edge-slow-${port}-${Date.now()}`,`--remote-debugging-port=${port}`,'about:blank'], { stdio: 'ignore' });
  for (let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${port}/json/version`);if(r.ok)break;}catch{}await sleep(200);}
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  let id=0; const p=new Map();
  ws.onmessage=(e)=>{const m=JSON.parse(e.data); if(m.id&&p.has(m.id)){const q=p.get(m.id);p.delete(m.id);m.error?q.reject(new Error(m.error.message)):q.resolve(m.result);}};
  const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;p.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method:m,params}));});
  const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};

  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});
  await send('Network.emulateNetworkConditions',{offline:false,latency:300,downloadThroughput:Math.round(kbps*1024),uploadThroughput:Math.round(kbps*1024/2)});
  if (blockVideo) await send('Network.setBlockedURLs',{urls:['*.mp4']});

  const t0 = Date.now();
  await send('Page.navigate',{url:base+'/'});
  for (let i=0;i<60;i++){ if(await ev(`document.readyState==='complete'`)) break; await sleep(250); }
  const loaded = Date.now()-t0;

  await send('Page.bringToFront').catch(()=>{});
  const tClick = Date.now();
  await ev(`document.querySelector('a[data-path-id="preservation"]').click(); true`);

  let switched = null, cleared = null;
  for (let i=0;i<60;i++){
    const st = await ev(`(function(){return {path:document.body.dataset.path, cls:document.body.className,
      pe:getComputedStyle(document.querySelector('.card')).pointerEvents}})()`);
    if (!switched && st.path === 'preservation') switched = Date.now()-tClick;
    if (switched && !st.cls.includes('is-transitioning')) { cleared = Date.now()-tClick; break; }
    await sleep(200);
  }
  const final = await ev(`(function(){
    var c=document.querySelector('[data-char-img]'), cards=document.querySelectorAll('.card');
    var pe = cards.length ? getComputedStyle(cards[0]).pointerEvents : 'none';
    var tab = document.querySelector('.tabs__item');
    return {path:document.body.dataset.path, cls:document.body.className, charOp:getComputedStyle(c).opacity,
      cardPE: pe, tabPE: tab?getComputedStyle(tab).pointerEvents:'-', mask: getComputedStyle(document.getElementById('tv-mask')).opacity};
  })()`);
  console.log(`--- ${label} ---`);
  console.log('  页面加载完成:', loaded + 'ms');
  console.log('  换页耗时:', switched === null ? '未换页 ✗' : switched + 'ms');
  console.log('  过场态清除:', cleared === null ? '未清除 ✗' : cleared + 'ms');
  console.log('  终态:', JSON.stringify(final));
  console.log('  判定:', (switched !== null && cleared !== null && final.charOp === '1' && final.cardPE !== 'none' && !final.cls.includes('is-transitioning')) ? '✓ 不卡死' : '✗ 有问题');
  ws.close(); b.kill();
}

await scenario('慢网 60KB/s（≈480kbps）', { kbps: 60, blockVideo: false, port: 9490 });
await scenario('视频全部不可用（模拟素材站被墙）', { kbps: 200, blockVideo: true, port: 9491 });
process.exit(0);
