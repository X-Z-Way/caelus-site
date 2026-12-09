/**
 * 过场（T8 + T9 修复 + T10 背景过渡）
 *
 * 顺序：点击 → 装饰退场 / 丢弃段播放（页面不动）→ loop：换页 + 背景色 500ms 交叉淡入
 *      + 拾取段 500ms 淡入（丢弃段保持到拾取段到 1 再关掉）→ tail：淡回立绘
 */
import { navigate } from 'astro:transitions/client';
import gsap from 'gsap';
import { CustomEase } from 'gsap/CustomEase';
import { PATHS } from '../data/paths';
import { isSaving } from '../lib/net';

type Target = { id: string; route: string; handX: number; handY: number };

const RATE = 1;
const FADE_IN = 0.08;
/** 视频与背景色共用的交叉淡入时长 */
const XFADE = 0.5;
const READY_CAP = 2400;

gsap.registerPlugin(CustomEase);
const EASE = CustomEase.create('zzzSnap', 'M0,0 C0.16,0 0.08,1 1,1');

/** 装饰层：退场方向（进场时反向回到自然值） */
const DECO_MOVES: Array<{ sel: string; vars: gsap.TweenVars }> = [
  { sel: '.bg-word', vars: { yPercent: 12 } },
  { sel: '.bg-emblem', vars: { scale: 0.86 } },
];

let busy = false;
let pending: Target | null = null;
/** 排队中的轻过场路由（同页跳转） */
let pendingLight: string | null = null;
let tl: gsap.core.Timeline | null = null;

const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- 换台蒙版：老电视关机 → 亮线 → 开机 ---------- */
function maskParts(rootSel = '#tv-mask', cls = 'tv-mask') {
  const root = document.querySelector<HTMLElement>(rootSel);
  return {
    top: root?.querySelector<HTMLElement>(`.${cls}__half--top`) ?? null,
    bottom: root?.querySelector<HTMLElement>(`.${cls}__half--bottom`) ?? null,
    line: root?.querySelector<HTMLElement>(`.${cls}__line`) ?? null,
  };
}

/** 收尾蒙版：只盖住角色身后这块屏幕，不遮挡全屏 */
const charMaskParts = () => maskParts('[data-char-mask]', 'char__mask');

/** 关机：上下合拢成一条亮线，亮线再收缩成点。全程约 0.38 秒 */
function maskClose(coverOnly = false, parts = maskParts()): Promise<void> {
  const { top, bottom, line } = parts;
  if (!top || !bottom || !line) return Promise.resolve();
  gsap.killTweensOf([top, bottom, line]);
  // y 必须清零：CSS 里的 translateY(-101%) 会被 gsap 读成像素位移，和 yPercent 叠加
  gsap.set(top, { y: 0, yPercent: -101 });
  gsap.set(bottom, { y: 0, yPercent: 101 });
  return new Promise((resolve) => {
    const t = gsap
      .timeline({ onComplete: () => resolve() })
      .to([top, bottom], { yPercent: 0, duration: 0.18, ease: 'power2.in' }, 0)
      .to(line, { opacity: 1, scaleX: 1, duration: 0.1, ease: 'power1.out' }, 0.12)
      .to(line, { scaleX: 0, duration: 0.16, ease: 'power2.in' }, 0.22);
    // 排队过场只要屏幕被盖住就能换页
    if (coverOnly) t.call(() => resolve(), undefined, 0.2);
  });
}

/** 开机：亮点展开成亮线，上下拉开 */
function maskOpen(instant = false, parts = maskParts()) {
  const { top, bottom, line } = parts;
  if (!top || !bottom || !line) return;
  gsap.killTweensOf([top, bottom, line]);
  if (instant) {
    gsap.set(top, { y: 0, yPercent: -101 });
    gsap.set(bottom, { y: 0, yPercent: 101 });
    gsap.set(line, { opacity: 0, scaleX: 0 });
    return;
  }
  gsap
    .timeline()
    .to(line, { opacity: 1, scaleX: 1, duration: 0.12, ease: 'power2.out' }, 0)
    .to([top, bottom], { yPercent: (i: number) => (i === 0 ? -101 : 101), duration: 0.26, ease: 'power2.out' }, 0.1)
    .to(line, { opacity: 0, duration: 0.12, ease: 'none' }, 0.3);
}

