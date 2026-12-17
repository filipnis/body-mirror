// Saves every file of the app on the phone, then always serves from that copy.
// After the first visit the app works with no internet at all.
const CACHE = 'body-mirror-v1';
const FILES = [
  './', 'index.html', 'app.js', 'style.css', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  'lib/three.module.js', 'lib/three.core.js', 'lib/OrbitControls.js', 'lib/vision_bundle.mjs',
  'wasm/vision_wasm_internal.js', 'wasm/vision_wasm_internal.wasm',
  'models/pose_landmarker_lite.task', 'models/pose_landmarker_full.task',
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
