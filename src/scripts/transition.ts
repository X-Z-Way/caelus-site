/**
 * T4 命途切换过场（Web Animations API，无外部库）
 * 0–350 丢弃 → 350–700 换页 → 700–1200 拾取 → 1200–1400 收束
 */
import { navigate } from 'astro:transitions/client';

type Target = { id: string; route: string; handX: number; handY: number };

const D = 350;
const PICK = 500;
const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let busy = false;
let pending: Target | null = null;
let currentHand = { x: 50, y: 50 };

const $ = <T extends Element>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel);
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

function preload(src: string) {
  return new Promise<void>((res) => {
    const img = new Image();
    img.onload = () => res();
    img.onerror = () => res();
    img.src = src;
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
  const ghosts: HTMLElement[] = [];
  for (let i = 0; i < 3; i++) {
    const g = document.createElement('img');
    g.src = weapon.currentSrc || weapon.src;
    g.alt = '';
    g.className = 'weapon-ghost';
    g.style.transformOrigin = `${hand.x}% ${hand.y}%`;
    char.appendChild(g);
    ghosts.push(g);
    g.animate(
      [
        { transform: 'translate(0,0) rotate(0deg)', opacity: 0.55, offset: 0 },
        { transform: 'translate(-2%,-6%) rotate(20deg)', opacity: 0.4, offset: 0.2 },
        { transform: 'translate(38%,60vh) rotate(70deg)', opacity: 0, offset: 1 },
      ],
      { duration: D, delay: 40 * (i + 1), easing: EASE_IN, fill: 'both' }
    ).finished.finally(() => g.remove());
  }
  return ghosts;
}

function burst(char: HTMLElement, hand: { x: number; y: number }) {
  const ring = document.createElement('span');
  ring.className = 'impact-ring';
  ring.style.left = `${hand.x}%`;
  ring.style.top = `${hand.y}%`;
  char.appendChild(ring);
  ring.animate(
    [
      { transform: 'translate(-50%,-50%) scale(.25)', opacity: 1 },
      { transform: 'translate(-50%,-50%) scale(2.4)', opacity: 0 },
    ],
    { duration: 520, easing: EASE_OUT }
  ).finished.finally(() => ring.remove());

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
        { transform: `translate(-50%,-50%) translate(${Math.cos(a) * dist}px, ${Math.sin(a) * dist}px) scale(.2)`, opacity: 0 },
      ],
      { duration: 460 + Math.random() * 120, easing: EASE_OUT }
    ).finished.finally(() => s.remove());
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
  if (!stage || !char) {
    busy = false;
    await navigate(target.route);
    return;
  }

  const newChar = assetUrl(`/assets/paths/${target.id}/char.webp`);
  const newWeapon = assetUrl(`/assets/paths/${target.id}/weapon.webp`);
  const preloads = Promise.all([preload(newChar), preload(newWeapon)]);

  const started = performance.now();
  const at = async (ms: number) => {
    const left = started + ms - performance.now();
    if (left > 0) await wait(left);
  };

  try {
    if (!opts.skipDrop) {
      /* ---------- 0–350ms 丢弃 ---------- */
      charImg?.classList.add('is-silhouette');

      if (weapon) {
        weapon.style.opacity = '1';
        weapon.style.transformOrigin = `${currentHand.x}% ${currentHand.y}%`;
        spawnGhosts(char, weapon, currentHand);
        weapon
          .animate(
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
      charImg?.classList.add('is-silhouette');
      wipe?.animate(
        [
          { transform: 'translateX(-110%) skewX(-12deg)', opacity: 1 },
          { transform: 'translateX(0%) skewX(-12deg)', opacity: 1 },
        ],
        { duration: 260, easing: EASE_IN, fill: 'both' }
      );
    }

    /* ---------- 350–700ms 换页（遮罩盖住时） ---------- */
    await at(opts.skipDrop ? 260 : D);
    await preloads;

    const loaded = new Promise<void>((res) => {
      document.addEventListener('astro:page-load', () => res(), { once: true });
    });
    await navigate(target.route);
    await loaded;

    // 舞台是 persist 节点：在剪影状态下手动换图
    const fresh = stageEls();
    const cImg = fresh.charImg ?? charImg;
    const wpn = fresh.weapon ?? weapon;
    if (cImg) cImg.src = newChar;
    if (wpn) {
      wpn.src = newWeapon;
      wpn.style.opacity = '1';
      wpn.style.transformOrigin = `${target.handX}% ${target.handY}%`;
    }
    if (fresh.stage) fresh.stage.dataset.path = target.id;
    currentHand = { x: target.handX, y: target.handY };

    /* ---------- 700ms：遮罩扫出 + 新道具飞入 ---------- */
    await at(700);
    const wipeNow = fresh.wipe ?? wipe;
    wipeNow?.animate(
      [
        { transform: 'translateX(0%) skewX(-12deg)', opacity: 1 },
        { transform: 'translateX(110%) skewX(-12deg)', opacity: 1 },
      ],
      { duration: D, easing: EASE_OUT, fill: 'both' }
    );

    if (wpn) {
      const fly = wpn.animate(
        [
          { transform: 'translate(110%, 46vh) rotate(-70deg) scale(1.35)', opacity: 1, offset: 0 },
          { transform: 'translate(40%, 16vh) rotate(-24deg) scale(1.18)', opacity: 1, offset: 0.55 },
          { transform: 'translate(0%, 0%) rotate(0deg) scale(1)', opacity: 1, offset: 1 },
        ],
        { duration: PICK, easing: EASE_OUT, fill: 'both' }
      );
      burst(fresh.char ?? char, { x: target.handX, y: target.handY });
      fly.finished.finally(() => {
        // 角色图已含道具：动画结束后彻底隐藏道具层（必须 cancel，否则 fill 会钉住 opacity）
        wpn.getAnimations().forEach((a) => a.cancel());
        wpn.style.opacity = '0';
      });
    }

    /* ---------- 1200ms：剪影还原 + 卡片逐行入场 ---------- */
    await at(1200);
    cImg?.classList.remove('is-silhouette');
    document.body.classList.add('is-entering');
    await at(1400);
    document.body.classList.remove('is-entering');
    wipeNow?.getAnimations().forEach((a) => a.cancel());
    if (wipeNow) wipeNow.style.opacity = '0';  } finally {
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
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  playTransition({
    id,
    route: new URL(link.href).pathname,
    handX: Number(link.dataset.handX ?? 50),
    handY: Number(link.dataset.handY ?? 50),
  });
});

/* 记录当前命途的手部锚点，供下一次“丢弃”使用 */
document.addEventListener('astro:page-load', () => {
  const cur = document.querySelector<HTMLAnchorElement>('a[data-path-id][aria-current="page"]');
  if (cur) currentHand = { x: Number(cur.dataset.handX ?? 50), y: Number(cur.dataset.handY ?? 50) };
});