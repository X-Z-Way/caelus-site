/** T5：功能验收（HTTP 状态 + 控制台 + 页签截图） */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2];
const outDir = process.argv[3] ?? 'tools/_shots/T5';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9340;
await mkdir(outDir, { recursive: true });

const urls = ['/', '/projects', '/blog', '/moments', '/about', '/search', '/rss.xml', '/sitemap.xml', '/robots.txt', '/search-index.json', '/blog/hello-world/', '/projects/caelus-site/'];
for (const u of urls) {
  const r = await fetch(base + u);
  console.log(r.ok ? 'OK ' : 'FAIL', r.status, u);
}

const b = spawn(EDGE, ['--headless=new','--disable-gpu','--hide-scrollbars','--no-first-run','--no-default-browser-check',
  `--user-data-dir=${process.env.TEMP}\\edge-t5`,`--remote-debugging-port=${PORT}`,'about:blank'], { stdio: 'ignore' });
for (let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok)break;}catch{}await sleep(200);}
const tgt = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tgt.webSocketDebuggerUrl);
await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
let id=0; const pend=new Map(); const errors=[];
ws.onmessage=(e)=>{const m=JSON.parse(e.data);
  if(m.id&&pend.has(m.id)){const p=pend.get(m.id);pend.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);}
  if(m.method==='Runtime.exceptionThrown') errors.push((m.params.exceptionDetails?.exception?.description||'').slice(0,160));
  if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error') errors.push(m.params.args.map(a=>a.value??a.description??'').join(' ').slice(0,160));
};
const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;pend.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method:m,params}));});
const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});

const pages = [
  { route: '/', id: 'destruction', tabs: ['overview','timeline','links'] },
  { route: '/projects', id: 'preservation', tabs: ['all','ongoing','archive'] },
  { route: '/blog', id: 'harmony', tabs: ['all','category','about'] },
  { route: '/moments', id: 'elation', tabs: ['feed','gallery','list'] },
  { route: '/about', id: 'remembrance', tabs: ['intro','contact','credits'] },
];

const shot = async (name) => {
  const { data } = await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(path.join(outDir,name),Buffer.from(data,'base64'));
};

for (const p of pages) {
  await send('Page.navigate',{url:base+p.route});
  await sleep(1300);
  for (const tab of p.tabs) {
    await ev(`(function(){var b=document.querySelector('[data-tab-key="${tab}"]');if(b&&b.tagName==='BUTTON')b.click();return true})()`);
    await sleep(320);
    await shot(`${p.id}-${tab}-1920.png`);
  }
}

// 博客详情 → 返回
await send('Page.navigate',{url:base+'/blog'});
await sleep(1200);
await ev(`document.querySelector('a[href="/blog/hello-world/"]').click(); true`);
await sleep(1400);
await shot('blog-detail-1920.png');
console.log('detail url', await ev(`location.pathname`));

// 分类筛选
await send('Page.navigate',{url:base+'/blog?category=技术'});
await sleep(1200);
await ev(`document.querySelector('[data-tab-key="category"]').click(); true`);
await sleep(300);
await shot('blog-filter-1920.png');
console.log('filter note', await ev(`(document.querySelector('[data-filter-note]')||{}).textContent`));

// 搜索
await send('Page.navigate',{url:base+'/search'});
await sleep(1200);
await ev(`(function(){var i=document.querySelector('[data-search-input]');i.value='渲染';i.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
await sleep(400);
await shot('search-1920.png');
console.log('search hits', await ev(`document.querySelectorAll('[data-search-results] .result').length`));

// 移动端：五页首屏
await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
for (const p of pages) {
  await send('Page.navigate',{url:base+p.route});
  await sleep(1200);
  await shot(`${p.id}-390.png`);
}

console.log('console errors:', errors.length, errors.slice(0,3).join(' | '));
ws.close(); b.kill(); process.exit(0);