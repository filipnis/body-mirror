// Body Mirror: camera -> MediaPipe Pose Landmarker -> Three.js figure.
// All files (model, wasm, libraries) are loaded from this folder. No network use.
import * as THREE from '../lib/three.module.js';
import { OrbitControls } from '../lib/OrbitControls.js';
import { FilesetResolver, PoseLandmarker } from '../lib/vision_bundle.mjs';

const $ = (id) => document.getElementById(id);
const statusEl = $('status');
const setStatus = (t) => { statusEl.textContent = t; };

// ---------- Settings (remembered on the phone) ----------
const settings = Object.assign(
  { facing: 'user', style: 'robot', quality: 'lite', preview: true },
  JSON.parse(localStorage.getItem('bodyMirror') || '{}')
);
const saveSettings = () => localStorage.setItem('bodyMirror', JSON.stringify(settings));

// ---------- Offline support ----------
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('../sw.js').then(() => navigator.serviceWorker.ready)
    .then(() => checkOfflineReady()).catch((e) => console.warn('Service worker failed', e));
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data === 'cached') checkOfflineReady();
  });
}
async function checkOfflineReady() {
  const keys = await caches.keys();
  for (const k of keys) {
    const c = await caches.open(k);
    if (await c.match('../models/pose_landmarker_lite.task')) { $('offline').classList.remove('hidden'); return; }
  }
}

// ---------- 3D scene ----------
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x11141a);
scene.fog = new THREE.Fog(0x11141a, 6, 14);

const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 50);
camera.position.set(0, 1.2, 3.6);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.9, 0);
controls.enableDamping = true;
controls.maxDistance = 10; controls.minDistance = 1.2;
controls.maxPolarAngle = Math.PI * 0.495;

scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x30261c, 1.4));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(2, 5, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
scene.add(sun);

const floor = new THREE.Mesh(
  new THREE.CircleGeometry(6, 48),
  new THREE.MeshStandardMaterial({ color: 0x1d2230, roughness: 1 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const grid = new THREE.GridHelper(12, 24, 0x3a4560, 0x262d3d);
grid.position.y = 0.001;
scene.add(grid);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  // Narrow (portrait) screens: step the camera back so outstretched arms fit.
  const dist = Math.max(3.6, 2.6 / camera.aspect);
  tmpDir.copy(camera.position).sub(controls.target).setLength(dist);
  camera.position.copy(controls.target).add(tmpDir);
}
const tmpDir = new THREE.Vector3();
window.addEventListener('resize', resize);
resize();

// ---------- The figure ----------
// MediaPipe pose landmark indices
const L = {
  nose: 0, lEar: 7, rEar: 8, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16,
  lPinky: 17, rPinky: 18, lIndex: 19, rIndex: 20, lHip: 23, rHip: 24, lKnee: 25, rKnee: 26,
  lAnk: 27, rAnk: 28, lHeel: 29, rHeel: 30, lToe: 31, rToe: 32,
};
// Virtual points made from others
const V = { midHip: 33, midSh: 34, head: 35, lHand: 36, rHand: 37 };
const NPTS = 38;

const COLORS = { left: 0xff8a3d, right: 0x2ec4b6, mid: 0xdfe6f0 };
// [from, to, side, robotRadius]
const BONES = [
  [V.midHip, V.midSh, 'mid', 0.13],
  [V.midSh, V.head, 'mid', 0.045],
  [L.lSh, L.rSh, 'mid', 0.06],
  [L.lHip, L.rHip, 'mid', 0.08],
  [L.lSh, L.lEl, 'left', 0.055], [L.lEl, L.lWr, 'left', 0.045], [L.lWr, V.lHand, 'left', 0.04],
  [L.rSh, L.rEl, 'right', 0.055], [L.rEl, L.rWr, 'right', 0.045], [L.rWr, V.rHand, 'right', 0.04],
  [L.lHip, L.lKnee, 'left', 0.075], [L.lKnee, L.lAnk, 'left', 0.06], [L.lHeel, L.lToe, 'left', 0.045],
  [L.rHip, L.rKnee, 'right', 0.075], [L.rKnee, L.rAnk, 'right', 0.06], [L.rHeel, L.rToe, 'right', 0.045],
];
const STICK_R = 0.018, STICK_JOINT = 0.035;

const figure = new THREE.Group();
scene.add(figure);
const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true);
const sphGeo = new THREE.SphereGeometry(1, 24, 16);
const makeMat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.1, transparent: true });

