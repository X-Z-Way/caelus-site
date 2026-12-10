import { EMBLEMS } from '../lib/emblems';
import { PATHS, charPath } from '../data/paths';
import { asset } from '../lib/asset';

/// <reference types="astro/client" />

type Star = { x: number; y: number; r: number; p: number; s: number };

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- 粒子层 ---------- */
function initStars() {
  const canvas = document.getElementById('bg-stars') as HTMLCanvasElement | null;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let stars: Star[] = [];
  let w = 0;
  let h = 0;
  let raf = 0;
  let px = 0;
  let py = 0;
  let tx = 0;
  let ty = 0;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  const build = () => {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.min(80, Math.round((w * h) / 26000));
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.6 + Math.random() * 1.5,
      p: Math.random() * Math.PI * 2,
      s: 0.4 + Math.random() * 1.2,
    }));
  };

  const accent = () =>
    getComputedStyle(document.body).getPropertyValue('--accent').trim() || '#FFD60A';

  const draw = (t: number) => {
    ctx.clearRect(0, 0, w, h);
    const color = accent();
    px += (tx - px) * 0.06;
    py += (ty - py) * 0.06;
    ctx.save();
    ctx.translate(px, py);
    for (const s of stars) {
      const tw = reduced() ? 0.75 : 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 0.0012 * s.s + s.p));
      ctx.globalAlpha = tw * 0.9;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    raf = requestAnimationFrame(draw);
  };

  build();
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(draw);

  window.addEventListener('resize', () => {
    build();
  });

  window.addEventListener('pointermove', (e) => {
    if (reduced()) return;
    const nx = (e.clientX / window.innerWidth - 0.5) * 12;
    const ny = (e.clientY / window.innerHeight - 0.5) * 12;
    tx = Math.max(-6, Math.min(6, nx));
    ty = Math.max(-6, Math.min(6, ny));
  });
}

/* ---------- 页签滑动 ---------- */
function initTabs() {
  document.querySelectorAll<HTMLElement>('[data-tabs]').forEach((tabs) => {
    const thumb = tabs.querySelector<HTMLElement>('.tabs__thumb');
    const items = Array.from(tabs.querySelectorAll<HTMLElement>('[data-tab-index]'));
    if (!thumb || !items.length) return;

    const move = (i: number) => {
      const item = items[i];
      if (!item) return;
      thumb.style.width = `${item.offsetWidth}px`;
      thumb.style.transform = `translateX(${item.offsetLeft}px) translateY(-50%) skewX(-12deg)`;
    };

    const setActive = (i: number) => {
      items.forEach((el, idx) => el.classList.toggle('is-active', idx === i));
      move(i);
    };

    items.forEach((item, i) => {
      item.addEventListener('click', () => setActive(i));
    });

    requestAnimationFrame(() => move(Number(tabs.style.getPropertyValue('--tab-active')) || 0));
    window.addEventListener('resize', () => {
      const i = items.findIndex((el) => el.classList.contains('is-active'));
      move(Math.max(0, i));
    });
  });
}

/* ---------- 页面主题同步（切页后把新页面写回 <html>） ---------- */
function syncPath() {
  const body = document.body;
  const id = body.dataset.path;
  if (id) document.documentElement.dataset.path = id;

  const stage = document.getElementById('stage');
  const word = document.querySelector<HTMLElement>('[data-word]');
  const path = body.dataset.pathEn;
  if (stage && id) stage.dataset.path = id;
  if (word && path) word.textContent = path;

  const emblem = document.querySelector<HTMLElement>('[data-bg-emblem]');
  if (emblem && id) {
    const svg = EMBLEMS[id];
    if (svg && emblem.innerHTML.trim() === '') emblem.innerHTML = svg;
    else if (svg && emblem.dataset.path !== id) emblem.innerHTML = svg;
    emblem.dataset.path = id;
  }
}

/* ---------- 老式电视机：套壳 + 雪花屏 + 轻微故障 ---------- */
function glitchOnce(card: HTMLElement) {
  if (reduced()) return;
  card.classList.add('is-glitch');
  window.setTimeout(() => card.classList.remove('is-glitch'), 260);
}

