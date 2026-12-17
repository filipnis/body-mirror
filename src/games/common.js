// Shared game pieces: sparkles/confetti, score keeping, the on-screen score bar.
import * as THREE from '../../lib/three.module.js';
import { GLOW } from '../worlds.js';
import { popup } from '../ui.js';

const tmp = new THREE.Vector3();
export function toScreen(v, camera) {
  tmp.copy(v).project(camera);
  return { x: (tmp.x * 0.5 + 0.5) * window.innerWidth, y: (-tmp.y * 0.5 + 0.5) * window.innerHeight };
}

// ---------- particles ----------
const MAX = 600;
export class Effects {
  constructor(scene) {
    this.p = [];
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 3); this.col = new Float32Array(MAX * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.16, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    // confetti: little coloured squares
    this.conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.07, 0.11), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 300);
    this.conf.count = 0; this.conf.frustumCulled = false;
    this.c = [];
    scene.add(this.conf);
  }
  burst(at, color = 0xffe066, n = 30, speed = 2.5) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n && this.p.length < MAX; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random()));
      this.p.push({ x: at.x, y: at.y, z: at.z, v, life: 0.6 + Math.random() * 0.5, c });
    }
  }
  confetti(n = 120) {
    const cols = [0xff6b9a, 0xffe066, 0x6ec6ff, 0x7bd389, 0xb39ddb, 0xff9f68];
    for (let i = 0; i < n && this.c.length < 300; i++) {
      this.c.push({
        p: new THREE.Vector3((Math.random() - 0.5) * 7, 3.5 + Math.random() * 2, (Math.random() - 0.5) * 2),
        v: new THREE.Vector3((Math.random() - 0.5) * 1.5, -1 - Math.random(), 0),
        r: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), s: 4 + Math.random() * 6,
        col: new THREE.Color(cols[i % cols.length]), life: 4,
      });
    }
  }
  update(dt) {
    this.p = this.p.filter((q) => (q.life -= dt) > 0);
    this.p.forEach((q, i) => {
      q.v.y -= 3 * dt; q.x += q.v.x * dt; q.y += q.v.y * dt; q.z += q.v.z * dt;
      this.pos.set([q.x, q.y, q.z], i * 3);
      const f = Math.min(1, q.life * 2);
      this.col.set([q.c.r * f, q.c.g * f, q.c.b * f], i * 3);
    });
    this.points.geometry.setDrawRange(0, this.p.length);
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;

    this.c = this.c.filter((q) => (q.life -= dt) > 0 && q.p.y > -0.2);
    const m = new THREE.Matrix4(), qq = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    this.c.forEach((q, i) => {
      q.p.addScaledVector(q.v, dt); q.p.x += Math.sin(q.life * 3 + i) * dt * 0.5;
      q.r.x += q.s * dt; q.r.y += q.s * 0.7 * dt;
      m.compose(q.p, qq.setFromEuler(q.r), one);
      this.conf.setMatrixAt(i, m); this.conf.setColorAt(i, q.col);
    });
    this.conf.count = this.c.length;
    this.conf.instanceMatrix.needsUpdate = true;
    if (this.conf.instanceColor) this.conf.instanceColor.needsUpdate = true;
  }
}

// ---------- base class for the three games ----------
export class Game {
  constructor(app, opts) {
    this.app = app;
    this.duration = opts.duration ?? 60;
    this.hearts = opts.hearts ?? 0;
    this.maxHearts = this.hearts;
    this.level = opts.level ?? 1;
    this.time = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.hits = 0;
    this.chances = 0;
    this.lastHit = -10;
    this.over = false;
    this.group = new THREE.Group();
    app.stage.scene.add(this.group);
  }
  get left() { return Math.max(0, this.duration - this.time); }

  hit(points, where, label) {
    this.hits++;
    this.combo = this.time - this.lastHit < 3 || this.combo === 0 ? this.combo + 1 : 1;
    this.lastHit = this.time;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    const bonus = this.combo >= 3 ? Math.min(this.combo, 10) * 2 : 0;
    this.score += points + bonus;
    if (where) {
      const s = toScreen(where, this.app.stage.camera);
      popup(`+${points + bonus}`, s.x, s.y, points >= 20 ? 'big' : '');
      if (label) popup(label, s.x, s.y - 50, 'word');
      if (this.combo >= 3 && this.combo % 5 === 0) popup(`${this.combo} in a row!`, s.x, s.y - 100, 'word combo');
    }
  }
  miss(where, label = 'Oops!') {
    this.combo = 0;
    if (this.maxHearts) { this.hearts--; if (this.hearts <= 0) this.over = true; }
    if (where) { const s = toScreen(where, this.app.stage.camera); popup(label, s.x, s.y, 'miss'); }
  }
  /** stars from how many chances were taken */
  stars() {
    const r = this.chances ? this.hits / this.chances : 0;
    if (this.hits < 2) return 0;
    return r >= 0.8 ? 3 : r >= 0.55 ? 2 : 1;
  }
  result(game) {
    return { game, score: this.score, stars: this.stars(), hits: this.hits, maxCombo: this.maxCombo, perfect: this.maxHearts > 0 && this.hearts === this.maxHearts && this.time >= this.duration };
  }
  hud() {
    const h = this.maxHearts ? '<span class="hearts">' + '❤️'.repeat(Math.max(0, this.hearts)) + '<span class="lost">' + '❤️'.repeat(Math.max(0, this.maxHearts - this.hearts)) + '</span></span>' : '';
    return `<div class="score">${this.score}</div>${h}<div class="timer ${this.left < 10 ? 'low' : ''}">${Math.ceil(this.left)}</div>${this.combo >= 3 ? `<div class="combo">${this.combo} in a row!</div>` : ''}`;
  }
  dispose() { this.app.stage.scene.remove(this.group); }
}

// A cute five-pointed star with a face
export function starMesh(color = 0xffd93d, size = 0.16) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? size * 0.45 : size;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: size * 0.3, bevelEnabled: true, bevelSize: size * 0.12, bevelThickness: size * 0.12, bevelSegments: 3 });
  geo.center();
  const g = new THREE.Group();
  const m = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ color, emissive: color, emissiveIntensity: 0.35 }));
  m.castShadow = true;
  const o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x5a3a10, side: THREE.BackSide }));
  o.scale.setScalar(1.08); m.add(o);
  g.add(m);
  const eyeM = new THREE.MeshBasicMaterial({ color: 0x3a2410 });
  for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(size * 0.08, 8, 6), eyeM); e.position.set(sx * size * 0.2, size * 0.05, size * 0.3); e.scale.y = 1.4; g.add(e); }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.scale.setScalar(size * 5); g.add(glow);
  return g;
}
