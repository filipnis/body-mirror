// Saves every file of the app on this device, then always serves from that copy,
// so after the first visit everything works with no internet at all.
// The file list and version are filled in by tools/update-sw.py.
const CACHE = 'jumpy-a49b358d65';
const FILES = [
  "./",
  "game.css",
  "index.html",
  "manifest.webmanifest",
  "fonts/baloo-2-latin-600-normal.woff2",
  "fonts/baloo-2-latin-800-normal.woff2",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "lib/OrbitControls.js",
  "lib/three.core.js",
  "lib/three.module.js",
  "lib/vision_bundle.mjs",
  "lib/post/CopyShader.js",
  "lib/post/EffectComposer.js",
  "lib/post/LuminosityHighPassShader.js",
  "lib/post/MaskPass.js",
  "lib/post/OutputPass.js",
  "lib/post/OutputShader.js",
  "lib/post/Pass.js",
  "lib/post/RenderPass.js",
  "lib/post/ShaderPass.js",
  "lib/post/UnrealBloomPass.js",
  "mirror/app.js",
  "mirror/index.html",
  "mirror/style.css",
  "models/pose_landmarker_full.task",
  "models/pose_landmarker_lite.task",
  "src/audio.js",
  "src/characters.js",
  "src/main.js",
  "src/motion.js",
  "src/progress.js",
  "src/sim.js",
  "src/tracker.js",
  "src/ui.js",
  "src/worlds.js",
  "src/games/common.js",
  "src/games/dodge.js",
  "src/games/keeper.js",
  "src/games/stars.js",
  "wasm/vision_wasm_internal.js",
  "wasm/vision_wasm_internal.wasm"
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
    for (const client of await self.clients.matchAll()) client.postMessage('cached');
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok) cache.put(e.request, res.clone());
    return res;
  })());
});
