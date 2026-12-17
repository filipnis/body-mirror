// Renderer, camera, lights and the three cartoon worlds.
import * as THREE from '../lib/three.module.js';
import { toon } from './characters.js';
import { EffectComposer } from '../lib/post/EffectComposer.js';
import { RenderPass } from '../lib/post/RenderPass.js';
import { UnrealBloomPass } from '../lib/post/UnrealBloomPass.js';
import { OutputPass } from '../lib/post/OutputPass.js';

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 200);
  camera.position.set(0, 1.1, 4.7);
  camera.lookAt(0, 0.82, 0);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x6a8a5a, 1.2);
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -3, near: 1, far: 30 });
  sun.shadow.bias = -0.0005;
  scene.add(hemi, sun, sun.target);

  const resize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the play area (about 6.5 m wide) in view on any screen shape
    camera.fov = camera.aspect < 1.5 ? 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(20)) * 1.6 / camera.aspect) * 180 / Math.PI : 40;
    camera.updateProjectionMatrix();
  };
  // soft glow on bright things (stars, sun, fireflies)
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.45, 0.97);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  let useBloom = true;
  const resize2 = () => { resize(); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(window.innerWidth, window.innerHeight); };
  window.addEventListener('resize', resize2);
  resize2();
  return {
    renderer, scene, camera, hemi, sun,
    shakeT: 0, shakeAmp: 0,
    shake(amp = 0.12, time = 0.5) { this.shakeAmp = amp; this.shakeT = time; this.shakeTotal = time; },
    render(dt = 0.016) {
      let saved = null;
      if (this.shakeT > 0) {
        this.shakeT -= dt;
        const a = this.shakeAmp * Math.max(0, this.shakeT / this.shakeTotal);
        saved = camera.position.clone();
        camera.position.x += (Math.random() - 0.5) * 2 * a;
        camera.position.y += (Math.random() - 0.5) * 2 * a;
      }
      if (useBloom) composer.render(); else renderer.render(scene, camera);
      if (saved) camera.position.copy(saved);
    },
    setBloom(on) { useBloom = on; },
  };
}

// ---------- building blocks ----------
function skyDome(top, horizon, bottom) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, horizon: { value: new THREE.Color(horizon) }, bottom: { value: new THREE.Color(bottom) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; varying vec3 vP;
      void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(horizon, top, pow(clamp(h*1.6,0.0,1.0), 0.7)) : mix(horizon, bottom, clamp(-h*4.0,0.0,1.0));
      gl_FragColor = vec4(c, 1.0); }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 16), mat);
  m.renderOrder = -1;
  return m;
}

const OUT = new THREE.MeshBasicMaterial({ color: 0x2a1d22, side: THREE.BackSide });
function blob(r, mat, x, y, z, sx = 1, sy = 1, sz = 1, outline = true) {
  const g = new THREE.SphereGeometry(1, 24, 16);
  const m = new THREE.Mesh(g, mat);
  m.scale.set(r * sx, r * sy, r * sz);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  if (outline) { const o = new THREE.Mesh(g, OUT); o.scale.setScalar(1 + 0.04 / r); m.add(o); }
  return m;
}

function ground(color, radius = 40) {
  const g = new THREE.Mesh(new THREE.CircleGeometry(radius, 64), toon(color));
  g.rotation.x = -Math.PI / 2;
  g.receiveShadow = true;
  return g;
}

function hills(group, colors, z0 = -22) {
  for (let i = 0; i < 9; i++) {
    const x = -30 + i * 7.5 + Math.sin(i * 3.1) * 2;
    const r = 5 + (i % 3) * 2;
    group.add(blob(r, toon(colors[i % colors.length]), x, -r * 0.55, z0 - (i % 2) * 6, 1.4, 0.9, 1, false));
  }
}

