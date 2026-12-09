/**
 * 待机水晶铁轨 + 小火车：页面没人操作时，隔一阵在墙面上拉出一条水晶铁轨
 * （左上出现 → 拉伸 → 转圈 → 右下），火车疾驰而过，再由左上到右下逐渐消失。
 */
import gsap from 'gsap';

/** 待机多久后触发：3–6 秒随机 */
const IDLE_MIN = 3000;
const IDLE_MAX = 6000;
/** 两轮之间的间隔：同样 3–6 秒 */
const GAP_MIN = 3000;
const GAP_MAX = 6000;
const DRAW = 2.2;
const RUN = 2.8;
const ERASE = 1.8;
/** 车厢沿路径的间距（画布像素），按放大后的车身长度留出空隙 */
const CAR_GAP = 228;
const CAR_SCALE = 3.9;
/** 车尾能量尾迹长度 */
const TRAIL_LEN = 600;
/** 车头冲出终点后，最后一节车厢和尾迹才走完全程 */
const HEAD_EXTRA = CAR_GAP * 6 + TRAIL_LEN + 40;
/** 虚线留白：让圆头端帽落在路径之外，起点和终点都不会留下残片 */
const DASH_PAD = 220;

let lastActive = Date.now();
let idleNeed = IDLE_MIN + Math.random() * (IDLE_MAX - IDLE_MIN);
let nextAllowed = Date.now() + idleNeed;
let running = false;

/** 轨迹：左上起点 → 左侧切入 → 逆时针转一圈 → 从切入点继续扫向右下 */
function buildPath(w: number, h: number) {
  const R = Math.min(w, h) * 0.15;
  const cx = w * 0.47;
  const cy = h * 0.4;
  const px = cx - R;
  const py = cy;
  const sx = w * 0.13;
  const sy = h * 0.08;
  const ex = w * 0.88;
  const ey = h * 0.86;
  return [
    'M' + sx + ' ' + sy,
    'C' + (sx - w * 0.02) + ' ' + (sy + h * 0.25) + ', ' + px + ' ' + (py - h * 0.22) + ', ' + px + ' ' + py,
    'A' + R + ' ' + R + ' 0 0 0 ' + cx + ' ' + (cy + R),
    'A' + R + ' ' + R + ' 0 0 0 ' + (cx + R) + ' ' + cy,
    'A' + R + ' ' + R + ' 0 0 0 ' + cx + ' ' + (cy - R),
    'A' + R + ' ' + R + ' 0 0 0 ' + px + ' ' + py,
    'C' + px + ' ' + (py + h * 0.26) + ', ' + (w * 0.55) + ' ' + (h * 0.96) + ', ' + ex + ' ' + ey,
  ].join(' ');
}

/** 把各节车厢摆到路径上，返回最后一节车厢尾部所在的路径位置 */
function placeCars(path: SVGPathElement, L: number, prog: number, cars: SVGGElement[]) {
  const head = prog * (L + HEAD_EXTRA);
  cars.forEach(function (car, i) {
    const len = head - i * CAR_GAP;
    if (len <= 0 || len >= L) {
      car.style.opacity = '0';
      return;
    }
    const p = path.getPointAtLength(len);
    const q = path.getPointAtLength(Math.min(L, len + 3));
    const ang = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
    const fade = Math.min(1, len / 40, (L - len) / 40);
    car.style.opacity = String(Math.max(0, fade));
    car.setAttribute(
      'transform',
      'translate(' + p.x + ' ' + p.y + ') rotate(' + ang + ') scale(' + CAR_SCALE + ')'
    );
  });
  return head - (cars.length - 1) * CAR_GAP;
}

