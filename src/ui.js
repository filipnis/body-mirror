// Screens drawn on top of the 3D view. Buttons are "pressed" by holding a hand over them,
// with the mouse, or with the keyboard (arrows + Enter, Esc to go back).
import { sfx } from './audio.js';

const DWELL = 1.0; // seconds a hand must stay on a button

export class UI {
  constructor(root) {
    this.root = root;
    this.layer = document.createElement('div');
    this.layer.className = 'screen';
    root.appendChild(this.layer);
    this.cursorEls = [0, 1].map((i) => {
      const c = document.createElement('div');
      c.className = `cursor ${i ? 'right' : 'left'}`;
      c.innerHTML = '<div class="paw"><i></i><i></i><i></i><b></b></div>';
      root.appendChild(c);
      return c;
    });
    this.buttons = [];
    this.focus = -1;
    this.onBack = null;
    this.cursorsVisible = true;
    window.addEventListener('keydown', (e) => this.key(e));
  }

  /** Replace the current screen with new HTML. Elements with data-act become buttons. */
  show(html, actions = {}, { back = null, cursors = true } = {}) {
    this.layer.innerHTML = html;
    this.onBack = back;
    this.cursorsVisible = cursors;
    this.buttons = [...this.layer.querySelectorAll('[data-act]')].map((el) => {
      const ring = document.createElement('div');
      ring.className = 'ring';
      el.appendChild(ring);
      const b = { el, ring, act: actions[el.dataset.act], arg: el.dataset.arg, t: 0, disabled: el.classList.contains('locked') };
      el.addEventListener('click', () => this.press(b));
      return b;
    });
    this.focus = -1;
    return this.layer;
  }

  press(b) {
    if (b.disabled || !b.act) { sfx('bonk'); return; }
    sfx('select');
    b.el.classList.add('pressed');
    setTimeout(() => b.act(b.arg, b.el), 120);
  }

  key(e) {
    if (e.key === 'Escape') { this.onBack?.(); return; }
    const live = this.buttons.filter((b) => b.el.isConnected);
    if (!live.length) return;
    if (['ArrowRight', 'ArrowDown', 'Tab'].includes(e.key)) { this.focus = (this.focus + 1) % live.length; e.preventDefault(); }
    else if (['ArrowLeft', 'ArrowUp'].includes(e.key)) { this.focus = (this.focus - 1 + live.length) % live.length; e.preventDefault(); }
    else if ((e.key === 'Enter' || e.key === ' ') && this.focus >= 0) { this.press(live[this.focus]); e.preventDefault(); }
    live.forEach((b, i) => b.el.classList.toggle('focus', i === this.focus));
  }

  /** cursors: [{x,y,on}] in 0..1 screen space.
   *  Each hand snaps to the nearest button within reach, sticks to it while the hand wobbles,
   *  and the button fills up while a hand stays on it. */
  update(dt, cursors) {
    const W = window.innerWidth, H = window.innerHeight;
    const snap = Math.max(W, H) * 0.09;
    const live = this.buttons.filter((b) => b.el.isConnected && !b.disabled);
    const rects = new Map(live.map((b) => [b, b.el.getBoundingClientRect()]));
    const dist = (r, x, y) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
    this.targets ??= [null, null];
    cursors.forEach((c, i) => {
      const el = this.cursorEls[i];
      const x = c.x * W, y = c.y * H;
      let t = null;
      if (c.on && this.cursorsVisible) {
        const cur = this.targets[i];
        // keep the current button unless the hand clearly moved away
        if (cur && rects.has(cur) && dist(rects.get(cur), x, y) < snap * 1.6) t = cur;
        else {
          let best = snap;
          for (const [b, r] of rects) { const d = dist(r, x, y); if (d < best) { best = d; t = b; } }
        }
      }
      this.targets[i] = t;
      // draw the paw pulled toward its button so it is clear what will be pressed
      let dx = x, dy = y;
      if (t) { const r = rects.get(t); const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2; dx = x + (cx - x) * 0.55; dy = y + (cy - y) * 0.55; }
      el.style.display = c.on && this.cursorsVisible ? 'block' : 'none';
      el.style.transform = `translate(${dx}px, ${dy}px)`;
      el.classList.toggle('locked-on', !!t);
    });
    for (const b of this.buttons) {
      const over = this.targets.includes(b);
      const was = b.t;
      if (over && !b.disabled) b.t += dt; else b.t = Math.max(0, b.t - dt * 0.6);
      if (over && was === 0 && !b.disabled) sfx('tick');
      b.el.classList.toggle('hover', over);
      b.ring.style.setProperty('--p', Math.min(1, b.t / DWELL));
      if (b.t >= DWELL) { b.t = 0; this.targets = [null, null]; this.press(b); }
    }
  }
}

/** A floating message ("+10", "Great!") at a screen position */
export function popup(text, x, y, cls = '') {
  const el = document.createElement('div');
  el.className = `popup ${cls}`;
  el.textContent = text;
  el.style.left = `${x}px`; el.style.top = `${y}px`;
  document.getElementById('fx').appendChild(el);
  setTimeout(() => el.remove(), 1200);
}

export function banner(text, cls = '', ms = 1400) {
  const el = document.createElement('div');
  el.className = `banner ${cls}`;
  el.textContent = text;
  document.getElementById('fx').appendChild(el);
  setTimeout(() => el.remove(), ms);
  return el;
}
