/** T23 自测：三套内容的字段显隐 / filename / frontmatter / 图片目录（全程 stub fetch，不发真实请求） */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2];
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9420;
const b = spawn(EDGE, ['--headless=new','--disable-gpu','--no-first-run','--hide-scrollbars',
  `--user-data-dir=${process.env.TEMP}\\edge-t23`,`--remote-debugging-port=${PORT}`,'about:blank'], { stdio: 'ignore' });
for (let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)break;}catch{}await sleep(200);}
const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
let id=0; const p=new Map(); const errs=[];
ws.onmessage=(e)=>{const m=JSON.parse(e.data);
  if(m.id&&p.has(m.id)){const q=p.get(m.id);p.delete(m.id);m.error?q.reject(new Error(m.error.message)):q.resolve(m.result);}
  if(m.method==='Runtime.exceptionThrown')errs.push((m.params.exceptionDetails?.exception?.description||'').slice(0,200));
  if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errs.push(m.params.args.map(a=>a.value??'').join(' ').slice(0,200));};
const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;p.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method:m,params}));});
const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:base+'/admin'});
for (let i=0;i<40;i++){ if(await ev('!!document.querySelector("[data-type-btn]")')) break; await sleep(400); }

const install = `(function(){
  window.__gh = [];
  window.__files = {
    'src/content/blog/hello-world.md': '---\\ntitle: 旧文章\\ndate: 2026-12-01\\ncategory: 记录\\ntags: [Astro]\\nsummary: 摘要\\ndraft: false\\n---\\n\\n正文',
    'src/content/projects/caelus-site.md': '---\\ntitle: 旧项目\\nsummary: 简介\\ntags: [Astro]\\nstatus: ongoing\\narchived: false\\nlink: "https://x.test"\\ndate: 2026-12-01\\n---\\n\\n正文',
    'src/content/moments/2026-11-30.md': '---\\ndate: 2026-11-30\\ntext: 旧动态内容示例\\n---\\n'
  };
  var b64 = function(s){ return btoa(unescape(encodeURIComponent(s))); };
  window.fetch = async function(url, init){
    url = String(url);
    var method = (init && init.method) || 'GET';
    if (method === 'GET') {
      if (/contents\\/src\\/content\\/[a-z]+\\?ref=/.test(url)) {
        var dir = url.split('/contents/')[1].split('?')[0];
        var names = Object.keys(window.__files).filter(function(k){return k.indexOf(dir + '/') === 0}).map(function(k){return k.split('/').pop()});
        return new Response(JSON.stringify(names.map(function(n){return {name:n, sha:'sha-'+n, type:'file'}})), {status:200});
      }
      var file = decodeURIComponent(url.split('/contents/')[1].split('?')[0]);
      if (window.__files[file]) return new Response(JSON.stringify({content: b64(window.__files[file]), sha:'sha-'+file.split('/').pop()}), {status:200});
      return new Response('{}', {status:404});
    }
    var body = init && init.body ? JSON.parse(init.body) : {};
    window.__gh.push({url:url, method:method, body:body});
    var target = decodeURIComponent(url.split('/contents/')[1].split('?')[0]);
    if (method === 'PUT') {
      window.__files[target] = atob(body.content || '');
      return new Response(JSON.stringify({content:{sha:'new-sha'}}), {status:200});
    }
    return new Response('{}', {status:200});
  };
  localStorage.setItem('caelus.gh.token','ghp_test_only');
  return true;
})();`;

console.log('install stub:', await ev(install));

const state = () => ev(`(function(){
  var vis = function(sel){ var n=document.querySelector(sel); if(!n) return null; var box=n.closest('[data-for]'); return (!box || !box.hidden); };
  return {
    typeActive: (document.querySelector('.adm-type.is-active')||{}).textContent,
    titleVisible: vis('[data-f-title]'),
    categoryVisible: vis('[data-f-category]'),
    tagsVisible: vis('[data-f-tags]'),
    summaryVisible: vis('[data-f-summary]'),
    statusVisible: vis('[data-f-status]'),
    linkVisible: vis('[data-f-link]'),
    draftVisible: vis('[data-f-draft]'),
    textVisible: vis('[data-f-text]'),
    imageVisible: vis('[data-f-image]'),
    bodyVisible: vis('[data-f-body]'),
    token: localStorage.getItem('caelus.gh.token')
  };
})()`);

async function switchType(k, after) {
  await ev(`document.querySelector('[data-type-btn="${k}"]').click(); true`);
  await sleep(after ?? 700);
}

/* ---------- blog ---------- */
await ev(`document.querySelector('[data-refresh]').click(); true`);
await sleep(800);
if (errs.length) console.log('early errors:', errs.slice(0, 2).join(' | '));
console.log('gh calls:', await ev('window.__gh.length'));
const listBlog = await ev(`Array.prototype.map.call(document.querySelectorAll('.adm-item__title'),function(n){return n.textContent.trim()})`);
console.log('blog list:', JSON.stringify(listBlog), '| fields:', JSON.stringify(await state()));

