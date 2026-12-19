// مصروف — service worker: keeps the whole app (and receipt reading) available offline.
// Bump VERSION whenever you change any file, so phones pick up the new copy.
const VERSION = 'v1';
const SHELL = `masrouf-shell-${VERSION}`;
const OCR = `masrouf-ocr-${VERSION}`;

const SHELL_FILES = [
  './', './index.html', './manifest.webmanifest',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png',
];
const OCR_FILES = [
  './ocr/tesseract.min.js', './ocr/worker.min.js',
  './ocr/core/tesseract-core-simd-lstm.wasm.js', './ocr/core/tesseract-core-lstm.wasm.js',
  './ocr/lang/ara.traineddata.gz', './ocr/lang/eng.traineddata.gz',
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    await (await caches.open(SHELL)).addAll(SHELL_FILES);
    // Receipt-reading files are big (~12 MB). Cache them too, but never fail the install over them.
    try { await (await caches.open(OCR)).addAll(OCR_FILES); } catch (e) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== SHELL && k !== OCR) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    if (req.mode === 'navigate') {
      const page = await caches.match('./index.html');
      // Try the network quietly in the background so updates arrive; serve the cached page right away.
      if (page) { event.waitUntil(refresh('./index.html', SHELL)); return page; }
    }
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok) {
        const name = new URL(req.url).pathname.includes('/ocr/') ? OCR : SHELL;
        (await caches.open(name)).put(req, res.clone());
      }
      return res;
    } catch (e) {
      return new Response('', { status: 504 });
    }
  })());
});

async function refresh(url, cacheName) {
  try { const res = await fetch(url, { cache: 'no-cache' }); if (res.ok) await (await caches.open(cacheName)).put(url, res); } catch (e) {}
}