function els() {
  const stage = document.getElementById('stage');
  const char = stage?.querySelector<HTMLElement>('[data-char]') ?? null;
  const charImg = stage?.querySelector<HTMLImageElement>('[data-char-img]') ?? null;
  const discard = document.querySelector<HTMLVideoElement>('[data-char-video="discard"]');
  const pickup = document.querySelector<HTMLVideoElement>('[data-char-video="pickup"]');
  const base = document.querySelector<HTMLElement>('.bg-base');
  const next = document.querySelector<HTMLElement>('.bg-base--next');
  return { stage, char, charImg, discard, pickup, base, next };
}

function decoEls() {
  return DECO_MOVES.map((m) => ({
    el: document.querySelector<HTMLElement>(m.sel),
    vars: m.vars,
    opacity: parseFloat(getComputedStyle(document.querySelector(m.sel) ?? document.body).opacity) || 0,
  })).filter((d) => d.el) as Array<{ el: HTMLElement; vars: gsap.TweenVars; opacity: number }>;
}

/** 切换时旧界面退场：电视向右平移出去，页签下沉出界面 */
function exitUI() {
  const card = document.querySelector<HTMLElement>('.card');
  const tabs = document.querySelector<HTMLElement>('.tabs, .backbar');
  if (card) {
    // cardIn 用了 fill-mode: both，动画结束后仍会盖住内联 transform，必须先关掉
    card.classList.add('is-dropped');
    gsap.to(card, { xPercent: 140, duration: 0.55, ease: 'power2.in', overwrite: true });
  }
  if (tabs) gsap.to(tabs, { yPercent: 220, duration: 0.5, ease: 'power2.in', overwrite: true });
}

/** 新界面入场：电视从上方掉下来，页签随后上浮 */
function enterUI() {
  const card = document.querySelector<HTMLElement>('.card');
  const tabs = document.querySelector<HTMLElement>('.tabs, .backbar');
  if (card) {
    // 走 GSAP 入场后不再播放 CSS 的 cardIn，否则收尾移除 is-entering 时会重播一次
    card.classList.add('is-dropped');
    gsap.fromTo(
      card,
      { yPercent: -150 },
      { yPercent: 0, duration: 0.75, ease: 'bounce.out', overwrite: true, clearProps: 'transform' }
    );
  }
  if (tabs) {
    gsap.fromTo(
      tabs,
      { yPercent: 220 },
      { yPercent: 0, duration: 0.55, delay: 0.4, ease: 'back.out(1.6)', overwrite: true, clearProps: 'transform' }
    );
  }
}

function assetUrl(path: string) {
  const raw = (import.meta.env.PUBLIC_ASSET_BASE ?? '').toString().trim().replace(/\/+$/, '');
  const clean = path.replace(/^\/+/, '');
  if (raw) return `${raw}/${clean}`;
  const base = (import.meta.env.BASE_URL ?? '/').toString();
  const b = base.endsWith('/') ? base : base + '/';
  return b + clean;
}

function clearDecorations() {
  gsap.set(DECO_MOVES.map((m) => m.sel), { clearProps: 'transform,opacity' });
}

function clearBases() {
  const { base, next } = els();
  if (base) {
    base.style.removeProperty('--bg-from');
    base.style.removeProperty('--bg-to');
    base.style.transition = '';
  }
  if (next) {
    next.style.removeProperty('--bg-from');
    next.style.removeProperty('--bg-to');
    next.style.opacity = '0';
  }
}

function resetVisualState() {
  const { charImg, discard, pickup } = els();
  if (charImg) charImg.style.opacity = '1';
  for (const v of [discard, pickup]) {
    if (!v) continue;
    v.style.opacity = '0';
    v.classList.remove('is-on');
    try {
      v.pause();
    } catch {
      /* 忽略 */
    }
  }
  clearDecorations();
  clearBases();
  maskOpen(true);
  maskOpen(true, charMaskParts());
  document.body.classList.remove('is-transitioning');
  document.body.classList.remove('is-entering');
  document.querySelector('[data-char]')?.classList.remove('is-cinema', 'is-pending', 'is-missing');
}

function hardNav(route: string) {
  resetVisualState();
  window.location.href = route;
}

