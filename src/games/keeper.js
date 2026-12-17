// Goalkeeper: two animal friends throw balls. Blue balls: stop them with a hand. Orange: with a foot.
import * as THREE from '../../lib/three.module.js';
import { Game } from './common.js';
import { sfx } from '../audio.js';
import { Character, SPECIES_ORDER } from '../characters.js';
import { simPose } from '../sim.js';

const BLUE = 0x3d8bff, ORANGE = 0xff8a1e;

function ballMesh(color) {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(0.13, 24, 16);
  const m = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ color }));
  m.castShadow = true;
  const o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x2a1d22, side: THREE.BackSide })); o.scale.setScalar(1.1);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.131, 0.025, 8, 24), new THREE.MeshToonMaterial({ color: 0xffffff }));
  const band2 = band.clone(); band2.rotation.y = Math.PI / 2;
  m.add(o, band, band2);
  g.add(m);
  return g;
}

export class Goalkeeper extends Game {
  constructor(app, level) {
    super(app, { duration: 60, hearts: 3, level });
    this.balls = [];
    this.next = 2.0;
    // two friends who throw, picked from the other animals
    const others = SPECIES_ORDER.filter((s) => s !== app.character.species);
    this.throwers = [-1, 1].map((side, i) => {
      const ch = new Character(others[(i * 2 + Math.floor(Math.random() * 3)) % others.length]);
      ch.root.scale.setScalar(0.75);
      ch.root.position.set(side * 3.9, 0, -1.4);
      ch.root.rotation.y = -side * 0.6;
      ch.throwSide = side; ch.throwT = 0;
      this.group.add(ch.root);
      return ch;
    });
  }

  throwBall() {
    const side = Math.random() < 0.5 ? -1 : 1;
    const thrower = this.throwers[side < 0 ? 0 : 1];
    thrower.throwT = 0.6;
    const foot = Math.random() < 0.35;
    const cx = this.app.character.root.position.x;
    // aim on the thrower's side of the player so the ball comes "at" them
    const off = foot ? 0.25 + Math.random() * 0.35 : 0.35 + Math.random() * 0.6;
    const T = new THREE.Vector3(THREE.MathUtils.clamp(cx + side * off, -2.6, 2.6), foot ? 0.12 + Math.random() * 0.12 : 0.55 + Math.random() * 0.9, 0.2);
    const S = new THREE.Vector3(side * 3.6, 1.0, -1.2);
    const mesh = ballMesh(foot ? ORANGE : BLUE);
    mesh.position.copy(S);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 8, 32), new THREE.MeshBasicMaterial({ color: foot ? ORANGE : BLUE, transparent: true, opacity: 0.85 }));
    ring.position.copy(T);
    this.group.add(mesh, ring);
    const dur = 1.45 / Math.pow(this.level, 0.6);
    this.balls.push({ mesh, ring, S, T, foot, u: 0, dur, arc: 0.5 + Math.random() * 0.5, state: 'fly', v: null, t: 0 });
    this.chances++;
    sfx('throw');
  }

  ballPos(b, u, out) {
    out.lerpVectors(b.S, b.T, u);
    out.y += b.arc * 4 * u * (1 - u);
    return out;
  }

  update(dt) {
    this.time += dt;
    if (this.time >= this.duration) { this.over = true; return; }
    this.next -= dt;
    const flying = this.balls.filter((b) => b.state === 'fly').length;
    if (this.next <= 0 && flying < (this.level > 1.2 ? 3 : 2)) { this.throwBall(); this.next = (1.5 + Math.random() * 0.8) / this.level; }

    for (const t of this.throwers) {
      t.throwT = Math.max(0, t.throwT - dt);
      const throwing = t.throwT > 0;
      const s = { armL: 0.3, armR: 0.3, elbowL: 0.2, elbowR: 0.2, squat: 0, jump: 0, x: 0, lean: 0 };
      if (throwing) { const k = t.throwT / 0.6; if (t.throwSide < 0) s.armR = 0.5 + k * 2.4; else s.armL = 0.5 + k * 2.4; }
      else { s.armL = s.armR = 0.4 + Math.sin(this.time * 3 + t.throwSide) * 0.15; }
      t.pose(simPose(s), { lift: 0, x: t.throwSide * 3.9 });
      t.root.position.z = -1.4;
      t.animate(dt);
    }

    const c = this.app.character.contacts();
    const right = (b) => (b.foot ? [c.lFoot, c.rFoot] : [c.lHand, c.rHand]);
    const any = [c.lHand, c.rHand, c.lFoot, c.rFoot, c.head];
    for (const b of this.balls) {
      b.t += dt;
      if (b.state === 'fly') {
        b.u += dt / b.dur;
        this.ballPos(b, b.u, b.mesh.position);
        b.mesh.rotation.z -= dt * 10 * Math.sign(b.S.x);
        b.ring.scale.setScalar(1 + Math.sin(b.t * 10) * 0.08);
        b.ring.material.opacity = Math.min(0.85, b.u * 2);
        if (b.u > 0.6 && b.u < 1.12) {
          const p = b.mesh.position;
          const near = (q, r) => Math.hypot(q.x - p.x, q.y - p.y) < r;
          const good = right(b).some((q) => near(q, 0.22));
          const ok = !good && any.some((q) => near(q, 0.18));
          if (good || ok) {
            b.state = 'blocked'; b.t = 0;
            b.v = new THREE.Vector3(-Math.sign(b.S.x) * -1.5, 2.5, -3);
            this.app.effects.burst(p, b.foot ? 0xffb36b : 0x9cc8ff, 30);
            sfx('block');
            this.hit(good ? 15 : 5, p, good ? (b.foot ? 'Great kick!' : 'Great save!') : 'Saved!');
          }
        }
        if (b.state === 'fly' && b.u > 1.12) {
          b.state = 'missed'; b.t = 0;
          this.miss(b.T, 'GOAL! 😮');
          b.from = b.mesh.position.clone();
        }
      } else if (b.state === 'blocked') {
        b.v.y -= 9 * dt;
        b.mesh.position.addScaledVector(b.v, dt);
        b.mesh.rotation.x += dt * 8;
        b.ring.visible = false;
        if (b.t > 1.2) b.gone = true;
      } else if (b.state === 'missed') {
        // the ball flies past into the net behind
        const k = Math.min(1, b.t / 0.35);
        b.mesh.position.set(b.from.x * (1 - k * 0.3), b.from.y, b.from.z + (-2.1 - b.from.z) * k);
        b.ring.visible = false;
        if (k === 1 && !b.netHit) { b.netHit = true; this.app.effects.burst(b.mesh.position, 0xffffff, 20, 1.5); }
        if (b.t > 1.2) b.gone = true;
      }
      if (b.gone) this.group.remove(b.mesh, b.ring);
    }
    this.balls = this.balls.filter((b) => !b.gone);
  }
}