const bones = BONES.map(([a, b, side, r]) => {
  const mesh = new THREE.Mesh(cylGeo, makeMat(COLORS[side]));
  mesh.castShadow = true;
  figure.add(mesh);
  return { a, b, r, mesh };
});
// Joint balls: radius = biggest bone touching them
const jointR = new Map();
for (const { a, b, r } of bones) for (const j of [a, b]) jointR.set(j, Math.max(jointR.get(j) || 0, r));
const sideOf = (j) => {
  if ([V.midHip, V.midSh, V.head].includes(j)) return 'mid';
  return (j === V.lHand || (j < 33 && j % 2 === 1)) ? 'left' : 'right';
};
const joints = [...jointR.keys()].filter((j) => j !== V.head).map((j) => {
  const mesh = new THREE.Mesh(sphGeo, makeMat(COLORS[sideOf(j)]));
  mesh.castShadow = true;
  figure.add(mesh);
  return { j, r: jointR.get(j), mesh };
});
// Head with a nose so you can see where it faces
const head = new THREE.Group();
const headBall = new THREE.Mesh(sphGeo, makeMat(COLORS.mid));
headBall.castShadow = true;
const noseMesh = new THREE.Mesh(sphGeo, makeMat(0xff4d6d));
head.add(headBall, noseMesh);
figure.add(head);

// ---------- Pose data -> figure ----------
const pts = Array.from({ length: NPTS }, () => new THREE.Vector3());
const vis = new Float32Array(NPTS);
let hasPose = false;
let floorOffset = 1.0, posX = 0;
const tmpV = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

function updateFromLandmarks(world, image) {
  const mirror = settings.facing === 'user' ? -1 : 1;
  const k = 0.55; // smoothing: higher = snappier, lower = smoother
  for (let i = 0; i < 33; i++) {
    const w = world[i];
    // MediaPipe: x right, y down, z toward the camera is negative. Three.js: y up.
    tmpV.set(w.x * mirror, -w.y, -w.z);
    if (!hasPose) pts[i].copy(tmpV); else pts[i].lerp(tmpV, k);
    vis[i] = w.visibility ?? 1;
  }
  const avg = (o, ...ids) => {
    pts[o].set(0, 0, 0); let v = 1;
    for (const id of ids) { pts[o].add(pts[id]); v = Math.min(v, vis[id]); }
    pts[o].multiplyScalar(1 / ids.length); vis[o] = v;
  };
  avg(V.midHip, L.lHip, L.rHip);
  avg(V.midSh, L.lSh, L.rSh);
  avg(V.head, L.lEar, L.rEar);
  avg(V.lHand, L.lPinky, L.lIndex);
  avg(V.rHand, L.rPinky, L.rIndex);

  // Keep the lowest foot on the floor, and slide left/right with the person.
  let minY = Infinity;
  for (const id of [L.lHeel, L.rHeel, L.lToe, L.rToe, L.lAnk, L.rAnk]) minY = Math.min(minY, pts[id].y);
  floorOffset += ((-minY + 0.03) - floorOffset) * (hasPose ? 0.15 : 1);
  if (image) {
    const cx = (image[L.lHip].x + image[L.rHip].x) / 2;
    const target = (cx - 0.5) * 2.2 * mirror;
    posX += (target - posX) * (hasPose ? 0.15 : 1);
  }
  figure.position.set(posX, floorOffset, 0);
  hasPose = true;
}

