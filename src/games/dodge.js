// Dodge: things come down the jungle path. Duck under branches, jump over logs, lean away from walls.
import * as THREE from '../../lib/three.module.js';
import { Game } from './common.js';
import { sfx } from '../audio.js';
import { toon } from '../characters.js';

const OUT = new THREE.MeshBasicMaterial({ color: 0x2a1d22, side: THREE.BackSide });
function withOutline(mesh, k = 1.06) { const o = new THREE.Mesh(mesh.geometry, OUT); o.scale.setScalar(k); mesh.add(o); mesh.castShadow = true; return mesh; }

const BAR_BOTTOM = 1.15; // head must get below this
const LOG_R = 0.12;

function makeBranch() {
  const g = new THREE.Group();
  const wood = toon(0x9a6438);
  const bar = withOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 7, 14), wood), 1.08);
  bar.rotation.z = Math.PI / 2; bar.position.y = BAR_BOTTOM + 0.14; g.add(bar);
  const leaf = toon(0x3fae4a);
  for (let i = 0; i < 9; i++) {
    const l = withOutline(new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), leaf));
    l.scale.set(1.3, 0.5, 0.9); l.position.set(-3 + i * 0.75, BAR_BOTTOM + 0.3 + (i % 2) * 0.05, 0.05);
    g.add(l);
  }
  for (const sx of [-1, 1]) {
    const post = withOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, BAR_BOTTOM + 0.5, 12), wood));
    post.position.set(sx * 3.4, (BAR_BOTTOM + 0.5) / 2, 0); g.add(post);
  }
  return g;
}
function makeLog() {
  const g = new THREE.Group();
  const log = withOutline(new THREE.Mesh(new THREE.CylinderGeometry(LOG_R, LOG_R, 6.5, 16), toon(0x8b5a2b)));
  log.rotation.z = Math.PI / 2; log.position.y = LOG_R; g.add(log);
  for (const sx of [-1, 1]) {
    const end = new THREE.Mesh(new THREE.CircleGeometry(LOG_R * 0.9, 16), toon(0xe2b27a));
    end.position.set(sx * 3.26, LOG_R, 0); end.rotation.y = sx * Math.PI / 2; g.add(end);
  }
  g.userData.spin = log;
  return g;
}
function makeWall(side, edge) {
  // a leafy hedge covering one half of the path, from the edge outwards
  const g = new THREE.Group();
  const w = 3.6;
  const hedge = withOutline(new THREE.Mesh(new THREE.BoxGeometry(w, 2.0, 0.4), toon(0x2f9a45)), 1.02);
  hedge.position.set(edge + side * w / 2, 1.0, 0); g.add(hedge);
  const flowers = [0xff6b9a, 0xffe066, 0xffffff];
  for (let i = 0; i < 12; i++) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), toon(flowers[i % 3]));
    f.position.set(edge + side * (0.3 + (i % 4) * 0.85), 0.35 + Math.floor(i / 4) * 0.55, 0.22); g.add(f);
  }
  return g;
}

export class Dodge extends Game {
  constructor(app, level) {
    super(app, { duration: 60, hearts: 3, level });
    this.obs = [];
    this.next = 2.0;
    this.speed = 6.5 * Math.sqrt(level);
    this.lastKind = null;
    this.cue = document.createElement('div');
    this.cue.className = 'cue';
    document.getElementById('fx').appendChild(this.cue);
  }

  spawn() {
    const kinds = ['duck', 'jump', 'lean'].filter((k) => k !== this.lastKind || Math.random() < 0.3);
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    this.lastKind = kind;
    let mesh, side = 0, edge = 0;
    if (kind === 'duck') mesh = makeBranch();
    else if (kind === 'jump') mesh = makeLog();
    else {
      const cx = this.app.character.root.position.x;
      side = Math.abs(cx) > 0.6 ? Math.sign(cx) : Math.random() < 0.5 ? -1 : 1; // cover the side the player is on
      edge = cx - side * 0.05;
      mesh = makeWall(side, edge);
    }
    mesh.position.z = -16;
    this.group.add(mesh);
    this.obs.push({ kind, mesh, side, edge, ok: false, judged: false });
    this.chances++;
  }

  safe(o, c) {
    const m = this.app.motion;
    if (o.kind === 'duck') return c.headTop < BAR_BOTTOM || m.inSquat;
    if (o.kind === 'jump') return c.feetBottom > LOG_R * 0.7 || m.inJump;
    return (c.head.x - o.edge) * o.side < -0.12 && (c.chest.x - o.edge) * o.side < 0.05;
  }

  update(dt) {
    this.time += dt;
    if (this.time >= this.duration && !this.obs.some((o) => !o.judged)) { this.over = true; this.cue.remove(); return; }
    this.next -= dt;
    if (this.next <= 0 && this.time < this.duration - 2) { this.spawn(); this.next = (2.2 + Math.random() * 0.8) / Math.sqrt(this.level); }

    const c = this.app.character.contacts();
    let upcoming = null;
    for (const o of this.obs) {
      o.mesh.position.z += this.speed * dt;
      if (o.mesh.userData.spin) o.mesh.userData.spin.rotation.x += this.speed * dt / LOG_R * 0.3;
      const z = o.mesh.position.z;
      if (!o.judged && z > -0.45 && this.safe(o, c)) o.ok = true;
      if (!o.judged && z > 0.35) {
        o.judged = true;
        const at = new THREE.Vector3(c.head.x, c.headTop + 0.2, 0);
        if (o.ok) { sfx('dodge'); this.app.effects.burst(at, 0x9bf27a, 25); this.hit(10, at, o.kind === 'duck' ? 'Good duck!' : o.kind === 'jump' ? 'Good jump!' : 'Swoosh!'); }
        else { sfx('bonk'); this.miss(at, 'Bonk!'); this.app.character.root.position.z = 0.15; }
      }
      if (!o.judged && z > -14 && (!upcoming || z > upcoming.mesh.position.z)) upcoming = o;
      if (z > 0.5) o.mesh.traverse((m) => { if (m.material && !m.userData.faded) { m.material = m.material.clone(); m.material.transparent = true; m.userData.faded = true; } if (m.material) m.material.opacity = Math.max(0, 1 - (z - 0.5) * 1.5); });
      if (z > 1.2) { this.group.remove(o.mesh); o.gone = true; }
    }
    this.obs = this.obs.filter((o) => !o.gone);
    this.app.character.root.position.z *= 0.9;

    if (upcoming) {
      const k = upcoming.kind;
      const txt = k === 'duck' ? '⬇️ Duck!' : k === 'jump' ? '⬆️ Jump!' : upcoming.side > 0 ? '⬅️ Lean!' : 'Lean! ➡️';
      if (this.cue.dataset.k !== txt) { this.cue.dataset.k = txt; this.cue.textContent = txt; this.cue.classList.remove('pop'); void this.cue.offsetWidth; this.cue.classList.add('pop'); if (upcoming.mesh.position.z > -14) sfx('whoosh'); }
      this.cue.style.opacity = upcoming.mesh.position.z > -3 ? 1 : 0.85;
    } else { this.cue.dataset.k = ''; this.cue.textContent = ''; }
  }

  dispose() { super.dispose(); this.cue.remove(); }
}
