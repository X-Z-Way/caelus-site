/** T23 补充自测：blog 插图回归、moments 同日重复、编辑台外观截图 */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2];
const outDir = process.argv[3] ?? 'tools/_shots/T23';
await mkdir(outDir, { recursive: true });

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9421;
const b = spawn(EDGE, ['--headless=new','--disable-gpu','--no-first-run','--hide-scrollbars',
  `--user-data-dir=${process.env.TEMP}\\edge-t23b-${Date.now()}`,`--remote-debugging-port=${PORT}`,'about:blank'], { stdio: 'ignore' });
for (let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)break;}catch{}await sleep(200);}
const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
let id=0; const p=new Map(); const errs=[];
ws.onmessage=(e)=>{const m=JSON.parse(e.data);
  if(m.id&&p.has(m.id)){const q=p.get(m.id);p.delete(m.id);m.error?q.reject(new Error(m.error.message)):q.resolve(m.result);}
  if(m.method==='Runtime.exceptionThrown')errs.push((m.params.exceptionDetails?.exception?.description||'').slice(0,160));};
const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;p.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method:m,params}));});
const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};
const shot=async(n)=>{const {data}=await send('Page.captureScreenshot',{format:'png'});await writeFile(path.join(outDir,n),Buffer.from(data,'base64'));};

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:base+'/admin'});
for (let i=0;i<40;i++){ if(await ev('!!document.querySelector("[data-type-btn]")')) break; await sleep(400); }

await ev(`(function(){
  window.__gh=[]; window.__forceConflict=false;
  window.fetch = async function(url, init){
    url=String(url); var method=(init&&init.method)||'GET';
    if(method==='GET'){
      if(/contents\\/src\\/content\\/[a-z]+\\?ref=/.test(url)) return new Response('[]',{status:200});
      return new Response('{}',{status:404});
    }
    var body=init&&init.body?JSON.parse(init.body):{};
    window.__gh.push({url:url,method:method,body:body});
    if(window.__forceConflict) return new Response('{"message":"already exists"}',{status:422});
    return new Response(JSON.stringify({content:{sha:'s'}}),{status:200});
  };
  localStorage.setItem('caelus.gh.token','ghp_test_only');
  return true;
})()`);
await sleep(400);

/* blog 插图回归 */
await ev(`document.querySelector('[data-new]').click(); true`);
await sleep(200);
const blogUp = await ev(`(async function(){
  document.querySelector('[data-f-title]').value='回归测试文章';
  var c=document.createElement('canvas'); c.width=20;c.height=20; c.getContext('2d').fillRect(0,0,20,20);
  var blob=await new Promise(function(r){c.toBlob(r,'image/png')});
  var file=new File([blob],'inline.png',{type:'image/png'});
  var inp=document.querySelector('[data-image-input]');
  var dt=new DataTransfer(); dt.items.add(file); inp.files=dt.files;
  inp.dispatchEvent(new Event('change',{bubbles:true}));
  await new Promise(function(r){setTimeout(r,1200)});
  var last=window.__gh.filter(function(x){return x.method==='PUT'}).pop();
  return {url:last&&last.url, body:(document.querySelector('[data-f-body]')||{}).value};
})()`);
console.log('blog image PUT:', blogUp.url);
console.log('blog body:', (blogUp.body||'').trim());
console.log('ASSERT blog 插图回归:', /public\/img\/blog\/回归测试文章|public\/img\/blog\//.test(blogUp.url||'') && /\(\/caelus-site\/img\/blog\//.test(blogUp.body||''));
await shot('t23-blog.png');

/* moments 同日冲突 */
await ev(`document.querySelector('[data-type-btn="moments"]').click(); true`);
await sleep(400);
await ev(`document.querySelector('[data-new]').click(); true`);
await sleep(200);
const dup = await ev(`(async function(){
  window.__forceConflict=true;
  document.querySelector('[data-f-date]').value='2026-12-08';
  document.querySelector('[data-f-text]').value='重复日期测试';
  document.querySelector('[data-save]').click();
  await new Promise(function(r){setTimeout(r,700)});
  return {msg:(document.querySelector('[data-editor-status]')||{}).textContent};
})()`);
console.log('moments conflict msg:', dup.msg);
console.log('ASSERT 冲突提示:', /已经有动态/.test(dup.msg||''));

/* 外观截图 */
await ev(`window.__forceConflict=false; document.querySelector('[data-cancel]').click(); true`);
await sleep(300);
await shot('t23-moments.png');
await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await sleep(400);
await shot('t23-mobile.png');

console.log('console errors:', errs.length, errs.slice(0,2).join(' | '));
ws.close(); b.kill(); process.exit(0);