function layoutFigure() {
  const robot = settings.style === 'robot';
  for (const { a, b, r, mesh } of bones) {
    const pa = pts[a], pb = pts[b];
    const len = pa.distanceTo(pb);
    const rad = robot ? r : STICK_R;
    mesh.position.copy(pa).add(pb).multiplyScalar(0.5);
    mesh.scale.set(rad, Math.max(len, 1e-4), rad);
    tmpV.copy(pb).sub(pa).normalize();
    mesh.quaternion.setFromUnitVectors(UP, tmpV);
    mesh.material.opacity = Math.min(vis[a], vis[b]) < 0.5 ? 0.25 : 1;
  }
  for (const { j, r, mesh } of joints) {
    mesh.position.copy(pts[j]);
    mesh.scale.setScalar(robot ? r : STICK_JOINT);
    mesh.material.opacity = vis[j] < 0.5 ? 0.25 : 1;
  }
  const hr = robot ? 0.12 : 0.1;
  head.position.copy(pts[V.head]);
  headBall.scale.setScalar(hr);
  // Nose sits on the head surface, pointing toward the detected nose
  tmpV.copy(pts[L.nose]).sub(pts[V.head]).normalize().multiplyScalar(hr);
  noseMesh.position.copy(tmpV);
  noseMesh.scale.setScalar(hr * 0.25);
}

// Rest pose so the scene is not empty before the camera starts
(function restPose() {
  const P = {
    [L.nose]: [0, 0.62, 0.1], [L.lEar]: [0.07, 0.6, 0], [L.rEar]: [-0.07, 0.6, 0],
    [L.lSh]: [0.18, 0.45, 0], [L.rSh]: [-0.18, 0.45, 0], [L.lEl]: [0.24, 0.18, 0], [L.rEl]: [-0.24, 0.18, 0],
    [L.lWr]: [0.27, -0.06, 0.03], [L.rWr]: [-0.27, -0.06, 0.03], [L.lPinky]: [0.28, -0.14, 0.03], [L.rPinky]: [-0.28, -0.14, 0.03],
    [L.lIndex]: [0.27, -0.15, 0.05], [L.rIndex]: [-0.27, -0.15, 0.05], [L.lHip]: [0.1, 0, 0], [L.rHip]: [-0.1, 0, 0],
    [L.lKnee]: [0.11, -0.42, 0.02], [L.rKnee]: [-0.11, -0.42, 0.02], [L.lAnk]: [0.11, -0.82, 0], [L.rAnk]: [-0.11, -0.82, 0],
    [L.lHeel]: [0.11, -0.87, -0.04], [L.rHeel]: [-0.11, -0.87, -0.04], [L.lToe]: [0.12, -0.88, 0.12], [L.rToe]: [-0.12, -0.88, 0.12],
  };
  const world = Array.from({ length: 33 }, (_, i) => {
    const p = P[i] || [0, 0.6, 0];
    return { x: p[0], y: -p[1], z: -p[2], visibility: 1 };
  });
  updateFromLandmarks(world, null);
  hasPose = false;
  layoutFigure();
})();

// ---------- Camera preview overlay ----------
const video = $('video');
const overlay = $('overlay');
const octx = overlay.getContext('2d');
const DRAW = BONES.filter(([a, b]) => a < 33 && b < 33);
function drawOverlay(image) {
  overlay.width = video.videoWidth; overlay.height = video.videoHeight;
  octx.clearRect(0, 0, overlay.width, overlay.height);
  if (!image) return;
  const W = overlay.width, H = overlay.height;
  octx.lineWidth = Math.max(2, W / 160);
  for (const [a, b, side] of [...DRAW, [L.lSh, L.lHip, 'left'], [L.rSh, L.rHip, 'right']]) {
    octx.strokeStyle = side === 'left' ? '#ff8a3d' : side === 'right' ? '#2ec4b6' : '#ffffff';
    octx.beginPath();
    octx.moveTo(image[a].x * W, image[a].y * H);
    octx.lineTo(image[b].x * W, image[b].y * H);
    octx.stroke();
  }
}

// ---------- Pose model ----------
let landmarker = null;
let loadedQuality = null;
let fileset = null;

