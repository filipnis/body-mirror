// Cute animal characters, built from simple rounded shapes, that copy the player's pose.
import * as THREE from '../lib/three.module.js';
import { LM } from './tracker.js';

// ---------- shared look ----------
const gradient = (() => {
  const data = new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 235, 235, 235, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
export const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: gradient, ...extra });
const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x2a1d22, side: THREE.BackSide });
const sph = new THREE.SphereGeometry(1, 32, 20);
const capsuleCache = new Map();
const capsule = (r, len) => {
  const k = `${r}|${len}`;
  if (!capsuleCache.has(k)) {
    const g = new THREE.CapsuleGeometry(r, len, 8, 20);
    g.translate(0, len / 2, 0); // starts at the joint, points along +Y
    capsuleCache.set(k, g);
  }
  return capsuleCache.get(k);
};

function part(geo, mat, { outline = 0.035, shadow = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadow;
  if (outline) {
    const o = new THREE.Mesh(geo, OUTLINE);
    o.scale.setScalar(1 + outline);
    o.userData.outline = true;
    m.add(o);
  }
  return m;
}
function ball(r, mat, pos, scale = [1, 1, 1], opts) {
  const m = part(sph, mat, opts);
  m.scale.set(r * scale[0], r * scale[1], r * scale[2]);
  if (pos) m.position.set(...pos);
  return m;
}
// Outline thickness on a scaled sphere is relative, so this keeps it visually even
function setOutline(m, worldThickness) {
  for (const c of m.children) if (c.userData.outline) {
    const s = m.scale;
    c.scale.set(1 + worldThickness / s.x, 1 + worldThickness / s.y, 1 + worldThickness / s.z);
  }
}

// ---------- the animals ----------
export const SPECIES = {
  puppy:   { name: 'Puppy',   stars: 0,  fur: 0xe0a560, belly: 0xfff1dc, dark: 0x8b5a2b, ears: 'floppy', tail: 'wag',   muzzle: true },
  kitten:  { name: 'Kitten',  stars: 3,  fur: 0xa9b6cc, belly: 0xf4f1f7, dark: 0x6d7a92, inner: 0xffb3c6, ears: 'pointy', tail: 'long', muzzle: true, whiskers: true },
  bunny:   { name: 'Bunny',   stars: 8,  fur: 0xf6e9f1, belly: 0xffffff, dark: 0xd9b8cc, inner: 0xff9fbf, ears: 'long',   tail: 'pom',  muzzle: true, teeth: true },
  panda:   { name: 'Panda',   stars: 15, fur: 0xfafafa, belly: 0xffffff, dark: 0x2b2b33, limbs: 0x2b2b33, ears: 'round', tail: 'pom', muzzle: true, patches: true },
  fox:     { name: 'Fox',     stars: 25, fur: 0xf27b2e, belly: 0xfff4ea, dark: 0x3a2a26, ears: 'pointy', inner: 0x3a2a26, tail: 'bushy', muzzle: true },
  bloop:   { name: 'Bloop',   stars: 35, fur: 0xff8fc8, belly: 0xffc4e1, dark: 0xd05a98, ears: 'none',   tail: 'none', blob: true, rainbowBody: true },
  unicorn: { name: 'Unicorn', stars: 50, fur: 0xfbf7ff, belly: 0xffffff, dark: 0xc9b8e8, inner: 0xffc6e5, ears: 'pointy', tail: 'rainbow', muzzle: true, horn: true, mane: true },
};
export const SPECIES_ORDER = Object.keys(SPECIES);

export const ACCESSORIES = {
  none:    { name: 'Nothing' },
  party:   { name: 'Party hat',    badge: 'firstRound' },
  flowers: { name: 'Flower crown', badge: 'stars10' },
  cape:    { name: 'Hero cape',    badge: 'jumps100' },
  crown:   { name: 'Gold crown',   badge: 'perfect' },
};

// Body proportions (metres-ish). Cartoon: big head, short legs.
const P = {
  spine: 0.36, neck: 0.04, headR: 0.25, shHalf: 0.16, hipHalf: 0.1,
  upperArm: 0.2, foreArm: 0.18, armR: 0.065, pawR: 0.075,
  thigh: 0.22, shin: 0.2, legR: 0.08, footR: 0.08,
};
export const CHAR_HEIGHT = P.thigh + P.shin + P.footR + P.spine + P.neck + P.headR * 2; // ~1.35

const REST = {
  // directions in character space (x right on screen, y up, z toward viewer)
  lUpper: new THREE.Vector3(-0.25, -1, 0.05).normalize(), lFore: new THREE.Vector3(-0.15, -1, 0.15).normalize(),
  rUpper: new THREE.Vector3(0.25, -1, 0.05).normalize(), rFore: new THREE.Vector3(0.15, -1, 0.15).normalize(),
  lThigh: new THREE.Vector3(-0.08, -1, 0).normalize(), lShin: new THREE.Vector3(-0.02, -1, 0).normalize(),
  rThigh: new THREE.Vector3(0.08, -1, 0).normalize(), rShin: new THREE.Vector3(0.02, -1, 0).normalize(),
};
const UP = new THREE.Vector3(0, 1, 0);
const v3 = () => new THREE.Vector3();

export class Character {
  constructor(speciesId = 'puppy', accessory = 'none') {
    this.root = new THREE.Group();
    this.model = new THREE.Group();
    this.root.add(this.model);
    this.t = Math.random() * 10;
    this.blink = 0;
    // joint positions in model space, updated every frame
    this.j = {};
    for (const k of ['pelvis', 'chest', 'head', 'lSh', 'rSh', 'lEl', 'rEl', 'lWr', 'rWr', 'lHip', 'rHip', 'lKnee', 'rKnee', 'lAnk', 'rAnk']) this.j[k] = v3();
    this.dirs = Object.fromEntries(Object.entries(REST).map(([k, v]) => [k, v.clone()]));
    this.spineDir = UP.clone();
    this.side = new THREE.Vector3(1, 0, 0);
    this.hipSide = new THREE.Vector3(1, 0, 0);
    this.headUp = UP.clone();
    this.headSide = new THREE.Vector3(1, 0, 0);
    this.build(speciesId, accessory);
    this.pose(null, { lift: 0, x: 0 });
  }

  build(speciesId, accessory) {
    this.model.clear();
    this.species = speciesId;
    this.accessory = accessory;
    const S = SPECIES[speciesId];
    this.S = S;
    const fur = toon(S.fur), belly = toon(S.belly), dark = toon(S.dark);
    const limb = S.limbs ? toon(S.limbs) : fur;
    this.furMat = fur;
    const m = this.model;

    // torso: an egg
    this.torso = ball(1, fur, null, [1, 1, 1]);
    this.torso.scale.set(S.blob ? 0.27 : 0.22, S.blob ? 0.34 : 0.27, S.blob ? 0.25 : 0.2);
    setOutline(this.torso, 0.012);
    this.bellyMesh = ball(1, belly, null, [1, 1, 1], { outline: 0 });
    this.bellyMesh.scale.set(S.blob ? 0.2 : 0.16, S.blob ? 0.24 : 0.19, 0.1);
    m.add(this.torso, this.bellyMesh);

    // limbs
    this.segs = {};
    const seg = (k, r, len, mat) => { const p = part(capsule(r, len), mat, { outline: 0.06 }); this.segs[k] = p; m.add(p); };
    seg('lUpper', P.armR, P.upperArm, limb); seg('lFore', P.armR * 0.92, P.foreArm, limb);
    seg('rUpper', P.armR, P.upperArm, limb); seg('rFore', P.armR * 0.92, P.foreArm, limb);
    seg('lThigh', P.legR, P.thigh, limb); seg('lShin', P.legR * 0.92, P.shin, limb);
    seg('rThigh', P.legR, P.thigh, limb); seg('rShin', P.legR * 0.92, P.shin, limb);
    const pawMat = S.limbs ? limb : belly;
    this.lPaw = ball(P.pawR, pawMat); this.rPaw = ball(P.pawR, pawMat);
    setOutline(this.lPaw, 0.01); setOutline(this.rPaw, 0.01);
    this.lFoot = ball(1, pawMat); this.rFoot = ball(1, pawMat);
    for (const f of [this.lFoot, this.rFoot]) { f.scale.set(P.footR * 1.1, P.footR * 0.75, P.footR * 1.5); setOutline(f, 0.01); }
    m.add(this.lPaw, this.rPaw, this.lFoot, this.rFoot);

    // head
    this.headGroup = new THREE.Group();
    m.add(this.headGroup);
    const H = this.headGroup;
    const R = P.headR;
    const skull = ball(R, fur, null, S.blob ? [0.95, 1.05, 0.95] : [1.05, 0.95, 1]);
    setOutline(skull, 0.012);
    H.add(skull);
    this.skull = skull;
    if (S.muzzle) {
      const mz = ball(R * 0.45, belly, [0, -R * 0.32, R * 0.72], [1.15, 0.8, 0.8], { outline: 0 });
      H.add(mz);
      H.add(ball(R * 0.13, toon(0x2a1d22), [0, -R * 0.2, R * 1.04], [1.2, 0.85, 0.9], { outline: 0 }));
      if (S.teeth) H.add(ball(R * 0.08, toon(0xffffff), [0, -R * 0.52, R * 0.98], [1.3, 1.2, 0.5], { outline: 0 }));
    } else {
      // blob smile
      const smile = new THREE.Mesh(new THREE.TorusGeometry(R * 0.18, R * 0.035, 8, 20, Math.PI), toon(0x7a2a4f));
      smile.rotation.z = Math.PI; smile.position.set(0, -R * 0.25, R * 0.96);
      H.add(smile);
    }
    if (S.patches) for (const sx of [-1, 1]) {
      const p = ball(R * 0.24, toon(S.dark), [sx * R * 0.38, R * 0.05, R * 0.82], [0.9, 1.15, 0.5], { outline: 0 });
      p.rotation.z = sx * 0.5; H.add(p);
    }
    // eyes
    this.eyes = [];
    for (const sx of [-1, 1]) {
      const eye = new THREE.Group();
      eye.position.set(sx * R * 0.36, R * 0.08, R * 0.86);
      eye.add(ball(R * 0.15, new THREE.MeshStandardMaterial({ color: 0x1a1216, roughness: 0.25 }), null, [0.85, 1, 0.6], { outline: 0 }));
      eye.add(ball(R * 0.05, new THREE.MeshBasicMaterial({ color: 0xffffff }), [R * 0.04, R * 0.06, R * 0.08], [1, 1, 1], { outline: 0 }));
      H.add(eye);
      this.eyes.push(eye);
      H.add(ball(R * 0.11, toon(0xff8fa8, { transparent: true, opacity: 0.7 }), [sx * R * 0.6, -R * 0.22, R * 0.72], [1, 0.65, 0.4], { outline: 0 }));
    }
    if (S.whiskers) {
      const wm = new THREE.LineBasicMaterial({ color: 0x4a3a40 });
      for (const sx of [-1, 1]) for (const dy of [-0.02, 0.03]) {
        const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(sx * R * 0.35, -R * 0.3 + dy, R * 0.95), new THREE.Vector3(sx * R * 0.95, -R * 0.25 + dy * 3, R * 0.75)]);
        H.add(new THREE.Line(g, wm));
      }
    }
    // ears
    this.earL = new THREE.Group(); this.earR = new THREE.Group();
    const inner = toon(S.inner ?? S.belly);
    for (const [sx, g] of [[-1, this.earL], [1, this.earR]]) {
      if (S.ears === 'floppy') {
        g.position.set(sx * R * 0.92, R * 0.4, -R * 0.05);
        const e = ball(R * 0.45, dark, [sx * R * 0.12, -R * 0.42, 0], [0.42, 1, 0.3]);
        e.rotation.z = sx * 0.3; setOutline(e, 0.01); g.add(e);
      } else if (S.ears === 'pointy') {
        g.position.set(sx * R * 0.55, R * 0.78, 0);
        g.rotation.z = -sx * 0.35;
        const cone = part(new THREE.ConeGeometry(R * 0.3, R * 0.6, 16), fur, { outline: 0.08 });
        cone.position.y = R * 0.2; cone.scale.z = 0.5; g.add(cone);
        const ci = new THREE.Mesh(new THREE.ConeGeometry(R * 0.18, R * 0.4, 12), inner);
        ci.position.set(0, R * 0.15, R * 0.06); ci.scale.z = 0.4; g.add(ci);
      } else if (S.ears === 'long') {
        g.position.set(sx * R * 0.35, R * 0.8, 0);
        g.rotation.z = -sx * 0.15;
        const e = ball(R * 0.6, fur, [0, R * 0.55, 0], [0.32, 1, 0.18]); setOutline(e, 0.01); g.add(e);
        g.add(ball(R * 0.45, inner, [0, R * 0.55, R * 0.06], [0.2, 0.9, 0.1], { outline: 0 }));
      } else if (S.ears === 'round') {
        g.position.set(sx * R * 0.7, R * 0.7, -R * 0.1);
        const e = ball(R * 0.3, dark, null, [1, 1, 0.55]); setOutline(e, 0.01); g.add(e);
      }
      H.add(g);
    }
    if (S.horn) {
      const horn = part(new THREE.ConeGeometry(R * 0.16, R * 1.0, 16), toon(0xffd166), { outline: 0.08 });
      horn.position.set(0, R * 1.12, R * 0.45); horn.rotation.x = 0.45; H.add(horn);
    }
    if (S.mane) {
      const cols = [0xff6b9a, 0xffb347, 0xffe066, 0x7bd389, 0x6ec6ff, 0xb39ddb];
      for (let i = 0; i < 8; i++) {
        const a = 0.35 + i * 0.32; // from the forehead over the top to the back of the neck
        const x = (i % 2 ? 1 : -1) * R * (0.45 + i * 0.03);
        H.add(ball(R * 0.24, toon(cols[i % cols.length]), [x, Math.cos(a) * R * 1.0, Math.sin(a) * -R * 1.0 + R * 0.25], [1, 1, 1]));
      }
    }
    if (S.blob) {
      this.antenna = ball(R * 0.12, toon(0xffe066), [0, R * 1.35, 0]);
      H.add(this.antenna);
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.025, R * 0.025, R * 0.4), toon(S.dark));
      stalk.position.set(0, R * 1.12, 0); H.add(stalk);
    }

    // tail
    this.tail = new THREE.Group();
    m.add(this.tail);
    if (S.tail === 'wag') {
      const t = part(capsule(0.04, 0.18), fur, { outline: 0.08 }); t.rotation.x = -0.9; this.tail.add(t);
    } else if (S.tail === 'long') {
      for (let i = 0; i < 7; i++) this.tail.add(ball(0.045 - i * 0.002, i === 6 ? dark : fur, [Math.sin(i * 0.6) * 0.05, i * 0.05, -0.02 - i * 0.04]));
    } else if (S.tail === 'pom') {
      this.tail.add(ball(0.075, S.patches ? dark : toon(0xffffff)));
    } else if (S.tail === 'bushy') {
      const t = ball(0.1, fur, [0, 0.08, -0.12], [0.9, 1.6, 0.9]); t.rotation.x = -0.8; this.tail.add(t);
      const tip = ball(0.07, toon(0xffffff), [0, 0.2, -0.24], [1, 1.2, 1]); this.tail.add(tip);
    } else if (S.tail === 'rainbow') {
      [0xff6b9a, 0xffb347, 0xffe066, 0x7bd389, 0x6ec6ff].forEach((c, i) => this.tail.add(ball(0.06, toon(c), [0, -i * 0.05, -0.05 - i * 0.04])));
    }

    // accessory
    this.cape = null;
    if (accessory === 'party') {
      const hat = new THREE.Group();
      const cone = part(new THREE.ConeGeometry(R * 0.4, R * 0.9, 24), toon(0x6ec6ff), { outline: 0.05 });
      cone.position.y = R * 0.45; hat.add(cone);
      hat.add(ball(R * 0.12, toon(0xffe066), [0, R * 0.95, 0]));
      for (let i = 0; i < 3; i++) {
        const dot = ball(R * 0.06, toon(0xff6b9a), null, [1, 1, 0.5], { outline: 0 });
        dot.position.set(Math.sin(i * 2.1) * R * 0.28, R * (0.2 + i * 0.18), Math.cos(i * 2.1) * R * (0.28 - i * 0.05));
        hat.add(dot);
      }
      hat.position.set(R * 0.15, R * 0.85, 0); hat.rotation.z = -0.25;
      H.add(hat);
    } else if (accessory === 'crown') {
      const crown = new THREE.Group();
      const gold = toon(0xffc93c);
      const band = part(new THREE.CylinderGeometry(R * 0.42, R * 0.42, R * 0.22, 24, 1, true), gold, { outline: 0.04 });
      band.material = gold; band.material.side = THREE.DoubleSide; crown.add(band);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const sp = part(new THREE.ConeGeometry(R * 0.08, R * 0.25, 8), gold, { outline: 0.08 });
        sp.position.set(Math.sin(a) * R * 0.38, R * 0.2, Math.cos(a) * R * 0.38); crown.add(sp);
        crown.add(ball(R * 0.045, toon(0xff4d6d), [Math.sin(a) * R * 0.43, 0, Math.cos(a) * R * 0.43], [1, 1, 1], { outline: 0 }));
      }
      crown.position.y = R * 0.95; H.add(crown);
    } else if (accessory === 'flowers') {
      const cols = [0xff6b9a, 0xffe066, 0xb39ddb, 0xffffff, 0xff9f68];
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        H.add(ball(R * 0.1, toon(cols[i % cols.length]), [Math.sin(a) * R * 0.72, R * 0.72, Math.cos(a) * R * 0.72], [1, 0.7, 1], { outline: 0 }));
      }
    } else if (accessory === 'cape') {
      const g = new THREE.PlaneGeometry(0.42, 0.55, 6, 8);
      g.translate(0, -0.275, 0);
      this.cape = new THREE.Mesh(g, toon(0xe63946, { side: THREE.DoubleSide }));
      this.cape.castShadow = true;
      this.capeBase = g.attributes.position.array.slice();
      m.add(this.cape);
    }
  }

  setSpecies(id, accessory = this.accessory) { this.build(id, accessory); }

  /** body: from Tracker (or null for idle), motion: {lift (fraction of body height), x (world x)} */
  pose(body, motion) {
    const d = this.dirs;
    const k = 0.7;
    if (body) {
      const w = body.world;
      const P3 = (i) => new THREE.Vector3(w[i].x, w[i].y, w[i].z);
      const dir = (a, b, rest, out) => {
        const vis = Math.min(w[a].v, w[b].v);
        const t = P3(b).sub(P3(a)).normalize();
        if (vis < 0.5) t.lerp(rest, 1 - vis / 0.5).normalize();
        out.lerp(t, k).normalize();
      };
      dir(LM.lSh, LM.lEl, REST.lUpper, d.lUpper); dir(LM.lEl, LM.lWr, REST.lFore, d.lFore);
      dir(LM.rSh, LM.rEl, REST.rUpper, d.rUpper); dir(LM.rEl, LM.rWr, REST.rFore, d.rFore);
      dir(LM.lHip, LM.lKnee, REST.lThigh, d.lThigh); dir(LM.lKnee, LM.lAnk, REST.lShin, d.lShin);
      dir(LM.rHip, LM.rKnee, REST.rThigh, d.rThigh); dir(LM.rKnee, LM.rAnk, REST.rShin, d.rShin);
      const mid = (a, b) => P3(a).add(P3(b)).multiplyScalar(0.5);
      const hip = mid(LM.lHip, LM.rHip), sh = mid(LM.lSh, LM.rSh), ears = mid(LM.lEar, LM.rEar);
      this.spineDir.lerp(sh.clone().sub(hip).normalize(), k).normalize();
      this.side.lerp(P3(LM.rSh).sub(P3(LM.lSh)).normalize(), k).normalize();
      this.hipSide.lerp(P3(LM.rHip).sub(P3(LM.lHip)).normalize(), k).normalize();
      this.headUp.lerp(ears.clone().sub(sh).normalize(), k).normalize();
      this.headSide.lerp(P3(LM.rEar).sub(P3(LM.lEar)).normalize(), k).normalize();
    } else {
      // idle: ease back to rest and breathe
      for (const key of Object.keys(REST)) d[key].lerp(REST[key], 0.08).normalize();
      this.spineDir.lerp(UP, 0.08).normalize();
      this.side.lerp(new THREE.Vector3(1, 0, 0), 0.08).normalize();
      this.hipSide.lerp(new THREE.Vector3(1, 0, 0), 0.08).normalize();
      this.headUp.lerp(UP, 0.08).normalize();
      this.headSide.lerp(new THREE.Vector3(1, 0, 0), 0.08).normalize();
    }

    // ---- joints (model space, pelvis at origin) ----
    const J = this.j;
    J.pelvis.set(0, 0, 0);
    J.chest.copy(this.spineDir).multiplyScalar(P.spine);
    J.lSh.copy(J.chest).addScaledVector(this.side, -P.shHalf);
    J.rSh.copy(J.chest).addScaledVector(this.side, P.shHalf);
    J.lEl.copy(J.lSh).addScaledVector(d.lUpper, P.upperArm);
    J.rEl.copy(J.rSh).addScaledVector(d.rUpper, P.upperArm);
    J.lWr.copy(J.lEl).addScaledVector(d.lFore, P.foreArm);
    J.rWr.copy(J.rEl).addScaledVector(d.rFore, P.foreArm);
    J.lHip.copy(this.hipSide).multiplyScalar(-P.hipHalf);
    J.rHip.copy(this.hipSide).multiplyScalar(P.hipHalf);
    J.lKnee.copy(J.lHip).addScaledVector(d.lThigh, P.thigh);
    J.rKnee.copy(J.rHip).addScaledVector(d.rThigh, P.thigh);
    J.lAnk.copy(J.lKnee).addScaledVector(d.lShin, P.shin);
    J.rAnk.copy(J.rKnee).addScaledVector(d.rShin, P.shin);
    J.head.copy(J.chest).addScaledVector(this.headUp, P.neck + P.headR * 0.9);

    // ---- place meshes ----
    const place = (mesh, a, dirv) => { mesh.position.copy(a); mesh.quaternion.setFromUnitVectors(UP, dirv); };
    place(this.segs.lUpper, J.lSh, d.lUpper); place(this.segs.lFore, J.lEl, d.lFore);
    place(this.segs.rUpper, J.rSh, d.rUpper); place(this.segs.rFore, J.rEl, d.rFore);
    place(this.segs.lThigh, J.lHip, d.lThigh); place(this.segs.lShin, J.lKnee, d.lShin);
    place(this.segs.rThigh, J.rHip, d.rThigh); place(this.segs.rShin, J.rKnee, d.rShin);
    this.lPaw.position.copy(J.lWr).addScaledVector(d.lFore, P.pawR * 0.4);
    this.rPaw.position.copy(J.rWr).addScaledVector(d.rFore, P.pawR * 0.4);

    // torso basis
    const fwd = v3().crossVectors(this.side, this.spineDir).normalize();
    if (fwd.z < 0) fwd.negate(); // the character always faces the viewer
    const xAxis = v3().crossVectors(this.spineDir, fwd).normalize();
    const torsoM = new THREE.Matrix4().makeBasis(xAxis, this.spineDir, fwd);
    this.torso.position.copy(J.chest).multiplyScalar(0.45);
    this.torso.quaternion.setFromRotationMatrix(torsoM);
    this.bellyMesh.position.copy(this.torso.position).addScaledVector(fwd, this.S.blob ? 0.12 : 0.115).addScaledVector(this.spineDir, -0.02);
    this.bellyMesh.quaternion.copy(this.torso.quaternion);

    // feet point forward along the floor
    const flatFwd = v3(fwd.x, 0, fwd.z).normalize();
    const footQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), flatFwd);
    for (const [f, a] of [[this.lFoot, J.lAnk], [this.rFoot, J.rAnk]]) {
      f.position.copy(a).addScaledVector(flatFwd, P.footR * 0.5);
      f.position.y -= P.footR * 0.1;
      f.quaternion.copy(footQ);
    }

    // head basis
    const hf = v3().crossVectors(this.headSide, this.headUp).normalize();
    if (hf.z < 0.2) { hf.z = 0.2; hf.normalize(); }
    const hx = v3().crossVectors(this.headUp, hf).normalize();
    const hu = v3().crossVectors(hf, hx).normalize();
    this.headGroup.position.copy(J.head);
    this.headGroup.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(hx, hu, hf));

    // tail behind the pelvis
    this.tail.position.copy(J.pelvis).addScaledVector(fwd, -0.19).addScaledVector(this.spineDir, 0.02);
    this.tail.quaternion.copy(this.torso.quaternion);

    if (this.cape) {
      this.cape.position.copy(J.chest).addScaledVector(fwd, -0.13).addScaledVector(this.spineDir, 0.02);
      this.cape.quaternion.copy(this.torso.quaternion);
    }

    // ---- put the feet on the floor, then add the jump ----
    const minY = Math.min(J.lAnk.y, J.rAnk.y) - P.footR * 0.85;
    const jump = Math.min(0.8, (motion?.lift || 0) * CHAR_HEIGHT * 1.6);
    const targetY = (-minY + jump) * this.root.scale.y;
    this.root.position.y = this._hasY ? this.root.position.y + (targetY - this.root.position.y) * 0.6 : targetY;
    this._hasY = true;
    this.root.position.x += ((motion?.x ?? 0) - this.root.position.x) * 0.35;
  }

  /** Ouch! Stagger, flash red and show dizzy stars for a moment */
  hurt() {
    this.hurtT = 1.4;
    if (!this.dizzy) {
      this.dizzy = new THREE.Group();
      const sm = new THREE.MeshBasicMaterial({ color: 0xffe066, side: THREE.DoubleSide });
      const shape = new THREE.Shape();
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.025 : 0.06; const a = Math.PI / 2 + i * Math.PI / 5; i ? shape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : shape.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      const g = new THREE.ShapeGeometry(shape);
      for (let i = 0; i < 4; i++) { const st = new THREE.Mesh(g, sm); st.userData.a = (i / 4) * Math.PI * 2; this.dizzy.add(st); }
      this.dizzy.position.y = P.headR * 1.25;
    }
    this.headGroup.add(this.dizzy);
  }

  /** Per-frame cute animation (blink, tail wag, cape sway, colour shift) */
  animate(dt) {
    this.t += dt;
    const t = this.t;
    if (this.hurtT > 0) {
      this.hurtT -= dt;
      const k = Math.max(0, this.hurtT / 1.4);
      this.model.rotation.z = Math.sin(t * 18) * 0.12 * k;
      this.model.position.z = -0.25 * Math.sin(Math.min(1, (1.4 - this.hurtT) * 4) * Math.PI) * k;
      this.furMat.emissive.setRGB(0.6 * k * (Math.sin(t * 30) > 0 ? 1 : 0.3), 0, 0);
      this.dizzy.children.forEach((st) => { const a = st.userData.a + t * 5; st.position.set(Math.cos(a) * P.headR * 0.9, Math.sin(a * 2) * 0.03, Math.sin(a) * P.headR * 0.9); st.lookAt(st.position.clone().multiplyScalar(3)); });
      if (this.hurtT <= 0) { this.headGroup.remove(this.dizzy); this.model.rotation.z = 0; this.model.position.z = 0; this.furMat.emissive.setRGB(0, 0, 0); }
    }
    this.blink -= dt;
    if (this.blink < -3 - Math.random() * 2) this.blink = 0.12;
    const s = this.blink > 0 ? 0.15 : 1;
    for (const e of this.eyes) e.scale.y = s;
    if (this.S.tail === 'wag' || this.S.tail === 'bushy') this.tail.rotation.z = Math.sin(t * 9) * 0.5;
    if (this.S.tail === 'long') this.tail.rotation.z = Math.sin(t * 2.5) * 0.25;
    if (this.S.ears === 'floppy') { this.earL.rotation.z = Math.sin(t * 3) * 0.08; this.earR.rotation.z = -Math.sin(t * 3) * 0.08; }
    if (this.S.ears === 'long') { this.earL.rotation.x = Math.sin(t * 2) * 0.08; this.earR.rotation.x = Math.sin(t * 2 + 1) * 0.08; }
    if (this.antenna) this.antenna.position.x = Math.sin(t * 4) * 0.02;
    if (this.S.rainbowBody) this.furMat.color.setHSL((0.88 + Math.sin(t * 0.25) * 0.12 + 1) % 1, 0.95, 0.7);
    if (this.cape) {
      const p = this.cape.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = this.capeBase[i * 3 + 1];
        p.array[i * 3 + 2] = this.capeBase[i * 3 + 2] + Math.sin(t * 4 + y * 8 + this.capeBase[i * 3] * 4) * 0.025 * -y * 3 - (-y) * 0.12;
      }
      p.needsUpdate = true;
    }
  }

  /** World positions of the parts that can touch things in the games */
  contacts() {
    this.root.updateMatrixWorld(true);
    const w = (v) => v.clone().applyMatrix4(this.model.matrixWorld);
    const J = this.j;
    return {
      lHand: w(this.lPaw.position), rHand: w(this.rPaw.position),
      lFoot: w(this.lFoot.position), rFoot: w(this.rFoot.position),
      head: w(J.head), headR: P.headR,
      headTop: w(J.head).y + P.headR,
      feetBottom: Math.min(w(J.lAnk).y, w(J.rAnk).y) - P.footR * 0.85,
      chest: w(J.chest), pelvis: w(J.pelvis),
    };
  }
}

export const PROPORTIONS = P;