async function ensureVideo(v: HTMLVideoElement, src: string, cap = READY_CAP): Promise<boolean> {
  // 标记里写的是 preload="none"（首屏不下载视频）；真要播的时候必须先切回 auto，
  // 否则 load() 不会缓冲，canplay 永远不触发，桌面端就会一路退化成「只合蒙版」。
  if (v.preload !== 'auto') v.preload = 'auto';
  if (v.getAttribute('src') !== src) {
    v.setAttribute('src', src);
  }
  try {
    v.load();
  } catch {
    /* 忽略 */
  }
  if (v.readyState >= 2) return true;
  return new Promise<boolean>((resolve) => {
    const done = (ok: boolean) => {
      clearTimeout(timer);
      v.removeEventListener('canplay', okHandler);
      v.removeEventListener('loadeddata', okHandler);
      v.removeEventListener('error', errHandler);
      resolve(ok);
    };
    const okHandler = () => done(true);
    const errHandler = () => done(false);
    const timer = setTimeout(() => done(false), cap);
    v.addEventListener('canplay', okHandler, { once: true });
    v.addEventListener('loadeddata', okHandler, { once: true });
    v.addEventListener('error', errHandler, { once: true });
  });
}

function playClip(v: HTMLVideoElement, from = 0) {
  try {
    v.currentTime = from;
    v.playbackRate = RATE;
    v.muted = true;
    v.play().catch(() => undefined);
  } catch {
    /* 忽略 */
  }
}

/** 把视频定位到末帧（丢弃片段末帧 = 丢掉道具后的中性姿势），返回是否成功 */
function seekToEnd(v: HTMLVideoElement): Promise<boolean> {
  return new Promise((resolve) => {
    const dur = v.duration;
    if (!isFinite(dur) || dur <= 0) {
      resolve(false);
      return;
    }
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      v.removeEventListener('seeked', onSeeked);
      clearTimeout(timer);
      resolve(ok);
    };
    const onSeeked = () => finish(true);
    const timer = setTimeout(() => finish(false), 400);
    v.addEventListener('seeked', onSeeked, { once: true });
    try {
      v.currentTime = Math.max(0, dur - 0.08);
    } catch {
      finish(false);
    }
  });
}

/** 导航串行化：连续点击时 Astro 会中止同时发起的第二次导航，这里排队依次执行 */
let navQueue: Promise<void> = Promise.resolve();

function startNavigate(target: Target, light = false): Promise<void> {
  const doNav = async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const loaded = new Promise<void>((res) => {
          document.addEventListener('astro:page-load', () => res(), { once: true });
        });
        await navigate(target.route);
        await Promise.race([loaded, new Promise((r) => setTimeout(r, 1200))]);
        return;
      } catch {
        // 被 Astro 中止（通常是有导航在途）：等一下再试一次
        await new Promise((r) => setTimeout(r, 150));
      }
    }
    throw new Error('导航失败');
  };
  // 前一次导航失败也要继续排下一次
  const chained = navQueue.then(doNav, doNav);
  navQueue = chained.then(
    () => undefined,
    () => undefined
  );
  return chained.then(() => {
    const { stage } = els();
    if (stage) stage.dataset.path = target.id;
    // R4：Astro 换页会重写 body 的 class，这里补回过场类
    // 轻过场没有深色屏幕，不加 is-transitioning（它会把墙面上的文字临时换成浅色）
    if (!light) document.body.classList.add('is-transitioning');
    document.body.classList.add('is-entering');
    enterUI();
    // 进场动画最长约 520ms；留足时间再摘掉这个类，避免被收尾提前掐掉
    window.setTimeout(() => document.body.classList.remove('is-entering'), 800);
  });
}

/** 换立绘：src + alt + 预热解码（正常过场与 reduced-motion 共用） */
function swapChar(target: Target) {
  const { charImg } = els();
  if (!charImg) return;
  charImg.src = assetUrl(`/assets/paths/${target.id}/char.webp`);
  // 换了页面主题，srcset 也要跟着换，否则手机会继续用旧主题的小图
  charImg.srcset = [
    `${assetUrl(`/assets/paths/${target.id}/char-800.webp`)} 800w`,
    `${assetUrl(`/assets/paths/${target.id}/char-1200.webp`)} 1200w`,
    `${assetUrl(`/assets/paths/${target.id}/char.webp`)} 1600w`,
  ].join(', ');
  // 舞台层是 aria-hidden 的装饰，alt 留空
  charImg.alt = '';
  charImg.decode().catch(() => undefined);
}