function tree(x, z, s = 1, leaf = 0x5fbf5a, trunk = 0x8a5a3b) {
  const g = new THREE.Group();
  const t = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.2, 10), toon(trunk));
  t.position.y = 0.6; t.castShadow = true; g.add(t);
  const lm = toon(leaf);
  g.add(blob(0.75, lm, 0, 1.6, 0));
  g.add(blob(0.55, lm, -0.5, 1.35, 0.1));
  g.add(blob(0.55, lm, 0.5, 1.4, -0.1));
  g.add(blob(0.45, lm, 0.1, 2.1, 0.1));
  g.position.set(x, 0, z); g.scale.setScalar(s);
  return g;
}

function palm(x, z, s = 1) {
  const g = new THREE.Group();
  const trunkMat = toon(0xa0703f);
  for (let i = 0; i < 7; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.13 - i * 0.008, 0.16 - i * 0.008, 0.42, 10), trunkMat);
    seg.position.set(Math.sin(i * 0.25) * 0.25 * i * 0.3, 0.21 + i * 0.4, 0); seg.castShadow = true; g.add(seg);
  }
  const top = new THREE.Vector3(0.45, 2.9, 0);
  const leaf = toon(0x2fa84f, { side: THREE.DoubleSide });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const l = blob(1, leaf, top.x + Math.cos(a) * 0.7, top.y - 0.15, Math.sin(a) * 0.7, 0.9, 0.08, 0.28);
    l.rotation.y = -a; l.rotation.z = -0.35;
    g.add(l);
  }
  g.position.set(x, 0, z); g.scale.setScalar(s);
  return g;
}

function cloud(x, y, z, s = 1) {
  const g = new THREE.Group();
  const m = toon(0xffffff);
  [[0, 0, 0, 1], [0.9, -0.15, 0, 0.75], [-0.9, -0.2, 0, 0.7], [0.4, 0.4, 0, 0.7], [-0.4, 0.35, 0, 0.6]].forEach(([a, b, c, r]) => {
    const p = blob(r, m, a, b, c, 1, 0.85, 0.8, false); p.castShadow = false; g.add(p);
  });
  g.position.set(x, y, z); g.scale.setScalar(s);
  return g;
}

function flowers(group, count, area, colors) {
  const stem = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.25, 5), toon(0x3d8b3d), count);
  const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 10, 8), toon(0xffffff), count);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  let n = 0;
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * area.w + area.x;
    const z = (Math.random() - 0.5) * area.d + area.z;
    if ((Math.abs(x) < 3.4 && z > -3) || z > 1.2) continue; // keep the play area and the view clear
    const s = 0.7 + Math.random() * 0.8;
    m.makeScale(s, s, s).setPosition(x, 0.125 * s, z); stem.setMatrixAt(n, m);
    m.makeScale(s, s * 0.8, s).setPosition(x, 0.26 * s, z); head.setMatrixAt(n, m);
    head.setColorAt(n, c.set(colors[i % colors.length]));
    n++;
  }
  stem.count = head.count = n;
  group.add(stem, head);
}

function glowTexture(color = '255,240,170') {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const x = cv.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, `rgba(${color},1)`); g.addColorStop(0.3, `rgba(${color},0.6)`); g.addColorStop(1, `rgba(${color},0)`);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const GLOW = glowTexture();

function fireflies(group, n = 40) {
  const pos = new Float32Array(n * 3);
  const seeds = [];
  for (let i = 0; i < n; i++) seeds.push([(Math.random() - 0.5) * 16, 0.3 + Math.random() * 2.5, -2 - Math.random() * 10, Math.random() * 10]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.22, map: GLOW, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  group.add(pts);
  return (t) => {
    seeds.forEach(([x, y, z, s], i) => {
      pos[i * 3] = x + Math.sin(t * 0.5 + s) * 0.6;
      pos[i * 3 + 1] = y + Math.sin(t * 0.8 + s * 2) * 0.3;
      pos[i * 3 + 2] = z + Math.cos(t * 0.4 + s) * 0.5;
    });
    geo.attributes.position.needsUpdate = true;
    pts.material.opacity = 0.7 + Math.sin(t * 3) * 0.3;
  };
}

function butterflies(group, n = 5) {
  const list = [];
  const cols = [0xff7eb6, 0xffd166, 0x9b8cff, 0x6ee7f0];
  for (let i = 0; i < n; i++) {
    const b = new THREE.Group();
    const m = toon(cols[i % cols.length], { side: THREE.DoubleSide });
    const wl = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12), m); wl.position.x = -0.08;
    const wr = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12), m); wr.position.x = 0.08;
    const pl = new THREE.Group(); pl.add(wl); const pr = new THREE.Group(); pr.add(wr);
    b.add(pl, pr);
    b.userData = { pl, pr, s: Math.random() * 10, r: 2 + Math.random() * 4 };
    group.add(b); list.push(b);
  }
  return (t) => list.forEach((b) => {
    const { pl, pr, s, r } = b.userData;
    b.position.set(Math.sin(t * 0.3 + s) * r * 1.5, 1.2 + Math.sin(t * 0.9 + s) * 0.6, -4 + Math.cos(t * 0.25 + s) * 2.5);
    pl.rotation.y = Math.sin(t * 14 + s) * 1.1; pr.rotation.y = -pl.rotation.y;
    b.rotation.y = t * 0.3 + s;
  });
}

