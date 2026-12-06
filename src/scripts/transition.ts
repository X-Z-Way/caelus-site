/**
 * T4 过场 + T6-opt「不等待网络」版本
 * 0–350 丢弃 → 350–700 换页 → 700–1200 拾取 → 1200–1400 收束
 *
 * 关键改动：导航与图片都在后台进行，时间线按绝对时钟走；
 * 遮罩最多盖住 700ms，不会因为图片/HTML 慢而停在全黑。
 */
import { navigate } from 'astro:transitions/client';

type Target = { id: string; route: string; handX: number; handY: number };

const D = 350;
const PICK = 500;
const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let busy = false;
let pending: Target | null = null;
let currentHand = { x: 50, y: 50 };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const EASE_OUT = 'cubic-bezier(.16,1,.3,1)';
const EASE_IN = 'cubic-bezier(.55,0,.85,.35)';

function stageEls() {
  const stage = document.getElementById('stage');
  const char = stage?.querySelector<HTMLElement>('[data-char]') ?? null;
  const charImg = stage?.querySelector<HTMLImageElement>('[data-char-img]') ?? null;
  const weapon = stage?.querySelector<HTMLImageElement>('[data-weapon]') ?? null;
  const wipe = document.getElementById('wipe');
  return { stage, char, charImg, weapon, wipe };
}

/** 预热一张图，最多等 capMs；超时也继续（不阻塞过场） */
function warm(src: string, capMs = 250) {
  return new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    const img = new Image();
    img.src = src;
    if (typeof img.decode === 'function') {
      img.decode().then(finish, finish).catch(finish);
    } else {
      img.onload = finish;
      img.onerror = finish;
    }
    setTimeout(finish, capMs);
  });
}

function assetUrl(path: string) {
  const raw = (import.meta.env.PUBLIC_ASSET_BASE ?? '').toString().trim().replace(/\/+$/, '');
  const clean = path.replace(/^\/+/, '');
  if (raw) return `${raw}/${clean}`;
  const base = (import.meta.env.BASE_URL ?? '/').toString();
  const b = base.endsWith('/') ? base : base + '/';
  return b + clean;
}

function spawnGhosts(char: HTMLElement, weapon: HTMLImageElement, hand: { x: number; y: number }) {
  for (let i = 0; i < 3; i++) {
    const g = document.createElement('img');
    g.src = weapon.currentSrc || weapon.src;
    g.alt = '';
    g.className = 'weapon-ghost';
    g.style.transformOrigin = `${hand.x}% ${hand.y}%`;
    char.appendChild(g);
    g.animate(
      [
        { transform: 'translate(0,0) rotate(0deg)', opacity: 0.55, offset: 0 },
        { transform: 'translate(-2%,-6%) rotate(20deg)', opacity: 0.4, offset: 0.2 },
        { transform: 'translate(38%,60vh) rotate(70deg)', opacity: 0, offset: 1 },
      ],
      { duration: D, delay: 40 * (i + 1), easing: EASE_IN, fill: 'both' }
    ).finished.finally(() => g.remove());
  }
}

function burst(char: HTMLElement, hand: { x: number; y: number }) {
  const ring = document.createElement('span');
  ring.className = 'impact-ring';
  ring.style.left = `${hand.x}%`;
  ring.style.top = `${hand.y}%`;
  char.appendChild(ring);
  ring
    .animate(
      [
        { transform: 'translate(-50%,-50%) scale(.25)', opacity: 1 },
        { transform: 'translate(-50%,-50%) scale(2.4)', opacity: 0 },
      ],
      { duration: 520, easing: EASE_OUT }
    )
    .finished.finally(() => ring.remove());

  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * 2 * i) / 8 + Math.random() * 0.4;
    const dist = 90 + Math.random() * 70;
    const s = document.createElement('span');
    s.className = 'spark';
    s.style.left = `${hand.x}%`;
    s.style.top = `${hand.y}%`;
    char.appendChild(s);
    s.animate(
      [
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
        {
          transform: `translate(-50%,-50%) translate(${Math.cos(a) * dist}px, ${Math.sin(a) * dist}px) scale(.2)`,
          opacity: 0,
        },
      ],
      { duration: 460 + Math.random() * 120, easing: EASE_OUT }
    ).finished.finally(() => s.remove());
  }
}