/** T10 钩子：背景色 + 装饰进场都挂在这里 */
function onLoopPoint() {
  /* 目前由时间线内的补间完成，保留空实现给后续扩展 */
}

async function runVideo(target: Target, opts: { skipDrop?: boolean }): Promise<void> {
  const { char, charImg, discard, pickup, base, next } = els();
  if (!char || !charImg || !discard || !pickup) throw new Error('stage/video 缺失');

  const curId = document.body.dataset.path ?? 'destruction';
  const discardSrc = assetUrl(`/assets/paths/${curId}/discard.mp4`);
  const pickupSrc = assetUrl(`/assets/paths/${target.id}/pickup.mp4`);
  const newDiscardSrc = assetUrl(`/assets/paths/${target.id}/discard.mp4`);
  const targetPath = PATHS.find((p) => p.id === target.id);

  document.body.classList.add('is-transitioning');
  char.classList.add('is-cinema');
  // 旧界面立刻退场（排队过场时上一轮已经退过，跳过避免打架）
  if (!opts.skipDrop) exitUI();

  // 丢弃段必须先就绪（它决定动作能否立刻开播）；拾取段不阻塞开播，循环点前准备好即可
  const okDiscard = opts.skipDrop ? true : await ensureVideo(discard, discardSrc);
  if (!okDiscard && !opts.skipDrop) {
    // 视频没缓冲好：不整页刷新（整页刷新会让目标页丢掉进场动画），退化成「只合蒙版换页」
    char.classList.remove('is-cinema');
    await maskClose(true);
    await startNavigate(target);
    swapChar(target);
    // 等新立绘就位再拉开蒙版（最多 1.2s）
    await new Promise<void>((res) => {
      if (charImg.complete && charImg.naturalWidth > 0) {
        res();
        return;
      }
      const timer = setTimeout(res, 1200);
      const done = () => {
        clearTimeout(timer);
        res();
      };
      charImg.addEventListener('load', done, { once: true });
      charImg.addEventListener('error', done, { once: true });
    });
    clearBases();
    clearDecorations();
    maskOpen();
    document.body.classList.remove('is-transitioning');
    // 顺手把目标页要用的两段视频预热起来，下一次过场就能播动作
    ensureVideo(pickup, pickupSrc).catch(() => undefined);
    ensureVideo(discard, newDiscardSrc).catch(() => undefined);
    return;
  }
  const pickupReady = ensureVideo(pickup, pickupSrc);

  // 快速连点跳过丢弃段：把丢弃段定位到末帧（中性姿势）再当拾取段的底。
  // 不定位的话它会停在第 0 帧（当前页面的结束姿势），旧姿势会短暂露出来。
  let showDiscard = true;
  if (opts.skipDrop) {
    const ok = await ensureVideo(discard, discardSrc);
    showDiscard = ok && (await seekToEnd(discard));
  }

  const dDur = Math.max(0.3, (Number.isFinite(discard.duration) ? discard.duration : 1.45) / RATE);
  const pDur = Math.max(0.3, (Number.isFinite(pickup.duration) ? pickup.duration : 1.5) / RATE);
  const loopAt = opts.skipDrop ? 0 : FADE_IN + dDur;
  // 换台蒙版盖住循环点的换页；拾取段等蒙版拉开后再播，整段动作都看得见
  const maskCloseAt = opts.skipDrop ? -1 : Math.max(0, loopAt - 0.2);
  const maskOpenAt = loopAt + 0.12;
  const pickupAt = maskOpenAt + 0.32;
  const tailAt = pickupAt + pDur + 0.1;

  // 冻结旧底色：把当前计算值写成 .bg-base 自己的内联变量并关掉过渡
  if (base) {
    const cs = getComputedStyle(base);
    base.style.transition = 'none';
    base.style.setProperty('--bg-from', cs.getPropertyValue('--bg-from').trim() || '#0b0d10');
    base.style.setProperty('--bg-to', cs.getPropertyValue('--bg-to').trim() || '#0b0d10');
  }

  const decos = decoEls();

  gsap.set([discard, pickup], { opacity: 0 });
  // 暗房层盖住墙面：过场视频的背景是烘死的深色，必须在同色底上播
  if (base) gsap.to(base, { opacity: 1, duration: 0.1, ease: 'power1.out', overwrite: true });
  // 清掉上一条时间线收尾时留下的淡入补间：连点时它会继续把立绘拉回 1，
  // 盖住本次过场写下的隐藏
  gsap.killTweensOf(charImg);
  gsap.set(charImg, { opacity: 1 });

  await new Promise<void>((resolve, reject) => {
    const timeline = gsap.timeline({
      paused: true,
      defaults: { ease: EASE },
      onComplete: () => resolve(),
      onInterrupt: () => reject(new Error('timeline killed')),
    });
    tl = timeline;

    timeline
      .addLabel('start', 0)
      .to(discard, { opacity: showDiscard ? 1 : 0, duration: opts.skipDrop ? 0.01 : FADE_IN, ease: 'none' }, 0)
      .set(charImg, { opacity: showDiscard ? 0 : 1 }, opts.skipDrop ? 0 : FADE_IN * 0.9);

    // 装饰退场：0–320ms，错峰 40ms（排队过场 skipDrop 时跳过，避免退场/进场打架抖动）
    if (!opts.skipDrop) {
      decos.forEach((d, i) => {
        timeline.to(
          d.el,
          { ...d.vars, opacity: 0, duration: 0.28, ease: 'power2.in' },
          i * 0.04
        );
      });
    }

    if (!opts.skipDrop) timeline.call(() => playClip(discard), undefined, 0.02);

    // ---------- 换台蒙版：循环点前合拢，换页后拉开 ----------
    if (!opts.skipDrop) {
      timeline.call(() => { maskClose().catch(() => undefined); }, undefined, maskCloseAt);
    }
    timeline.call(() => { maskOpen(); }, undefined, maskOpenAt);

    // ---------- 循环点 ----------
    timeline.addLabel('loop', loopAt).call(
      () => {
        // R4：换页后内容入场动画由 is-entering 触发（换页会重写 body class，startNavigate 里会补回）
        document.body.classList.add('is-entering');
        swapChar(target);

        startNavigate(target).catch(() => hardNav(target.route));

        // 拾取段：循环点前准备好就开播；没准备好就跳过，由收尾淡回立绘
        pickupReady
          .then((ok) => { if (ok) playClip(pickup, 0); })
          .catch(() => undefined);
        if (next && targetPath) {
          next.style.setProperty('--bg-from', targetPath.bgFrom);
          next.style.setProperty('--bg-to', targetPath.bgTo);
          gsap.fromTo(
            next,
            { opacity: 0 },
            { opacity: 1, duration: XFADE, ease: 'power2.inOut', overwrite: true }
          );
        }
        onLoopPoint();
      },
      undefined,
      loopAt
    );

    timeline
      .to(pickup, { opacity: 1, duration: XFADE, ease: 'power2.inOut' }, pickupAt)
      .set(discard, { opacity: 0 }, pickupAt + XFADE);

    // 装饰进场：循环点后 0–650ms，错峰 60ms
    decos.forEach((d, i) => {
      timeline.to(
        d.el,
        {
          xPercent: 0,
          yPercent: 0,
          scale: 1,
          opacity: d.opacity,
          duration: 0.45,
          ease: 'power2.out',
        },
        loopAt + 0.05 + i * 0.06
      );
    });

    // ---------- 收尾：只在角色身后的屏幕里合一次蒙版，把「深色屏幕 → 奶油墙面」换在幕后 ----------
    const imgReady = () => {
      if (charImg.complete && charImg.naturalWidth > 0) return Promise.resolve();
      return new Promise<void>((res) => {
        const timer = setTimeout(res, 1200);
        const done = () => {
          clearTimeout(timer);
          res();
        };
        charImg.addEventListener('load', done, { once: true });
        charImg.addEventListener('error', done, { once: true });
      });
    };

    timeline.addLabel('tail', tailAt).call(
      () => {
        // 排队过场开始后，上一条时间线的收尾不能再动画面
        if (tl !== timeline) return;
        maskClose(false, charMaskParts())
          .then(imgReady)
          .then(() => {
            if (tl !== timeline) return;
            // 幕后瞬间切换：视频收起、立绘就位、深色屏幕消失、墙面文字换回深色
            gsap.killTweensOf([charImg, pickup]);
            gsap.set(pickup, { opacity: 0 });
            gsap.set(charImg, { opacity: 1 });
            const dark = [base, next].filter(Boolean) as HTMLElement[];
            if (dark.length) gsap.set(dark, { opacity: 0 });
            clearBases();
            clearDecorations();
            char.classList.remove('is-cinema');
            ensureVideo(discard, newDiscardSrc).catch(() => undefined);
            try {
              pickup.removeAttribute('src');
              pickup.load();
            } catch {
              /* 忽略 */
            }
            // 只在角色身后这块屏幕拉开蒙版，墙面其余部分不动
            maskOpen(false, charMaskParts());
            // 墙面文字随蒙版拉开一起换回深色（CSS 里有 200ms 过渡）
            document.body.classList.remove('is-transitioning');
          })
          .catch(() => undefined);
      },
      undefined,
      tailAt
    );

    // 等收尾蒙版合拢（约 0.38s）+ 拉开（约 0.42s）走完再结束这条时间线
    timeline.to({}, { duration: 0.01 }, tailAt + 0.95);

    timeline.play(0);
  }).finally(() => {
    tl = null;
  });
}

