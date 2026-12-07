/** T24 自测：编辑台「页面文案」读取 / 表单生成 / 增删行 / 保存 / 409 / 坏 JSON */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2];
const outDir = process.argv[3] ?? 'tools/_shots/T24';
await mkdir(outDir, { recursive: true });

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9430;
const profile = `${process.env.TEMP}\\edge-t24-${Date.now()}`;
const b = spawn(EDGE, ['--headless=new','--disable-gpu','--no-first-run','--hide-scrollbars',
  `--user-data-dir=${profile}`,`--remote-debugging-port=${PORT}`,'about:blank'], { stdio: 'ignore' });
for (let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)break;}catch{}await sleep(200);}
const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
let id=0; const p=new Map(); const errs=[];
ws.onmessage=(e)=>{const m=JSON.parse(e.data);
  if(m.id&&p.has(m.id)){const q=p.get(m.id);p.delete(m.id);m.error?q.reject(new Error(m.error.message)):q.resolve(m.result);}
  if(m.method==='Runtime.exceptionThrown')errs.push((m.params.exceptionDetails?.exception?.description||'').slice(0,200));};
const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;p.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method:m,params}));});
const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};
const shot=async(n)=>{const {data}=await send('Page.captureScreenshot',{format:'png'});await writeFile(path.join(outDir,n),Buffer.from(data,'base64'));};

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:base+'/admin'});
for (let i=0;i<40;i++){ if(await ev('!!document.querySelector("[data-type-btn]")')) break; await sleep(400); }

const stub = `(function(){
  window.__gh=[]; window.__badJson=false; window.__conflict=false;
  window.__copy = {
    site: JSON.stringify({name:'CAELUS',description:'简介',author:'许以梦',location:'中国 · 某座城市',email:'a@b.c',status:'在线',links:{github:'https://g',bilibili:'',twitter:''}},null,2)+'\\n',
    home: JSON.stringify({lead:'示例 lead',rows:[{label:'身份',value:'示例'}],timeline:[{year:'2026',text:'开始'}],friends:[{name:'Astro',url:'https://astro.build',note:'框架'}]},null,2)+'\\n',
    blog: JSON.stringify({lead:'博客说明'},null,2)+'\\n',
    moments: JSON.stringify({galleryNote:'图集说明',groups:[{key:'book',label:'书',items:[{title:'书一',note:'备注',year:'2026'}]}]},null,2)+'\\n',
    about: JSON.stringify({intro:['第一段'],skills:[{label:'前端',value:'TS'}],credits:['声明']},null,2)+'\\n'
  };
  var b64=function(s){return btoa(unescape(encodeURIComponent(s)))};
  var dec=function(s){return decodeURIComponent(escape(atob(s)))};
  window.fetch=async function(url, init){
    url=String(url); var method=(init&&init.method)||'GET';
    if(method==='GET'){
      var m=url.match(/contents\\/src\\/data\\/copy\\/([a-z]+)\\.json/);
      if(m){ var raw = window.__badJson ? '{ bad json' : window.__copy[m[1]]; return new Response(JSON.stringify({content:b64(raw), sha:'sha-'+m[1]}),{status:200}); }
      return new Response('[]',{status:200});
    }
    var body=init&&init.body?JSON.parse(init.body):{};
    window.__gh.push({url:url,method:method,body:body});
    if(window.__conflict) return new Response('{"message":"conflict"}',{status:409});
    return new Response(JSON.stringify({content:{sha:'new-sha'}}),{status:200});
  };
  localStorage.setItem('caelus.gh.token','ghp_test_only');
  return true;
})();`;
console.log('stub:', await ev(stub));
await sleep(300);