/** 换图：没解码完就先显示 CSS 剪影，解码完再显形 */
function applyImages(char: HTMLElement, cImg: HTMLImageElement, wpn: HTMLImageElement | null, newChar: string, newWeapon: string) {
  cImg.src = newChar;
  cImg.style.opacity = '1';
  if (!(cImg.complete && cImg.naturalWidth > 0)) {
    cImg.style.opacity = '0';
    char.classList.add('is-pending');
    const clear = () => {
      cImg.style.opacity = '1';
      char.classList.remove('is-pending');
    };
    cImg.decode().then(clear, clear).catch(clear);
    setTimeout(clear, 8000);
  } else {
    char.classList.remove('is-pending');
  }

  if (wpn) {
    wpn.src = newWeapon;
    wpn.style.opacity = '1';
  }
}

export async function playTransition(target: Target, opts: { skipDrop?: boolean } = {}) {
  if (reduce()) {
    await navigate(target.route);
    return;
  }
  if (busy) {
    pending = target;
    return;
  }
  busy = true;
  document.body.classList.add('is-transitioning');

  const { stage, char, charImg, weapon, wipe } = stageEls();
  if (!stage || !char || !charImg) {
    busy = false;
    await navigate(target.route);
    return;
  }

  const newChar = assetUrl(`/assets/paths/${target.id}/char.webp`);
  const newWeapon = assetUrl(`/assets/paths/${target.id}/weapon.webp`);

  const started = performance.now();
  const at = async (ms: number) => {
    const left = started + ms - performance.now();
    if (left > 0) await wait(left);
  };

  try {
    /* ---------- 0–350ms 丢弃 ---------- */
    if (!opts.skipDrop) {
      charImg.classList.add('is-silhouette');
      if (weapon) {
        weapon.style.opacity = '1';
        weapon.style.transformOrigin = `${currentHand.x}% ${currentHand.y}%`;
        spawnGhosts(char, weapon, currentHand);
        weapon.animate(
          [
            { transform: 'translate(0,0) rotate(0deg)', opacity: 0, offset: 0 },
            { transform: 'translate(0,0) rotate(0deg)', opacity: 1, offset: 0.12 },
            { transform: 'translate(-2%,-6%) rotate(20deg)', opacity: 1, offset: 0.3 },
            { transform: 'translate(38%,60vh) rotate(70deg)', opacity: 0, offset: 1 },
          ],
          { duration: D, easing: EASE_IN, fill: 'both' }
        );
      }
      wipe?.animate(
        [
          { transform: 'translateX(-110%) skewX(-12deg)', opacity: 0, offset: 0 },
          { transform: 'translateX(-110%) skewX(-12deg)', opacity: 1, offset: 0.02 },
          { transform: 'translateX(0%) skewX(-12deg)', opacity: 1, offset: 0.88 },
          { transform: 'translateX(0%) skewX(-12deg)', opacity: 1, offset: 1 },
        ],
        { duration: D, easing: EASE_IN, fill: 'both' }
      );
    } else {
      charImg.classList.add('is-silhouette');
      wipe?.animate(
        [
          { transform: 'translateX(-110%) skewX(-12deg)', opacity: 1 },
          { transform: 'translateX(0%) skewX(-12deg)', opacity: 1 },
        ],
        { duration: 260, easing: EASE_IN, fill: 'both' }
      );
    }

    await at(D);

    /* ---------- 350ms：导航与预热都在后台跑，最多等 250ms ---------- */
    const navDone = (async () => {
      const loaded = new Promise<void>((res) => {
        document.addEventListener('astro:page-load', () => res(), { once: true });
      });
      try {
        await navigate(target.route);
        await loaded;
      } catch {
        /* 导航失败也不中断时间线 */
      }
      const fresh = stageEls();
      if (fresh.stage) fresh.stage.dataset.path = target.id;
      currentHand = { x: target.handX, y: target.handY };
    })();

    await Promise.race([navDone, wait(250)]);

    // 图片地址是已知的：不等 HTML，先把图换上（剪影/占位遮住空档）
    const current = stageEls();
    applyImages(current.char ?? char, current.charImg ?? charImg, current.weapon ?? weapon, newChar, newWeapon);

    /* ---------- 700ms：遮罩扫出（不等导航） ---------- */
    await at(700);
    const wipeNow = stageEls().wipe ?? wipe;
    wipeNow?.animate(
      [
        { transform: 'translateX(0%) skewX(-12deg)', opacity: 1 },
        { transform: 'translateX(110%) skewX(-12deg)', opacity: 0 },
      ],
      { duration: D, easing: EASE_OUT, fill: 'both' }
    );

    const wpn = stageEls().weapon ?? weapon;
    if (wpn) {
      const fly = wpn.animate(
        [
          { transform: 'translate(110%, 46vh) rotate(-70deg) scale(1.35)', opacity: 1, offset: 0 },
          { transform: 'translate(40%, 16vh) rotate(-24deg) scale(1.18)', opacity: 1, offset: 0.55 },
          { transform: 'translate(0%, 0%) rotate(0deg) scale(1)', opacity: 1, offset: 1 },
        ],
        { duration: PICK, easing: EASE_OUT, fill: 'both' }
      );
      burst(stageEls().char ?? char, { x: target.handX, y: target.handY });
      fly.finished.finally(() => {
        wpn.getAnimations().forEach((a) => a.cancel());
        wpn.style.opacity = '0';
      });
    }

    /* ---------- 1200ms：剪影还原 + 卡片逐行入场 ---------- */
    await at(1200);
    const revealChar = () => (stageEls().charImg ?? charImg).classList.remove('is-silhouette');
    const img = stageEls().charImg ?? charImg;
    if (img.complete && img.naturalWidth > 0) {
      revealChar();
    } else {
      img.addEventListener('load', revealChar, { once: true });
      img.addEventListener('error', revealChar, { once: true });
      setTimeout(revealChar, 1200);
    }

    document.body.classList.add('is-entering');
    await at(1400);
    document.body.classList.remove('is-entering');

    wipeNow?.getAnimations().forEach((a) => a.cancel());
    if (wipeNow) wipeNow.style.opacity = '0';

    // 兜底：导航若还没完成，等它完成后清理（不阻塞 UI）
    navDone.finally(() => {
      document.body.classList.remove('is-transitioning');
    });
  } finally {
    document.body.classList.remove('is-transitioning');
    busy = false;
    if (pending) {
      const next = pending;
      pending = null;
      playTransition(next, { skipDrop: true });
    }
  }
}

/* ---------- 点击拦截 ---------- */
document.addEventListener('click', (e) => {
  const link = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[data-path-id]');
  if (!link) return;
  const id = link.dataset.pathId ?? '';
  if (link.getAttribute('aria-current') === 'page') {
    e.preventDefault();
    return;
  }
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (e as MouseEvent).button !== 0) return;
  e.preventDefault();
  playTransition({
    id,
    route: new URL(link.href).pathname,
    handX: Number(link.dataset.handX ?? 50),
    handY: Number(link.dataset.handY ?? 50),
  });
});

/* 记录当前命途的手部锚点，供下一次「丢弃」使用 */
document.addEventListener('astro:page-load', () => {
  const cur = document.querySelector<HTMLAnchorElement>('a[data-path-id][aria-current="page"]');
  if (cur) currentHand = { x: Number(cur.dataset.handX ?? 50), y: Number(cur.dataset.handY ?? 50) };
});

/* 供自动化测试探测：模块已加载、点击拦截已就绪 */
(window as unknown as { __t6optReady?: boolean }).__t6optReady = true;