export async function playTransition(target: Target, opts: { skipDrop?: boolean } = {}) {
  if (busy) {
    pending = target;
    pendingLight = null;
    tl?.progress(1);
    return;
  }
  if (reduce()) {
    await navigate(target.route);
    swapChar(target);
    return;
  }

  busy = true;
  try {
    // 正常过场：先开播人物动作，蒙版留到换页那一刻；排队过场循环点在 0，必须先合拢
    if (opts.skipDrop) await maskClose(true);
    await runVideo(target, opts);
  } catch {
    hardNav(target.route);
    return;
  } finally {
    busy = false;
  }

  if (pending) {
    const next = pending;
    pending = null;
    playTransition(next, { skipDrop: true });
  } else if (pendingLight) {
    const route = pendingLight;
    pendingLight = null;
    playLight(route);
  }
}

/* ---------- 目标解析：任何站内页面链接都能算出目标页面 ---------- */
/** 不在 PATHS 里的页面归属 */
const EXTRA_ROUTES: Record<string, string> = { '/search': 'harmony' };

function normalizePath(pathname: string): string {
  const prefix = (import.meta.env.BASE_URL ?? '/').toString().replace(/\/+$/, '');
  let p = pathname;
  if (prefix && p.startsWith(prefix)) p = p.slice(prefix.length) || '/';
  if (!p.startsWith('/')) p = '/' + p;
  if (p.length > 1) p = p.replace(/\/+$/, '');
  return p;
}

