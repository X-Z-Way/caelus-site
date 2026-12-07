/** T19 + T20 验收：文案 / 布局 / admin 页面行为（假令牌，不发真实请求） */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2];
const outDir = process.argv[3] ?? 'tools/_shots/T19';
await mkdir(outDir, { recursive: true });

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9410;
const b = spawn(EDGE, ['--headless=new','--disable-gpu','--hide-scrollbars','--no-first-run',
  `--user-data-dir=${process.env.TEMP}\\edge-t19`,`--remote-debugging-port=${PORT}`,'about:blank'], { stdio: 'ignore' });
for (let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)break;}catch{}await sleep(200);}
const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
let id=0; const p=new Map(); const errs=[];
ws.onmessage=(e)=>{const m=JSON.parse(e.data);
  if(m.id&&p.has(m.id)){const q=p.get(m.id);p.delete(m.id);m.error?q.reject(new Error(m.error.message)):q.resolve(m.result);}
  if(m.method==='Runtime.exceptionThrown')errs.push((m.params.exceptionDetails?.exception?.description||'').slice(0,160));
  if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errs.push(m.params.args.map(a=>a.value??'').join(' ').slice(0,160));};
const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;p.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method:m,params}));});
const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};
const shot=async(n)=>{const {data}=await send('Page.captureScreenshot',{format:'png'});await writeFile(path.join(outDir,n),Buffer.from(data,'base64'));};

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});
await send('Emulation.setFocusEmulationEnabled',{enabled:true}).catch(()=>{});

/* ---------- T19：首页文案 ---------- */
await send('Page.navigate',{url:base+'/'});
await sleep(2500);
await send('Page.bringToFront').catch(()=>{});
await shot('t19-home-1920.png');
const t19 = await ev(`(function(){
  var sw = Array.prototype.map.call(document.querySelectorAll('.switcher__zh'), function(e){return e.textContent.trim()});
  var aria = Array.prototype.map.call(document.querySelectorAll('a[data-path-id]'), function(e){return e.getAttribute('aria-label')});
  var nav = document.querySelector('.switcher') ? document.querySelector('.switcher').getAttribute('aria-label') : null;
  var pill = document.querySelector('.card__pathPill') ? document.querySelector('.card__pathPill').textContent.trim() : null;
  var meta = document.querySelector('.card__pathMeta') ? document.querySelector('.card__pathMeta').textContent.trim() : null;
  var tag = document.querySelector('.pathtag') ? document.querySelector('.pathtag').textContent.trim() : null;
  var label = document.querySelector('.card__label') ? document.querySelector('.card__label').textContent.trim() : null;
  var foot = !!document.querySelector('.card__foot');
  return {sw:sw, aria:aria, nav:nav, pill:pill, meta:meta, tag:tag, label:label, foot:foot};
})()`);
console.log('T19 switcher:', JSON.stringify(t19.sw));
console.log('T19 aria/nav:', JSON.stringify(t19.aria), t19.nav);
console.log('T19 card:', t19.pill, '|', t19.meta, '|', t19.label, '| foot=', t19.foot);
console.log('T19 pathtag:', t19.tag);
console.log('ASSERT T19:', JSON.stringify(t19.sw)===JSON.stringify(['首页','作品集','博客','兴趣','关于']) && t19.nav==='页面切换' && t19.tag==='PAGE / HOME' && t19.meta==='HOME' && t19.foot===false && t19.label==='PAGE INFO');

/* ---------- T20：admin ---------- */
await send('Page.navigate',{url:base+'/admin'});
await sleep(2000);
await shot('t20-admin-1920.png');
const meta = await ev(`(function(){var m=document.querySelector('meta[name="robots"]');return {robots:m?m.content:null, token:!!document.querySelector('[data-token-input]'), nav:!!document.querySelector('.switcher')}})()`);
console.log('T20 admin meta:', JSON.stringify(meta));
console.log('ASSERT noindex:', meta.robots === 'noindex, nofollow');

// 假令牌 → 触发 401 → 应提示并清除令牌
const fake = await ev(`(async function(){
  var realFetch=window.fetch;
  window.fetch=async function(){ return new Response('{"message":"Bad credentials"}',{status:401,headers:{'Content-Type':'application/json'}}); };
  var input=document.querySelector('[data-token-input]'); input.value='ghp_fake_token_for_test';
  document.querySelector('[data-token-save]').click();
  await new Promise(function(r){setTimeout(r,1800)});
  var list=document.querySelector('[data-post-list]');
  var realFetch2=realFetch; window.fetch=realFetch2;
  return {status:(document.querySelector('[data-auth-status]')||{}).textContent, list:list?list.textContent.trim().slice(0,80):null, stored:localStorage.getItem('caelus.gh.token')};
})()`);
console.log('T20 fake token:', JSON.stringify(fake));
console.log('ASSERT 401 处理:', fake.stored === null);

// 上传图片：stub fetch，验证 URL 与插入的 markdown 带 base
const up = await ev(`(async function(){
  localStorage.setItem('caelus.gh.token','ghp_fake');
  var seen=[];
  var realFetch=window.fetch;
  window.fetch=async function(url, init){
    seen.push({url:String(url), method:(init&&init.method)||'GET'});
    return new Response(JSON.stringify({content:{sha:'deadbeef'}}), {status:200, headers:{'Content-Type':'application/json'}});
  };
  var c=document.createElement('canvas'); c.width=40; c.height=40;
  var ctx=c.getContext('2d'); ctx.fillStyle='#f00'; ctx.fillRect(0,0,40,40);
  var blob=await new Promise(function(r){c.toBlob(r,'image/png')});
  var file=new File([blob],'shot.png',{type:'image/png'});
  var inp=document.querySelector('[data-image-input]');
  var dt=new DataTransfer(); dt.items.add(file); inp.files=dt.files;
  inp.dispatchEvent(new Event('change',{bubbles:true}));
  await new Promise(function(r){setTimeout(r,1500)});
  window.fetch=realFetch;
  localStorage.removeItem('caelus.gh.token');
  return {seen:seen, body:(document.querySelector('[data-f-body]')||{}).value, status:(document.querySelector('[data-image-status]')||{}).textContent};
})()`);
console.log('T20 upload:', JSON.stringify(up.seen), '| status=', up.status);
console.log('T20 inserted:', (up.body||'').trim());
console.log('ASSERT 图片路径带 base:', /!\[[^\]]*\]\(\/caelus-site\/img\/blog\//.test(up.body||'') && /contents\/public\/img\/blog\//.test((up.seen[0]||{}).url||''));

console.log('console errors:', errs.length, errs.slice(0,3).join(' | '));
ws.close(); b.kill(); process.exit(0);
