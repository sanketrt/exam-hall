// Offline support: the game's own files are fetched fresh when online and served from this cache when not,
// so a nearby (QR) game can start with no internet after one online visit.
const CACHE = 'examhall-v2';
const CORE = ['./', 'guide', 'style.css', 'site.webmanifest', 'img/logo.svg', 'img/icon-180.png', 'img/icon-512.png', 'js/attract.js','js/firebase-config.js','js/fx.js','js/icons.js','js/keys.js','js/looks.js','js/main.js','js/net.js','js/profile.js','js/qr.js','js/render.js','js/shop.js','js/sim.js','js/vendor/jsQR.js','js/vendor/qrcode.js'];
const CDN = ['https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js'];
const KEEP = /^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|unpkg\.com)\//; // cached once, used forever

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })));
  await Promise.all(CDN.map(u => c.add(new Request(u, { mode: 'cors' })).catch(() => {})));
  self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  if (u.origin === location.origin) e.respondWith(fresh(r));
  else if (KEEP.test(r.url)) e.respondWith(kept(r));
});
// Network first (with a short wait so a Wi‑Fi with no internet doesn't hang), then the cached copy.
async function fresh(r) {
  const c = await caches.open(CACHE);
  // no-cache: always revalidate with the server, so a fresh page never mixes with older cached scripts
  const net = fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => { if (res.ok && res.type === 'basic') c.put(r.url, res.clone()); return res; });
  try { return await Promise.race([net, new Promise((_, rej) => setTimeout(rej, 4000))]); }
  catch {
    const hit = await c.match(r, { ignoreSearch: true }) || (r.mode === 'navigate' && await c.match('./'));
    if (hit) return hit;
    return net;
  }
}
async function kept(r) {
  const c = await caches.open(CACHE), hit = await c.match(r);
  if (hit) return hit;
  const res = await fetch(r); if (res.ok || res.type === 'opaque') c.put(r, res.clone()); return res;
}