async function loadModel(quality) {
  setStatus('Loading pose model…');
  fileset ??= await FilesetResolver.forVisionTasks('../wasm');
  const opts = (delegate) => ({
    baseOptions: { modelAssetPath: `../models/pose_landmarker_${quality}.task`, delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  let lm;
  try {
    lm = await PoseLandmarker.createFromOptions(fileset, opts('GPU'));
  } catch (e) {
    console.warn('GPU not available, using CPU', e);
    lm = await PoseLandmarker.createFromOptions(fileset, opts('CPU'));
  }
  landmarker?.close();
  landmarker = lm;
  loadedQuality = quality;
}

// ---------- Camera ----------
let stream = null;
async function startCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: settings.facing, width: { ideal: 640 }, height: { ideal: 480 } },
  });
  video.srcObject = stream;
  await video.play();
  $('preview').classList.toggle('mirror', settings.facing === 'user');
}

// ---------- Main loop ----------
let lastVideoTime = -1;
let frames = 0, fpsT = performance.now(), fps = 0, seen = false;
function loop() {
  requestAnimationFrame(loop);
  if (landmarker && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    const res = landmarker.detectForVideo(video, performance.now());
    seen = !!(res.worldLandmarks && res.worldLandmarks.length);
    if (seen) {
      updateFromLandmarks(res.worldLandmarks[0], res.landmarks[0]);
      layoutFigure();
    }
    if (settings.preview) drawOverlay(seen ? res.landmarks[0] : null);
    frames++;
  }
  const now = performance.now();
  if (now - fpsT > 1000) {
    fps = Math.round((frames * 1000) / (now - fpsT)); frames = 0; fpsT = now;
    if (stream) setStatus(seen ? `Tracking · ${fps} fps` : 'Step back so your body is in view');
  }
  controls.update();
  renderer.render(scene, camera);
}
loop();

// ---------- UI ----------
const startBtn = $('start');
const labels = () => {
  $('btn-style').textContent = `Style: ${settings.style === 'robot' ? 'Robot' : 'Stick'}`;
  $('btn-quality').textContent = settings.quality === 'lite' ? 'Mode: Fast' : 'Mode: Accurate';
  $('btn-preview').textContent = `Camera: ${settings.preview ? 'on' : 'off'}`;
  $('preview').classList.toggle('hidden', !settings.preview || !stream);
};

startBtn.addEventListener('click', async () => {
  startBtn.disabled = true;
  startBtn.textContent = 'Starting…';
  try {
    await startCamera();
    $('start-screen').classList.add('hidden');
    $('controls').classList.remove('hidden');
    labels();
    setStatus('Step back so your body is in view');
  } catch (e) {
    console.error(e);
    startBtn.disabled = false;
    startBtn.textContent = 'Try again';
    $('load-note').textContent = e.name === 'NotAllowedError'
      ? 'Camera permission was blocked. Allow the camera for this app in your browser settings, then try again.'
      : `Could not open the camera: ${e.message}`;
  }
});

$('btn-flip').addEventListener('click', async () => {
  settings.facing = settings.facing === 'user' ? 'environment' : 'user';
  saveSettings(); hasPose = false;
  try { await startCamera(); } catch (e) { setStatus(`Camera error: ${e.message}`); }
});
$('btn-style').addEventListener('click', () => {
  settings.style = settings.style === 'robot' ? 'stick' : 'robot';
  saveSettings(); labels(); layoutFigure();
});
$('btn-quality').addEventListener('click', async () => {
  settings.quality = settings.quality === 'lite' ? 'full' : 'lite';
  saveSettings(); labels();
  try { await loadModel(settings.quality); } catch (e) { setStatus(`Model error: ${e.message}`); }
});
$('btn-preview').addEventListener('click', () => {
  settings.preview = !settings.preview;
  saveSettings(); labels();
});

loadModel(settings.quality)
  .then(() => {
    startBtn.disabled = false;
    startBtn.textContent = 'Start';
    $('load-note').textContent = 'Drag on the 3D view to turn it. Pinch to zoom.';
    setStatus('Ready');
  })
  .catch((e) => {
    console.error(e);
    startBtn.textContent = 'Could not load';
    $('load-note').textContent = `The pose model failed to load: ${e.message}`;
  });

// Exposed for automated testing only
window.__bodyMirror = { get seen() { return seen; }, get fps() { return fps; }, get quality() { return loadedQuality; } };