/** 车尾能量尾迹：只画车尾后面那一段，出了终点就自动收干净 */
function paintTrail(trail: SVGPathElement[], L: number, tail: number) {
  const end = Math.min(tail, L);
  const start = Math.max(0, tail - TRAIL_LEN);
  const seg = end - start;
  if (seg <= 2) {
    trail.forEach(function (p) {
      p.style.opacity = '0';
    });
    return;
  }
  const dash = seg + ' ' + (L + 400);
  trail.forEach(function (p) {
    p.style.strokeDasharray = dash;
    p.style.strokeDashoffset = String(-start);
    p.style.opacity = '1';
  });
}

async function run() {
  const svg = document.querySelector<SVGSVGElement>('[data-rail]');
  if (!svg || running) return;
  const bed = svg.querySelector<SVGPathElement>('[data-rail-bed]');
  const reveal = svg.querySelector<SVGPathElement>('[data-rail-reveal]');
  const train = svg.querySelector<SVGGElement>('[data-rail-train]');
  const tracks = svg.querySelector<SVGGElement>('[data-rail-tracks]');
  const trail = Array.from(svg.querySelectorAll<SVGPathElement>('[data-rail-trail-glow],[data-rail-trail]'));
  if (!bed || !reveal || !train || !tracks) return;
  running = true;
  try {
    const w = svg.clientWidth || window.innerWidth;
    const h = svg.clientHeight || window.innerHeight;
    const d = buildPath(w, h);
    svg
      .querySelectorAll<SVGPathElement>(
        '[data-rail-shadow],[data-rail-side],[data-rail-bed],[data-rail-gap],[data-rail-tie],[data-rail-shine],[data-rail-reveal],[data-rail-trail-glow],[data-rail-trail]'
      )
      .forEach(function (p) {
        p.setAttribute('d', d);
      });
    const L = bed.getTotalLength();
    const cars = Array.from(train.querySelectorAll<SVGGElement>('[data-car]'));
    reveal.style.strokeDasharray = L + ' ' + (L + DASH_PAD * 2);
    gsap.set(reveal, { strokeDashoffset: L + DASH_PAD });
    gsap.set(tracks, { opacity: 1 });
    gsap.set(train, { opacity: 1 });
    gsap.set(trail, { opacity: 0 });
    placeCars(bed, L, 0, cars);

    await new Promise<void>(function (res) {
      gsap.to(reveal, { strokeDashoffset: 0, duration: DRAW, ease: 'power1.inOut', onComplete: function () { res(); } });
    });
    await new Promise<void>(function (res) {
      const o = { p: 0 };
      gsap.to(o, {
        p: 1,
        duration: RUN,
        ease: 'power1.in',
        onUpdate: function () {
          const tail = placeCars(bed, L, o.p, cars);
          paintTrail(trail, L, tail);
        },
        onComplete: function () {
          res();
        },
      });
    });
    gsap.to(trail, { opacity: 0, duration: 0.5, ease: 'power1.out' });
    await new Promise<void>(function (res) {
      gsap.to(reveal, { strokeDashoffset: -(L + DASH_PAD), duration: ERASE, ease: 'power1.inOut', onComplete: function () { res(); } });
    });
  } finally {
    gsap.set([train, tracks, trail], { opacity: 0 });
    running = false;
    idleNeed = IDLE_MIN + Math.random() * (IDLE_MAX - IDLE_MIN);
    nextAllowed = Date.now() + GAP_MIN + Math.random() * (GAP_MAX - GAP_MIN);
  }
}

function markActive() {
  lastActive = Date.now();
}

['pointermove', 'pointerdown', 'pointerup', 'keydown', 'wheel', 'touchstart', 'click'].forEach(function (n) {
  window.addEventListener(n, markActive, { passive: true });
});

function tick() {
  if (running || document.hidden) return;
  if (Date.now() - lastActive < idleNeed) return;
  if (Date.now() < nextAllowed) return;
  if (document.body.classList.contains('is-transitioning') || document.body.classList.contains('is-entering')) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // 窄屏（手机）不画铁轨火车：省 GPU 与电量\n  if (window.innerWidth < 768) return;
  run().catch(function () {
    running = false;
  });
}

setInterval(tick, 2000);