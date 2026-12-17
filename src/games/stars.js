// Star Catcher: stars hang from strings. Touch them! High ones need a jump, low ones a squat.
import * as THREE from '../../lib/three.module.js';
import { Game, starMesh } from './common.js';
import { sfx } from '../audio.js';
import { CHAR_HEIGHT } from '../characters.js';

export class StarCatcher extends Game {
  constructor(app, level) {
    super(app, { duration: 60, level });
    this.stars_ = [];
    this.spawnT = 0.5;
    this.lineMat = new THREE.LineBasicMaterial({ color: 0xfff6d5, transparent: true, opacity: 0.7 });
  }

  spawn() {
    const cx = this.app.character.root.position.x;
    const roll = Math.random();
    let kind, x, y;
    const reachTop = CHAR_HEIGHT * 0.98; // a little above the head
    if (roll < 0.25) { kind = 'high'; x = cx + (Math.random() - 0.5) * 0.8; y = reachTop + 0.22 + Math.random() * 0.12; }
    else if (roll < 0.45) { kind = 'low'; x = cx + (Math.random() < 0.5 ? -1 : 1) * (0.3 + Math.random() * 0.25); y = 0.12 + Math.random() * 0.1; }
    else if (roll < 0.75) { kind = 'side'; x = cx + (Math.random() < 0.5 ? -1 : 1) * (0.55 + Math.random() * 0.25); y = 0.65 + Math.random() * 0.45; }
    else { kind = 'far'; x = (Math.random() - 0.5) * 4.4; y = 0.5 + Math.random() * 0.7; }
    x = THREE.MathUtils.clamp(x, -2.5, 2.5);
    const gold = Math.random() < 0.15;
    const mesh = starMesh(gold ? 0xffb800 : [0xffe066, 0xff9fc6, 0x9be7ff, 0xc5f07a][Math.floor(Math.random() * 4)], gold ? 0.2 : 0.15);
    mesh.position.set(x, y, 0.15);
    mesh.scale.setScalar(0.01);
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, 4, 0.15), new THREE.Vector3(x, y, 0.15)]);
    const line = new THREE.Line(lineGeo, this.lineMat);
    this.group.add(mesh, line);
    this.stars_.push({ mesh, line, x, y, kind, gold, age: 0, life: (kind === 'far' ? 6 : 5) / Math.sqrt(this.level), done: false, phase: Math.random() * 6 });
    this.chances++;
  }

  update(dt) {
    this.time += dt;
    if (this.time >= this.duration) { this.over = true; return; }
    this.spawnT -= dt;
    const live = this.stars_.filter((s) => !s.done).length;
    if (this.spawnT <= 0 && live < 4) { this.spawn(); this.spawnT = (1.7 + Math.random() * 0.6) / this.level; }

    const c = this.app.character.contacts();
    const touchers = [[c.lHand, 0.12], [c.rHand, 0.12], [c.head, 0.2], [c.lFoot, 0.1], [c.rFoot, 0.1]];
    for (const s of this.stars_) {
      s.age += dt;
      const m = s.mesh;
      if (!s.done) {
        const sway = Math.sin(s.age * 2 + s.phase) * 0.04;
        m.position.set(s.x + sway, s.y + Math.sin(s.age * 3 + s.phase) * 0.02, 0.15);
        m.rotation.z = Math.sin(s.age * 2 + s.phase) * 0.25;
        m.scale.setScalar(Math.min(1, s.age * 4) * (s.age > s.life - 1 ? 0.85 + Math.sin(s.age * 20) * 0.15 : 1));
        const pos = s.line.geometry.attributes.position;
        pos.setXYZ(1, m.position.x, m.position.y + 0.12, 0.15); pos.setX(0, s.x); pos.needsUpdate = true;
        const hitBy = touchers.find(([p, r]) => Math.hypot(p.x - m.position.x, p.y - m.position.y) < r + 0.1);
        if (hitBy) {
          s.done = true; s.caught = true; s.age = 0;
          this.app.effects.burst(m.position, s.gold ? 0xffc93c : 0xfff1a8, s.gold ? 60 : 30);
          sfx(s.gold ? 'gold' : 'catch');
          const label = s.gold ? 'Golden!' : s.kind === 'high' ? 'Great jump!' : s.kind === 'low' ? 'Nice squat!' : null;
          this.hit(s.gold ? 30 : s.kind === 'high' || s.kind === 'low' ? 15 : 10, m.position, label);
        } else if (s.age > s.life) {
          s.done = true; s.age = 0; this.combo = 0;
        }
      } else {
        // caught: shrink and spin away; missed: float up and fade
        if (s.caught) { m.scale.multiplyScalar(0.85); m.rotation.y += dt * 12; }
        else { m.position.y += dt * 1.5; m.scale.multiplyScalar(0.96); }
        s.line.visible = false;
        if (s.age > 0.6) { this.group.remove(m, s.line); s.gone = true; }
      }
    }
    this.stars_ = this.stars_.filter((s) => !s.gone);
  }
}
