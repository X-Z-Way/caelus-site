/** T11 布局检查：四档宽度的重叠 / 溢出断言 + 截图 */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2];
const outDir = process.argv[3] ?? 'tools/_shots/T11';
await mkdir(outDir, { recursive: true });

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9400;
const b = spawn(EDGE, ['--headless=new','--disable-gpu','--hide-scrollbars','--no-first-run',
  `--user-data-dir=${process.env.TEMP}\\edge-t11`,`--remote-debugging-port=${PORT}`,'about:blank'], { stdio: 'ignore' });
for (let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)break;}catch{}await sleep(200);}
const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
let id=0; const p=new Map();
ws.onmessage=(e)=>{const m=JSON.parse(e.data); if(m.id&&p.has(m.id)){const q=p.get(m.id);p.delete(m.id);m.error?q.reject(new Error(m.error.message)):q.resolve(m.result);}};
const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;p.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method:m,params}));});
const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};
const shot=async(n)=>{const {data}=await send('Page.captureScreenshot',{format:'png'});await writeFile(path.join(outDir,n),Buffer.from(data,'base64'));};
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setFocusEmulationEnabled',{enabled:true}).catch(()=>{});

const sizes = [[1044,900],[1280,800],[1440,900],[1920,1080]];
for (const [w,h] of sizes) {
  await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:base+'/'});
  await sleep(2200);
  await send('Page.bringToFront').catch(()=>{});
  await shot(`layout-${w}x${h}.png`);

  const res = await ev(`(function(){
    var rect = function(e){var r=e.getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height}};
    var items = Array.prototype.map.call(document.querySelectorAll('a[data-path-id]'), function(a){return {id:a.dataset.pathId, ...rect(a)}});
    var chr = document.querySelector('.char'); var cr = rect(chr);
    var head = {l: cr.l + cr.w*0.34, r: cr.l + cr.w*0.66, t: cr.t, b: cr.t + cr.h*0.30};
    var inter = function(a,b){return a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b};
    var headHits = items.filter(function(it){return inter(it, head)}).map(function(i){return i.id});
    var pills = Array.prototype.map.call(document.querySelectorAll('.topbar .pill'), rect);
    var overflow = pills.filter(function(r){return r.r > innerWidth - 0.5}).length;
    var tag = document.querySelector('.pathtag'); var badge = document.querySelector('.starbadge--hero');
    var tagBadge = tag && badge && getComputedStyle(badge).display !== 'none' ? inter(rect(tag), rect(badge)) : false;
    var brand = document.querySelector('.pill--brand'); var first = items[0];
    var logoIcon = brand && first ? inter(rect(brand), first) : false;
    // 与切换器相交的可见文字叶子
    var leaves = Array.prototype.filter.call(document.querySelectorAll('body *'), function(el){
      if (el.closest('a[data-path-id]') || el.closest('.topbar') || el.closest('.panel')) return false;
      var hasText = Array.prototype.some.call(el.childNodes, function(n){return n.nodeType===3 && n.textContent.trim()});
      if (!hasText) return false;
      var st = getComputedStyle(el); if (st.display==='none' || st.visibility==='hidden' || +st.opacity===0) return false;
      return true;
    }).map(function(el){return {tag:el.className||el.tagName, ...rect(el)}});
    var textHits = [];
    items.forEach(function(it){ leaves.forEach(function(l){ if(inter(it,l)) textHits.push(it.id+'~'+l.tag); }); });
    return {headHits:headHits, pillOverflow:overflow, tagBadge:tagBadge, logoIcon:logoIcon, textHits:textHits.slice(0,6), height: innerHeight};
  })()`);
  console.log(`${w}x${h}`, JSON.stringify(res));
  console.log('  ASSERT', res.headHits.length===0 && res.pillOverflow===0 && !res.tagBadge && !res.logoIcon && res.textHits.length===0 ? 'PASS' : 'FAIL');
}
ws.close(); b.kill(); process.exit(0);
