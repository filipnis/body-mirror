// Screens drawn on top of the 3D view. Buttons are "pressed" by holding a hand over them,
// with the mouse, or with the keyboard (arrows + Enter, Esc to go back).
import { sfx } from './audio.js';

const DWELL = 1.2; // seconds a hand must stay on a button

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

  /** cursors: [{x,y,on}] in 0..1 screen space */
  update(dt, cursors) {
    const W = window.innerWidth, H = window.innerHeight;
    cursors.forEach((c, i) => {
      const el = this.cursorEls[i];
      el.style.display = c.on && this.cursorsVisible ? 'block' : 'none';
      el.style.transform = `translate(${c.x * W}px, ${c.y * H}px)`;
    });
    for (const b of this.buttons) {
      const r = b.el.getBoundingClientRect();
      const over = this.cursorsVisible && cursors.some((c) => c.on && c.x * W >= r.left && c.x * W <= r.right && c.y * H >= r.top && c.y * H <= r.bottom);
      const was = b.t;
      if (over && !b.disabled) b.t += dt; else b.t = Math.max(0, b.t - dt * 3);
      if (over && was === 0 && !b.disabled) sfx('tick');
      b.el.classList.toggle('hover', over);
      b.ring.style.setProperty('--p', Math.min(1, b.t / DWELL));
      if (b.t >= DWELL) { b.t = 0; this.press(b); }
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