function resolveTarget(link: HTMLAnchorElement): (Target & { samePath: boolean }) | null {
  if (!link.href) return null;
  let url: URL;
  try {
    url = new URL(link.href, window.location.href);
  } catch {
    return null;
  }
  if (url.origin !== window.location.origin) return null;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;

  const p = normalizePath(url.pathname);
  // 只接管页面：带扩展名的（rss.xml、json、图片）与编辑台不走过场
  if (/\.[a-z0-9]+$/i.test(p)) return null;
  if (p === '/admin' || p.startsWith('/admin/')) return null;
  // 同一页面（分类/标签筛选、锚点）交给 Astro 自己跳
  if (p === normalizePath(window.location.pathname)) return null;

  const id = EXTRA_ROUTES[p] ?? PATHS.find((x) => p === x.route || p.startsWith(x.route + '/'))?.id;
  const def = PATHS.find((x) => x.id === id);
  if (!def) return null;

  const curId = document.body.dataset.path ?? 'destruction';
  return {
    id: def.id,
    route: url.pathname + url.search,
    handX: def.hand.x,
    handY: def.hand.y,
    samePath: def.id === curId,
  };
}

/** 轻过场：目标与当前同属一个页面（列表 ↔ 详情）时不播人物动作，只合蒙版换页 */
async function playLight(route: string) {
  if (busy) {
    pendingLight = route;
    pending = null;
    return;
  }
  if (reduce()) {
    try {
      await navigate(route);
    } catch {
      hardNav(route);
    }
    return;
  }

  busy = true;
  try {
    exitUI();
    await maskClose();
    const curId = document.body.dataset.path ?? 'destruction';
    await startNavigate({ id: curId, route, handX: 50, handY: 50 }, true);
    maskOpen();
  } catch {
    hardNav(route);
    return;
  } finally {
    busy = false;
  }

  if (pending) {
    const next = pending;
    pending = null;
    playTransition(next, { skipDrop: true });
  } else if (pendingLight) {
    const r = pendingLight;
    pendingLight = null;
    playLight(r);
  }
}