/* ---------- projects ---------- */
await switchType('projects');
const stP = await state();
console.log('active after switch:', stP.typeActive, '| errors:', errs.slice(0, 2).join(' | '));
console.log('projects fields:', JSON.stringify(stP));
console.log('ASSERT projects 显隐:', stP.titleVisible && !stP.categoryVisible && stP.statusVisible && stP.linkVisible && !stP.draftVisible && stP.bodyVisible);

await ev(`document.querySelector('[data-new]').click(); true`);
await sleep(300);
await ev(`(function(){
  document.querySelector('[data-f-title]').value='新项目示例';
  document.querySelector('[data-f-date]').value='2026-12-07';
  document.querySelector('[data-f-summary]').value='项目摘要';
  document.querySelector('[data-f-tags]').value='Astro, CSS';
  document.querySelector('[data-f-status]').value='done';
  document.querySelector('[data-f-archived]').checked=true;
  document.querySelector('[data-f-link]').value='https://demo.test';
  document.querySelector('[data-f-repo]').value='';
  document.querySelector('[data-f-body]').value='项目正文。';
  document.querySelector('[data-save]').click();
  return true;
})()`);
await sleep(900);
const putP = await ev(`(function(){var g=window.__gh.filter(function(x){return x.method==='PUT'});var last=g[g.length-1];return {url:last&&last.url, msg:last&&last.body.message, text:last?new TextDecoder().decode(Uint8Array.from(atob(last.body.content),function(c){return c.charCodeAt(0)})):''}})()`);
console.log('projects PUT:', putP.url);
console.log('projects file:\n' + putP.text);

/* ---------- moments ---------- */
await switchType('moments');
const stM = await state();
console.log('moments fields:', JSON.stringify(stM));
console.log('ASSERT moments 显隐:', !stM.titleVisible && stM.textVisible && stM.imageVisible && !stM.bodyVisible && !stM.tagsVisible && !stM.draftVisible);

await ev(`document.querySelector('[data-new]').click(); true`);
await sleep(300);
await ev(`(function(){
  document.querySelector('[data-f-date]').value='2026-12-08';
  document.querySelector('[data-f-text]').value='今天试了新的编辑台。';
  document.querySelector('[data-save]').click();
  return true;
})()`);
await sleep(900);
const putM = await ev(`(function(){var g=window.__gh.filter(function(x){return x.method==='PUT'});var last=g[g.length-1];return {url:last&&last.url, msg:last&&last.body.message, text:last?new TextDecoder().decode(Uint8Array.from(atob(last.body.content),function(c){return c.charCodeAt(0)})):''}})()`);
console.log('moments PUT:', putM.url);
console.log('moments file:\n' + putM.text);
console.log('ASSERT moments 文件名/frontmatter:', /2026-12-08\.md$/.test(putM.url||'') && !/title:/.test(putM.text) && !/image:/.test(putM.text));

/* ---------- moments 插图 ---------- */
const up = await ev(`(async function(){
  document.querySelector('[data-insert-image-moment]').click();
  var c=document.createElement('canvas'); c.width=30;c.height=30; c.getContext('2d').fillRect(0,0,30,30);
  var blob=await new Promise(function(r){c.toBlob(r,'image/png')});
  var file=new File([blob],'pic.png',{type:'image/png'});
  var inp=document.querySelector('[data-image-input]');
  var dt=new DataTransfer(); dt.items.add(file); inp.files=dt.files;
  inp.dispatchEvent(new Event('change',{bubbles:true}));
  await new Promise(function(r){setTimeout(r,1200)});
  var last=window.__gh.filter(function(x){return x.method==='PUT'}).pop();
  return {imgUrl:last&&last.url, value:(document.querySelector('[data-f-image]')||{}).value, token:localStorage.getItem('caelus.gh.token')};
})()`);
console.log('moments image:', JSON.stringify(up));
console.log('ASSERT 图片目录/带 base/令牌保留:', /public\/img\/moments\/2026-12-08\//.test(up.imgUrl||'') && /^\/caelus-site\/img\/moments\/2026-12-08\//.test(up.value||'') && up.token==='ghp_test_only');

/* ---------- 切回 blog 并删除 ---------- */
await switchType('blog');
const back = await state();
console.log('back to blog:', back.typeActive, 'token:', back.token);
await ev(`document.querySelector('.adm-item__btn').click(); true`);
await sleep(700);
await ev(`(function(){var d=document.querySelector('[data-delete]'); if(d&&!d.hidden){ window.confirm=function(){return true}; d.click(); } return true})()`);
await sleep(900);
const del = await ev(`(function(){var g=window.__gh.filter(function(x){return x.method==='DELETE'});var last=g[g.length-1];return {url:last&&last.url, msg:last&&last.body.message}})()`);
console.log('DELETE:', JSON.stringify(del));

console.log('console errors:', errs.length, errs.slice(0,3).join(' | '));
ws.close(); b.kill(); process.exit(0);
