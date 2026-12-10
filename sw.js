// Offline support. The app shell is cached on install. Same-origin requests go
// to the network first and fall back to the cache when offline. Unsplash photos
// are kept once seen, up to a limit.

const VERSION = 'shuffle-v2.0.0';
const SHELL = `${VERSION}-shell`;
const PHOTOS = 'shuffle-photos';
const MAX_PHOTOS = 60;

const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/fonts.css',
  './css/app.css',
  './css/themes.css',
  './js/main.js',
  './js/engine.js',
  './js/solver.js',
  './js/board.js',
  './js/themes.js',
  './js/art.js',
  './js/images.js',
  './js/audio.js',
  './js/fx.js',
  './js/storage.js',
  './fonts/bricolage-grotesque.woff2',
  './fonts/fraunces.woff2',
  './fonts/fraunces-italic.woff2',
  './fonts/instrument-sans.woff2',
  './fonts/silkscreen-400.woff2',
  './fonts/silkscreen-700.woff2',
  './fonts/pixelify-sans.woff2',
  './fonts/archivo.woff2',
  './fonts/young-serif.woff2',
  './fonts/figtree.woff2',
  './img/favicon.svg',
  './img/favicon-96x96.png',
  './img/apple-touch-icon.png',
  './img/web-app-manifest-192x192.png',
  './img/web-app-manifest-512x512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== PHOTOS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trimPhotos() {
  const cache = await caches.open(PHOTOS);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_PHOTOS; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.hostname === 'images.unsplash.com') {
    event.respondWith(
      caches.open(PHOTOS).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok || res.type === 'opaque') {
          cache.put(req, res.clone()).then(trimPhotos);
        }
        return res;
      }),
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Network first keeps the page and its scripts from the same release;
  // the cache answers when offline.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put(req.mode === 'navigate' ? './index.html' : req, copy));
        }
        return res;
      })
      .catch(async () => {
        const cache = await caches.open(SHELL);
        if (req.mode === 'navigate') return cache.match('./index.html');
        return cache.match(req, { ignoreSearch: true });
      }),
  );
});
