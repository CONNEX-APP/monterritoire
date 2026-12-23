/* Service worker — MonTerritoire */
const VERSION = '0.9.3';
const APP_CACHE = 'app-' + VERSION;
const TILE_CACHE = 'tuiles-v1', SAT_CACHE = 'satellite-v1', FONT_CACHE = 'polices-v1', DATA_CACHE = 'donnees-v1';
const SHELL = ['./', 'index.html', 'style.css', 'i18n.js', 'forfaits.js', 'app.js', 'analyse.js', 'itineraire.js', 'manifest.webmanifest', 'vendor/maplibre-gl.js', 'vendor/maplibre-gl.css', 'vendor/supabase.js',
  'icons/logo.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  ...["abattage", "appat", "arbre", "barriere", "borne", "broutage", "cache", "camera", "camp", "chevreuil", "coin", "coulee", "crottes", "danger", "dindon", "eau", "frotture", "grattage", "mirador", "orignal", "ours", "piquet", "pistes", "ponceau", "ravage", "ruban", "saline", "sang", "tente", "tir", "tuyau", "vtt"].map((n) => 'icons/pts/' + n + '.png?v=1'),
  ...['carte', 'affichage', 'aller', 'chercher', 'zplus', 'zmoins', 'cap', 'marquer', 'secteurs', 'guidage', 'menu'].map((n) => 'icons/ui/' + n + '.png?v=1')];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(APP_CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('app-') && k !== APP_CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });

async function cacheFirst(req, name) {
  const cache = await caches.open(name), hit = await cache.match(req);
  if (hit) return hit;
  try { const res = await fetch(req); if (res.ok || res.type === 'opaque') cache.put(req, res.clone()); return res; }
  catch (err) { return new Response('', { status: 504, statusText: 'Hors ligne' }); }
}
async function networkFirst(req, name) {
  const cache = await caches.open(name);
  try { const res = await fetch(req); if (res.ok) cache.put(req, res.clone()); return res; }
  catch (err) { return (await cache.match(req, { ignoreSearch: true })) || new Response('', { status: 504 }); }
}

self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'tiles.openfreemap.org' && url.pathname !== '/planet') return e.respondWith(cacheFirst(req, TILE_CACHE));
  if (url.hostname === 'servicesmatriciels.mern.gouv.qc.ca') return e.respondWith(cacheFirst(req, SAT_CACHE));
  if (url.hostname.endsWith('tile.opentopomap.org')) return e.respondWith(cacheFirst(req, SAT_CACHE));
  if (url.hostname === 's3.amazonaws.com' && url.pathname.startsWith('/elevation-tiles-prod/')) return e.respondWith(cacheFirst(req, SAT_CACHE));
  if (url.hostname === 'servicescarto.mern.gouv.qc.ca' && url.search.includes('GetMap')) return e.respondWith(cacheFirst(req, SAT_CACHE));
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') return e.respondWith(cacheFirst(req, FONT_CACHE));
  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate' && /\/(index\.html)?$/.test(url.pathname)) return e.respondWith(caches.open(APP_CACHE).then((c) => c.match('index.html')).then((r) => r || fetch(req)));
    e.respondWith(caches.open(APP_CACHE).then((c) => c.match(req, { ignoreSearch: true })).then((r) => r || fetch(req)));
  }
});