function startSnow(canvas: HTMLCanvasElement, card: HTMLElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const img = ctx.createImageData(w, h);
  const data = img.data;
  let raf = 0;
  let last = 0;

  // 每 6–10 秒抖一下，模拟信号轻微不稳
  const tick = window.setInterval(() => {
    if (!card.isConnected) {
      clearInterval(tick);
      return;
    }
    glitchOnce(card);
  }, 6400 + Math.random() * 3600);

  const draw = (t: number) => {
    if (!canvas.isConnected) {
      cancelAnimationFrame(raf);
      clearInterval(tick);
      return;
    }
    raf = requestAnimationFrame(draw);
    if (reduced() || t - last < 84) return; // 约 12fps，肉眼够用且省性能
    last = t;
    for (let i = 0; i < data.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  };
  raf = requestAnimationFrame(draw);
}

function initTV() {
  // 移动端保持原来的底部面板，不套电视外壳
  if (!window.matchMedia('(min-width: 768px)').matches) return;
  const curId = document.body.dataset.path ?? '';
  const ch = Math.max(1, PATHS.findIndex((p) => p.id === curId) + 1);

  document.querySelectorAll<HTMLElement>('.card').forEach((card) => {
    if (card.dataset.tv === '1') return;
    card.dataset.tv = '1';

    const screen = document.createElement('div');
    screen.className = 'tv__screen';
    while (card.firstChild) screen.appendChild(card.firstChild);
    card.appendChild(screen);

    const snow = document.createElement('canvas');
    snow.className = 'tv__snow';
    snow.width = 320;
    snow.height = 180;
    snow.setAttribute('aria-hidden', 'true');

    const glass = document.createElement('div');
    glass.className = 'tv__glass';
    glass.setAttribute('aria-hidden', 'true');

    const panel = document.createElement('div');
    panel.className = 'tv__panel';
    panel.setAttribute('aria-hidden', 'true');
    panel.innerHTML =
      '<span class="tv__led"></span>' +
      '<span class="tv__ch">CH 0' + ch + '</span>' +
      '<span class="tv__grille"></span><span class="tv__mini"></span><span class="tv__mini"></span>';

    card.append(snow, glass, panel);
    startSnow(snow, card);
    glitchOnce(card); // 换台进场抖一下
  });
}

/* ---------- 编辑台入口：只有本机浏览器存过令牌才显示 ---------- */
function initAdminEntry() {
  let has = false;
  try {
    has = !!localStorage.getItem('caelus.gh.token');
  } catch {
    has = false;
  }
  document.querySelectorAll<HTMLElement>('[data-adm-entry]').forEach((el) => {
    el.classList.toggle('is-on', has);
  });
}

document.addEventListener('astro:page-load', () => {
  syncPath();
  initTabs();
  initStars();
  initTV();
  initAdminEntry();
});
/* ---------- 页签面板切换 ---------- */
function initPanels() {
  document.querySelectorAll<HTMLElement>('[data-tabs]').forEach((tabs) => {
    const scope = tabs.closest('.panel') ?? document;
    const panels = Array.from(scope.querySelectorAll<HTMLElement>('[data-panel]'));
    if (!panels.length) return;

    const items = Array.from(tabs.querySelectorAll<HTMLElement>('[data-tab-key]'));
    const thumb = tabs.querySelector<HTMLElement>('.tabs__thumb');

    const move = (i: number) => {
      const item = items[i];
      if (!thumb || !item) return;
      thumb.style.width = `${item.offsetWidth}px`;
      thumb.style.transform = `translateX(${item.offsetLeft}px) translateY(-50%) skewX(-12deg)`;
    };

    const show = (key: string, i: number) => {
      panels.forEach((p) => {
        p.hidden = p.dataset.panel !== key;
      });
      items.forEach((el, idx) => {
        el.classList.toggle('is-active', idx === i);
        if (el instanceof HTMLButtonElement) el.setAttribute('aria-selected', String(idx === i));
      });
      move(i);
      tabs.dataset.activeKey = key;
    };

    const startIdx = Number(tabs.style.getPropertyValue('--tab-active')) || 0;
    show(items[startIdx]?.dataset.tabKey ?? '', startIdx);

    items.forEach((el, i) => {
      el.addEventListener('click', (e) => {
        if (el.tagName === 'A') return; // 链接交给浏览器
        e.preventDefault();
        show(el.dataset.tabKey ?? '', i);
      });
    });

    window.addEventListener('resize', () => {
      const i = items.findIndex((el) => el.classList.contains('is-active'));
      move(Math.max(0, i));
    });

    // 从详情页返回时按 hash 定位页签
    const hash = location.hash.replace('#', '');
    if (hash) {
      const i = items.findIndex((el) => el.dataset.tabKey === hash);
      if (i >= 0) show(items[i].dataset.tabKey ?? '', i);
    }
  });
}

/* ---------- 分类/标签筛选（URL 参数） ---------- */
function initFilters() {
  const lists = document.querySelectorAll<HTMLElement>('[data-filter-list]');
  if (!lists.length) return;
  const params = new URLSearchParams(location.search);
  const cat = params.get('category');
  const tag = params.get('tag');
  if (!cat && !tag) return;

  lists.forEach((list) => {
    const items = Array.from(list.querySelectorAll<HTMLElement>('[data-item]'));
    let shown = 0;
    items.forEach((el) => {
      const okCat = !cat || el.dataset.category === cat;
      const okTag = !tag || (el.dataset.tags ?? '').split(',').includes(tag);
      const show = okCat && okTag;
      el.hidden = !show;
      if (show) shown++;
    });
    const note = list.parentElement?.querySelector<HTMLElement>('[data-filter-note]');
    if (note) {
      note.hidden = false;
      note.textContent = `${cat ? `分类「${cat}」` : ''}${cat && tag ? ' · ' : ''}${tag ? `标签「${tag}」` : ''}：${shown} 条 · `;
    }
  });
}

/* ---------- 站内搜索 ---------- */
async function initSearch() {
  const input = document.querySelector<HTMLInputElement>('[data-search-input]');
  const out = document.querySelector<HTMLElement>('[data-search-results]');
  if (!input || !out) return;

  type Doc = { title: string; summary: string; tags: string[]; url: string; kind: string };
  let docs: Doc[] = [];
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}search-index.json`);
    docs = await res.json();
  } catch {
    out.innerHTML = '<p class="muted">索引加载失败</p>';
    return;
  }

  const render = (q: string) => {
    const key = q.trim().toLowerCase();
    const hit = key
      ? docs.filter((d) =>
          (d.title + d.summary + d.tags.join(' ')).toLowerCase().includes(key)
        )
      : docs;
    if (!hit.length) {
      out.innerHTML = '<p class="muted">没有匹配结果</p>';
      return;
    }
    out.innerHTML = hit
      .map(
        (d) => `<a class="result" href="${d.url}">
          <span class="result__kind">${d.kind}</span>
          <span class="result__title">${d.title}</span>
          <span class="result__sum">${d.summary}</span>
          ${d.tags.length ? `<span class="result__tags">${d.tags.map((t) => `#${t}`).join(' ')}</span>` : ''}
        </a>`
      )
      .join('');
  };

  render(new URLSearchParams(location.search).get('q') ?? '');
  input.addEventListener('input', () => render(input.value));
}

document.addEventListener('astro:page-load', () => {
  initPanels();
  initFilters();
  initSearch();
});

/* ---------- 预取其余页面的角色/道具图（最多 2 并发，失败静默） ---------- */
let prefetched = false;

function prefetchOthers(currentId: string) {
  // 网速慢（<3Mbps）或开了省流量：不预取别的页面的立绘。
  // 4 张图约 900KB，慢网下会把当前页自己的素材挤到队列后面，看起来就是「一直转圈」。
  const conn = (navigator as Navigator & { connection?: { downlink?: number; saveData?: boolean } }).connection;
  if (conn?.saveData) return;
  if (typeof conn?.downlink === 'number' && conn.downlink > 0 && conn.downlink < 3) return;
  const queue = PATHS.filter((p) => p.id !== currentId).map((p) => asset(charPath(p)));

  let active = 0;
  let idx = 0;

  const next = () => {
    while (active < 2 && idx < queue.length) {
      const src = queue[idx++];
      active++;
      const img = new Image();
      const done = () => { active--; next(); };
      img.onload = done;
      img.onerror = done;
      img.src = src;
    }
  };

  next();
}

function schedulePrefetch() {
  if (prefetched) return;
  prefetched = true;
  const id = document.body.dataset.path ?? 'destruction';
  const run = () => prefetchOthers(id);
  if ('requestIdleCallback' in window) {
    (window as unknown as { requestIdleCallback: (cb: () => void, o?: { timeout: number }) => void })
      .requestIdleCallback(run, { timeout: 3000 });
  } else {
    setTimeout(run, 800);
  }
}

document.addEventListener('astro:page-load', schedulePrefetch);