// ---------- worlds ----------
const BUILDERS = {
  // Star Catcher + menus: garden at sunset
  garden(stage) {
    const g = new THREE.Group();
    g.add(skyDome(0x5b6fd6, 0xffb38a, 0x6fae5a));
    stage.scene.fog = new THREE.Fog(0xf3b48f, 18, 70);
    g.add(ground(0x8fd17a));
    const path = new THREE.Mesh(new THREE.CircleGeometry(3.4, 48), toon(0xa8e08f));
    path.rotation.x = -Math.PI / 2; path.position.set(0, 0.005, 0.3); path.scale.y = 0.55; path.receiveShadow = true; g.add(path);
    hills(g, [0x6fbf6a, 0x5aa85a, 0x80c975]);
    const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(4, 32), new THREE.MeshBasicMaterial({ color: 0xffe2a0, fog: false }));
    sunDisc.position.set(-14, 4, -60); g.add(sunDisc);
    for (const [x, z, s] of [[-6.5, -6, 1.3], [7, -7, 1.5], [-10, -10, 1.8], [10, -11, 1.6], [-4.5, -13, 1.4], [3, -15, 1.7]]) g.add(tree(x, z, s, 0x6cc461));
    // little fence
    const wood = toon(0xe9c9a0);
    for (let i = -8; i <= 8; i++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.7, 0.08), wood); p.position.set(i * 0.8, 0.35, -3.6); p.castShadow = true; g.add(p);
    }
    for (const y of [0.25, 0.5]) { const r = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.08, 0.05), wood); r.position.set(0, y, -3.62); g.add(r); }
    flowers(g, 260, { x: 0, z: -4, w: 26, d: 16 }, [0xff6b9a, 0xffe066, 0xffffff, 0xb39ddb, 0xff9f68]);
    const clouds = [cloud(-8, 7, -25, 1.6), cloud(6, 8.5, -30, 2), cloud(14, 6, -22, 1.3)];
    clouds.forEach((c) => g.add(c));
    const ff = fireflies(g);
    const bf = butterflies(g, 4);
    return {
      group: g, light: { sun: [-4, 6, 4], sunColor: 0xffe0c0, sunI: 2.4, hemi: [0xffd9c4, 0x6a8a5a, 1.1] },
      update(t) { ff(t); bf(t); clouds.forEach((c, i) => (c.position.x += 0.004 * (i + 1))); },
    };
  },

  // Goalkeeper: sunny park
  park(stage) {
    const g = new THREE.Group();
    g.add(skyDome(0x3f8fff, 0xc8ecff, 0x7cc96a));
    stage.scene.fog = new THREE.Fog(0xc8ecff, 20, 80);
    g.add(ground(0x7ccf5f));
    // mown stripes
    for (let i = -6; i <= 6; i++) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 30), toon(i % 2 ? 0x86d86a : 0x74c95a));
      s.rotation.x = -Math.PI / 2; s.position.set(i * 1.2, 0.003, -10); s.receiveShadow = true; g.add(s);
    }
    hills(g, [0x64b856, 0x78c766, 0x5aa84f], -26);
    for (const [x, z, s] of [[-7.5, -6, 1.5], [7.5, -7, 1.7], [-11, -12, 2], [11, -13, 1.9], [0, -20, 2.2]]) g.add(tree(x, z, s, 0x4fb85a));
    // a cosy goal behind the player
    const white = toon(0xffffff);
    const post = (x) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.1, 12), white); p.position.set(x, 1.05, -1.6); p.castShadow = true; g.add(p); };
    post(-3); post(3);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 6.1, 12), white); bar.rotation.z = Math.PI / 2; bar.position.set(0, 2.1, -1.6); g.add(bar);
    const net = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.1, 24, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.35 }));
    net.position.set(0, 1.05, -2.2); g.add(net);
    flowers(g, 140, { x: 0, z: -6, w: 30, d: 14 }, [0xffffff, 0xffe066, 0xff6b9a]);
    const clouds = [cloud(-10, 8, -30, 2), cloud(3, 9, -35, 2.4), cloud(12, 7, -28, 1.6), cloud(-2, 6.5, -24, 1.2)];
    clouds.forEach((c) => g.add(c));
    const bf = butterflies(g, 5);
    return {
      group: g, light: { sun: [3, 8, 5], sunColor: 0xffffff, sunI: 2.6, hemi: [0xdff1ff, 0x5f9a4f, 1.2] },
      update(t) { bf(t); clouds.forEach((c, i) => (c.position.x += 0.003 * (i + 1))); },
    };
  },

  // Dodge: jungle path
  jungle(stage) {
    const g = new THREE.Group();
    g.add(skyDome(0x2fb3a0, 0xd8f5b0, 0x3f8f3f));
    stage.scene.fog = new THREE.Fog(0xbfe8a8, 14, 55);
    g.add(ground(0x4fa846));
    const path = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 60), toon(0xd9b07a));
    path.rotation.x = -Math.PI / 2; path.position.set(0, 0.004, -26); path.receiveShadow = true; g.add(path);
    hills(g, [0x3d9a45, 0x2f8a3f, 0x4aa84f], -28);
    for (let i = 0; i < 9; i++) {
      g.add(palm(-4.2 - (i % 2) * 1.6, -2 - i * 4, 1.1 + (i % 3) * 0.2));
      g.add(palm(4.2 + (i % 2) * 1.4, -4 - i * 4, 1.05 + ((i + 1) % 3) * 0.2));
    }
    const bush = toon(0x3c9b46);
    for (let i = 0; i < 16; i++) {
      const side = i % 2 ? 1 : -1;
      g.add(blob(0.6 + (i % 3) * 0.2, bush, side * (3.4 + (i % 4) * 0.5), 0.2, -1 - i * 2.5, 1.4, 0.8, 1));
    }
    flowers(g, 120, { x: 0, z: -12, w: 22, d: 26 }, [0xff5d8f, 0xffb347, 0xc77dff]);
    const ff = fireflies(g, 25);
    const bf = butterflies(g, 4);
    return {
      group: g, light: { sun: [2, 9, 3], sunColor: 0xfff3c4, sunI: 2.3, hemi: [0xd8ffd0, 0x3f6f3a, 1.2] },
      update(t) { ff(t); bf(t); },
    };
  },
};

export class Worlds {
  constructor(stage) { this.stage = stage; this.cache = {}; this.current = null; this.t = 0; }
  show(name) {
    if (this.current?.name === name) return;
    if (this.current) this.stage.scene.remove(this.current.group);
    this.cache[name] ??= { name, ...BUILDERS[name](this.stage) };
    const w = this.cache[name];
    if (w.fog) this.stage.scene.fog = w.fog; else w.fog = this.stage.scene.fog;
    this.stage.scene.add(w.group);
    const L = w.light;
    this.stage.sun.position.set(...L.sun);
    this.stage.sun.color.set(L.sunColor);
    this.stage.sun.intensity = L.sunI;
    this.stage.hemi.color.set(L.hemi[0]); this.stage.hemi.groundColor.set(L.hemi[1]); this.stage.hemi.intensity = L.hemi[2];
    this.current = w;
  }
  update(dt) { this.t += dt; this.current?.update(this.t); }
}
