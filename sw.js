// YDS Master çevrimdışı önbellek
// Uygulama dosyalarını değiştirdiğinde VERSION'ı artır.
const VERSION = 'v7';
const SHELL = `shell-${VERSION}`;
const DATA = 'data';
const FONTS = 'fonts';

const SHELL_FILES = [
  './', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-180.png',
];
const DATA_FILES = ['words.json', 'phrasal-verbs.json', 'connectors.json', 'tenses.json', 'prepositions.json', 'tense-questions.json',
  'completion.json', 'translation.json', 'irrelevant.json', 'synonyms.json', 'families.json'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    await (await caches.open(SHELL)).addAll(SHELL_FILES);
    await (await caches.open(DATA)).addAll(DATA_FILES).catch(() => {});
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keep = [SHELL, DATA, FONTS];
    for (const k of await caches.keys()) if (!keep.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function networkFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    // no-cache: tarayıcı önbelleğini atlayıp sunucuya sor; dosya değişmediyse hızlıca 304 döner
    const res = await fetch(req, { cache: 'no-cache' });
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    throw new Error('offline');
  }
}

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com') {
    e.respondWith(cacheFirst(req, FONTS));
    return;
  }
  if (url.origin !== location.origin) return;

  // Kelime listeleri sık güncelleniyor: önce ağ, bağlantı yoksa önbellek.
  if (url.pathname.endsWith('.json')) {
    e.respondWith(networkFirst(req, DATA));
    return;
  }
  // Sayfa ve kod: önce ağ (güncel kalsın), çevrimdışıysa önbellek.
  e.respondWith(networkFirst(req, SHELL).catch(async () => (await caches.match('index.html')) || Response.error()));
});