/* ---------- 点击拦截：捕获阶段，抢在 Astro 路由之前 ---------- */
function onClickCapture(e: MouseEvent) {
  const link = (e.target as HTMLElement)?.closest?.('a') as HTMLAnchorElement | null;
  if (!link) return;
  if (link.hasAttribute('data-astro-reload') || link.hasAttribute('download')) return;
  if (link.target && link.target !== '_self') return;

  if (link.getAttribute('aria-current') === 'page') {
    e.preventDefault();
    e.stopPropagation();
    return;
  }
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;

  const target = resolveTarget(link);
  if (!target) return;

  e.preventDefault();
  e.stopPropagation();

  // 旋钮转动：换页后 DOM 会重建，所以旋转在换页之前跑完
  if (link.dataset.pathId) link.classList.add('is-turning');

  // 手机 / 慢网：只播蒙版过场，不下载视频（每次切换能省 1.4–3MB）
  if (isSaving() || target.samePath) playLight(target.route);
  else playTransition(target);
}

window.addEventListener('click', onClickCapture, { capture: true });

/* ---------- 常驻丢弃段 ---------- */
function primeDiscard() {
  // 过场进行中不要给丢弃段换源：它此刻正给拾取段当底，换源会让目标页面的丢弃片段
  // 第 0 帧（已经拿着新道具的结束帧）在拾取动画之前就露出来。
  // 新页面的丢弃片段由过场收尾的 ensureVideo(discard, newDiscardSrc) 负责加载。
  if (busy) return;
  // 手机 / 省流量 / 2G-3G：不在首屏预热 1.4MB 的过场视频
  if (isSaving()) return;
  const { discard } = els();
  if (!discard) return;
  const id = document.body.dataset.path ?? 'destruction';
  ensureVideo(discard, assetUrl(`/assets/paths/${id}/discard.mp4`), 4000).catch(() => undefined);
}

document.addEventListener('astro:page-load', primeDiscard);
if (document.readyState === 'complete') primeDiscard();
else window.addEventListener('load', primeDiscard, { once: true });

/* ---------- 预热拾取段与立绘 ---------- */
/**
 * 已经预热过的地址：pointerenter 在捕获阶段会对链接本身和它内部的图标 / 文字各触发一次，
 * 不去重的话同一个 1.5MB 视频会被重复下载好几份，把目标页 HTML 的请求挤到后面，
 * 换页被拖慢、进场动画接不上。
 */
const prefetched = new Set<string>();

function prefetchTarget(link: HTMLAnchorElement | null) {
  if (!link) return;
  const t = resolveTarget(link);
  // 同页跳转走轻过场，不需要人物素材
  if (!t || t.samePath) return;
  const id = t.id;
  for (const url of [assetUrl(`/assets/paths/${id}/pickup.mp4`), assetUrl(`/assets/paths/${id}/char.webp`)]) {
    if (prefetched.has(url)) continue;
    prefetched.add(url);
    fetch(url, { cache: 'force-cache' }).catch(() => undefined);
  }
}

document.addEventListener(
  'pointerenter',
  (e) => prefetchTarget((e.target as HTMLElement)?.closest?.('a') as HTMLAnchorElement | null),
  true
);

document.addEventListener('focusin', (e) =>
  prefetchTarget((e.target as HTMLElement)?.closest?.('a') as HTMLAnchorElement | null)
);

/* ---------- 供自动化测试探测 ---------- */
(window as unknown as { __t6optReady?: boolean }).__t6optReady = true;
(window as unknown as {
  __t8?: { busy: () => boolean; hasTl: () => boolean; ease: (t: number) => number };
}).__t8 = {
  busy: () => busy,
  hasTl: () => !!tl,
  ease: (t: number) => EASE(t),
};
