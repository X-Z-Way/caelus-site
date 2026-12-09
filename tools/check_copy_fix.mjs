/** 验证「页面文案 · 兴趣」的嵌套数组可编辑 + 图集上传（stub fetch，不发真实请求） */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2];
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9440;
const profile = `${process.env.TEMP}\\edge-copy-${Date.now()}`;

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

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:base+'/admin'});
for (let i=0;i<40;i++){ if(await ev('!!document.querySelector("[data-type-btn]")')) break; await sleep(400); }

const momentsJson = JSON.stringify({
  galleryNote: '测试说明',
  gallery: [],
  groups: [
    { key: 'book', label: '书', items: [
      { title: '示例 · 一本书', note: '替换成你在读的书', year: '2026' },
      { title: '示例 · 另一本书', note: '一句话感受', year: '2025' }
    ]},
    { key: 'film', label: '影', items: [{ title: '示例 · 一部电影', note: '一句话影评', year: '2026' }] }
  ]
}, null, 2) + '\n';

await ev(`(function(){
  window.__gh=[]; window.__pickers=[];
  var origClick = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function(){ if(this.type==='file'){ window.__pickers.push(this); return; } return origClick.call(this); };
  window.__copy = ${JSON.stringify(momentsJson)};
  var b64=function(s){return btoa(unescape(encodeURIComponent(s)))};
  window.fetch = async function(url, init){
    url = String(url); var method = (init && init.method) || 'GET';
    if (method === 'GET') {
      if (/contents\\/src\\/data\\/copy\\/moments\\.json/.test(url)) {
        return new Response(JSON.stringify({content: b64(window.__copy), sha: 'sha-moments'}), {status:200});
      }
      return new Response('{}', {status:404});
    }
    var body = init && init.body ? JSON.parse(init.body) : {};
    window.__gh.push({url: url, method: method, body: body});
    return new Response(JSON.stringify({content:{sha:'new-sha'}}), {status:200});
  };
  localStorage.setItem('caelus.gh.token','stub-token');
  return true;
})()`);
await sleep(300);

await ev(`document.querySelector('[data-type-btn="copy"]').click(); true`);
await sleep(500);
await ev(`document.querySelector('[data-copy-btn="moments"]').click(); true`);
await sleep(900);

const view = await ev(`(function(){
  var bad = Array.prototype.filter.call(document.querySelectorAll('[data-copy-fields] input'), function(i){ return /object Object/.test(i.value) }).length;
  return {
    groups: document.querySelectorAll('[data-copy-fields] > .adm-copy-group > .adm-copy-array').length,
    arrays: document.querySelectorAll('[data-copy-fields] .adm-copy-array').length,
    rows: document.querySelectorAll('[data-copy-fields] .adm-copy-row').length,
    badInputs: bad,
    galleryUploadBtn: Array.prototype.some.call(document.querySelectorAll('[data-copy-fields] button'), function(b){return b.textContent === '上传图片'})
  };
})()`);
console.log('view:', JSON.stringify(view));
console.log('ASSERT 无 [object Object]:', view.badInputs === 0);

/* 改第一本书的标题 + 给 book 加一条 */
const edit = await ev(`(function(){
  // 外层第一条（book）里的嵌套 items 数组：取它的第一行里的 title 输入框
  var nested = document.querySelectorAll('[data-copy-fields] .adm-copy-row .adm-copy-array');
  var firstItemRow = nested[0].querySelector('.adm-copy-row');
  var titleInput = firstItemRow.querySelector('input');
  titleInput.value = '改过的书';
  titleInput.dispatchEvent(new Event('input', {bubbles:true}));
  // 第一个数组（groups）里第一条（book）的 items 数组：找嵌套的「添加一行」
  var nested = document.querySelectorAll('[data-copy-fields] .adm-copy-row .adm-copy-array__head button');
  nested[0].click();
  return {nestedButtons: nested.length};
})()`);
console.log('edit:', JSON.stringify(edit));
await sleep(400);

const afterAdd = await ev(`(function(){
  var rows = document.querySelectorAll('[data-copy-fields] .adm-copy-row');
  return {rows: rows.length};
})()`);
console.log('rows after add:', JSON.stringify(afterAdd));

/* 保存 */
await ev(`document.querySelector('[data-copy-save]').click(); true`);
await sleep(900);
const save = await ev(`(function(){
  var last = window.__gh.filter(function(x){return x.method==='PUT'}).pop();
  var text = last ? new TextDecoder().decode(Uint8Array.from(atob(last.body.content), function(c){return c.charCodeAt(0)})) : '';
  var obj = null; try { obj = JSON.parse(text) } catch(e) {}
  return {
    url: last && last.url, sha: last && last.body.sha, msg: last && last.body.message,
    valid: !!obj,
    firstTitle: obj && obj.groups && obj.groups[0].items[0] && obj.groups[0].items[0].title,
    firstKey: obj && obj.groups && obj.groups[0].key,
    bookItems: obj && obj.groups && obj.groups[0].items ? obj.groups[0].items.length : null,
    isArray: obj && Array.isArray(obj.groups[0].items),
    hasGallery: obj ? Array.isArray(obj.gallery) : false
  };
})()`);
console.log('save:', JSON.stringify(save));
console.log('ASSERT 保存结构正确:', save.valid && save.isArray && save.firstTitle === '改过的书' && save.bookItems === 3 && save.sha === 'sha-moments');

/* 图集上传（走 stub） */
const up = await ev(`(async function(){
  var btns = Array.prototype.filter.call(document.querySelectorAll('[data-copy-fields] button'), function(b){return b.textContent === '上传图片'});
  btns[0].click();
  await new Promise(function(r){setTimeout(r,200)});
  var picker = window.__pickers[window.__pickers.length-1];
  if(!picker) return {error:'没拿到 file input'};
  var c = document.createElement('canvas'); c.width=32; c.height=32; c.getContext('2d').fillRect(0,0,32,32);
  var blob = await new Promise(function(r){c.toBlob(r,'image/png')});
  var file = new File([blob], 'photo.png', {type:'image/png'});
  var dt = new DataTransfer(); dt.items.add(file); picker.files = dt.files;
  picker.dispatchEvent(new Event('change', {bubbles:true}));
  await new Promise(function(r){setTimeout(r,1500)});
  var put = window.__gh.filter(function(x){return x.method==='PUT'}).pop();
  return {putUrl: put && put.url, status: (document.querySelector('[data-copy-status]')||{}).textContent};
})()`);
console.log('upload:', JSON.stringify(up));

await ev(`document.querySelector('[data-copy-save]').click(); true`);
await sleep(900);
const save2 = await ev(`(function(){
  var put = window.__gh.filter(function(x){return x.method==='PUT'}).pop();
  var text = new TextDecoder().decode(Uint8Array.from(atob(put.body.content), function(c){return c.charCodeAt(0)}));
  var obj = JSON.parse(text);
  return {gallery: obj.gallery, count: obj.gallery.length};
})()`);
console.log('save2:', JSON.stringify(save2));
console.log('ASSERT 图集写入:', Array.isArray(save2.gallery) && save2.gallery.length === 1 && save2.gallery[0].src.includes('/caelus-site/img/gallery/'));
console.log('console errors:', errs.length, errs.slice(0,2).join(' | '));
ws.close(); b.kill(); process.exit(0);