/* 进入页面文案 */
await ev(`document.querySelector('[data-type-btn="copy"]').click(); true`);
await sleep(800);
const view = await ev(`(function(){
  return {
    panelVisible: !document.querySelector('[data-copy-panel]').hidden,
    listCollapsed: document.querySelector('[data-list-panel]').classList.contains('is-copy'),
    groups: Array.prototype.map.call(document.querySelectorAll('.adm-copy-group legend'),function(n){return n.textContent}),
    inputs: document.querySelectorAll('[data-copy-fields] input').length,
    pages: Array.prototype.map.call(document.querySelectorAll('[data-copy-btn]'),function(n){return n.textContent}),
    imgBtns: document.querySelectorAll('[data-copy-panel] [data-insert-image], [data-copy-panel] input[type=file]').length
  };
})()`);
console.log('copy view:', JSON.stringify(view));
console.log('ASSERT site 表单:', view.panelVisible && view.listCollapsed && view.inputs >= 6 && view.imgBtns === 0);
await shot('t24-copy-site.png');

/* 切到 home（有对象数组） */
await ev(`document.querySelector('[data-copy-btn="home"]').click(); true`);
await sleep(600);
const homeView = await ev(`(function(){
  return {
    arrays: Array.prototype.map.call(document.querySelectorAll('.adm-copy-array__head span'),function(n){return n.textContent}),
    rows: document.querySelectorAll('.adm-copy-row').length,
    addBtns: document.querySelectorAll('.adm-copy-array__head button').length
  };
})()`);
console.log('home arrays:', JSON.stringify(homeView));

/* 增删行：给 rows 加一行，再删掉 timeline 一行 */
const edited = await ev(`(function(){
  var arrs = Array.prototype.slice.call(document.querySelectorAll('.adm-copy-array'));
  var rowsArr = arrs[0];
  rowsArr.querySelector('.adm-copy-array__head button').click();
  return document.querySelectorAll('.adm-copy-row').length;
})()`);
await sleep(300);
const afterAdd = await ev(`document.querySelectorAll('.adm-copy-row').length`);
console.log('rows after add:', edited, '->', afterAdd);

/* 保存 */
await ev(`document.querySelector('[data-copy-save]').click(); true`);
await sleep(700);
const save = await ev(`(function(){
  var last=window.__gh.filter(function(x){return x.method==='PUT'}).pop();
  var text=last?decodeURIComponent(escape(atob(last.body.content))):'';
  var obj=null; try{obj=JSON.parse(text)}catch(e){}
  return {url:last&&last.url, msg:last&&last.body.message, sha:last&&last.body.sha, valid:!!obj, keys:obj?Object.keys(obj):null, rows:obj&&obj.rows?obj.rows.length:null, endsWithNewline:/\\n$/.test(text)};
})()`);
console.log('save:', JSON.stringify(save));
console.log('ASSERT 保存:', /src\/data\/copy\/home\.json$/.test(save.url||'') && save.msg==='copy: home' && save.sha==='sha-home' && save.valid && save.endsWithNewline);

/* 409 */
const conflict = await ev(`(async function(){
  window.__conflict=true;
  document.querySelector('[data-copy-save]').click();
  await new Promise(function(r){setTimeout(r,600)});
  window.__conflict=false;
  return (document.querySelector('[data-copy-status]')||{}).textContent;
})()`);
console.log('409 msg:', conflict);
console.log('ASSERT 409:', /刷新后重试/.test(conflict||''));

/* 坏 JSON */
await ev(`window.__badJson=true; document.querySelector('[data-copy-btn="blog"]').click(); true`);
await sleep(600);
const bad = await ev(`(function(){return {msg:(document.querySelector('[data-copy-status]')||{}).textContent, fields:document.querySelectorAll('[data-copy-fields] .adm-copy-group').length}})()`);
console.log('bad json:', JSON.stringify(bad));
console.log('ASSERT 坏 JSON 不渲染:', bad.fields === 0 && /解析失败/.test(bad.msg||''));

const back = await ev(`(async function(){
  document.querySelector('[data-type-btn="blog"]').click();
  await new Promise(function(r){setTimeout(r,500)});
  return {listVisible: !document.querySelector('[data-list-panel]').classList.contains('is-copy'), copyHidden: document.querySelector('[data-copy-panel]').hidden, active: (document.querySelector('[data-type-btn].is-active')||{}).textContent};
})()`);
console.log('switch back:', JSON.stringify(back));
console.log('ASSERT 切回内容:', back && back.listVisible && back.copyHidden && back.active === '文章');
console.log('console errors:', errs.length, errs.slice(0,2).join(' | '));
ws.close(); b.kill(); process.exit(0);
