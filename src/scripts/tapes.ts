/**
 * 磁带拖拽：按住拖离原位，磁条把它往回拉（只影响手感与画面，不拦截鼠标）；松手弹回原处。
 */
import gsap from 'gsap';

type Slot = {
  slot: HTMLElement;
  tape: HTMLElement;
  base: SVGPathElement;
  shine: SVGPathElement;
  hx: number;
  hy: number;
  ox: number;
  oy: number;
  dragging: boolean;
  pid: number;
  tween: gsap.core.Tween | null;
};

/** 越拉越费劲：位移按 1 / (1 + 距离 / MAX_PULL) 衰减 */
const MAX_PULL = 520;

function bandPath(hx: number, hy: number, cx: number, cy: number) {
  const dx = cx - hx;
  const dy = cy - hy;
  const dist = Math.hypot(dx, dy);
  if (dist < 2) return '';
  const len = dist || 1;
  const sag = Math.min(54, dist * 0.18);
  const qx = (hx + cx) / 2 + (-dy / len) * sag;
  const qy = (hy + cy) / 2 + (dx / len) * sag;
  return 'M' + hx + ' ' + hy + ' Q' + qx + ' ' + qy + ' ' + cx + ' ' + cy;
}

function paint(s: Slot) {
  const cx = s.hx + s.ox;
  const cy = s.hy + s.oy;
  const d = bandPath(s.hx, s.hy, cx, cy);
  s.base.setAttribute('d', d);
  s.shine.setAttribute('d', d);
  const dist = Math.hypot(s.ox, s.oy);
  s.base.style.strokeWidth = String(Math.max(3, 8 - dist / 150));
  s.slot.style.transform = 'translate3d(' + s.ox + 'px,' + s.oy + 'px,0)';
}

function clear(s: Slot) {
  s.base.setAttribute('d', '');
  s.shine.setAttribute('d', '');
  s.slot.style.transform = '';
  s.slot.classList.remove('is-dragging');
  document.getElementById('stage')?.classList.remove('is-dragging');
}

function init() {
  const wrap = document.querySelector<HTMLElement>('.tapes');
  if (!wrap || wrap.dataset.dragReady === '1') return;
  wrap.dataset.dragReady = '1';

  const slots = Array.from(wrap.querySelectorAll<HTMLElement>('.tape__slot'));
  const bases = Array.from(wrap.querySelectorAll<SVGPathElement>('.tape__band-base'));
  const shines = Array.from(wrap.querySelectorAll<SVGPathElement>('.tape__band-shine'));

  slots.forEach(function (slot, i) {
    const tape = slot.querySelector<HTMLElement>('.tape');
    if (!tape || !bases[i] || !shines[i]) return;
    const s: Slot = {
      slot,
      tape,
      base: bases[i],
      shine: shines[i],
      hx: 0,
      hy: 0,
      ox: 0,
      oy: 0,
      dragging: false,
      pid: -1,
      tween: null,
    };

    tape.addEventListener('pointerdown', function (e: PointerEvent) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (document.body.classList.contains('is-transitioning')) return;
      e.preventDefault();
      s.tween?.kill();
      s.tween = null;
      const wr = wrap.getBoundingClientRect();
      const r = tape.getBoundingClientRect();
      s.hx = r.left - wr.left + r.width / 2;
      s.hy = r.top - wr.top + r.height / 2;
      s.ox = 0;
      s.oy = 0;
      s.dragging = true;
      s.pid = e.pointerId;
      slot.classList.add('is-dragging');
      document.getElementById('stage')?.classList.add('is-dragging');
      try {
        tape.setPointerCapture(e.pointerId);
      } catch {
        /* 忽略 */
      }
      const sx = e.clientX;
      const sy = e.clientY;

      const move = function (ev: PointerEvent) {
        if (!s.dragging || ev.pointerId !== s.pid) return;
        const dx = ev.clientX - sx;
        const dy = ev.clientY - sy;
        const k = 1 / (1 + Math.hypot(dx, dy) / MAX_PULL);
        s.ox = dx * k;
        s.oy = dy * k;
        paint(s);
      };
      const up = function (ev: PointerEvent) {
        if (!s.dragging || ev.pointerId !== s.pid) return;
        s.dragging = false;
        tape.removeEventListener('pointermove', move);
        tape.removeEventListener('pointerup', up);
        tape.removeEventListener('pointercancel', up);
        try {
          tape.releasePointerCapture(ev.pointerId);
        } catch {
          /* 忽略 */
        }
        s.tween = gsap.to(s, {
          ox: 0,
          oy: 0,
          duration: 0.95,
          ease: 'elastic.out(1, 0.42)',
          onUpdate: function () {
            paint(s);
          },
          onComplete: function () {
            clear(s);
            s.tween = null;
          },
        });
      };
      tape.addEventListener('pointermove', move);
      tape.addEventListener('pointerup', up);
      tape.addEventListener('pointercancel', up);
    });
  });
}

document.addEventListener('astro:page-load', init);
if (document.readyState !== 'loading') init();