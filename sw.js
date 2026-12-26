// Service worker: guarda la app para que abra sin internet en la pista.
const CACHE = 'dragtrim-v-0.8.9';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Red primero (para recibir actualizaciones). Sin conexión, la copia guardada; y también si la red no termina en ESPERA_MS
// (una rayita de señal en la pista: la petición no falla, se queda colgada y la app no abría) o contesta con un error. Lo que
// llegue tarde se guarda para la próxima vez.
const ESPERA_MS = 2500;
async function deRed(req) {
  const r = await fetch(req);
  if (r.ok) { try { await (await caches.open(CACHE)).put(req, r.clone()); } catch (x) { /* sin espacio: se usa igual */ } }
  return r;
}
async function servir(red, req) {
  const copia = await caches.match(req);
  if (!copia) return red.catch(async (x) => { const i = await caches.match('./index.html'); if (i) return i; throw x; });
  const tarde = new Promise((ok) => setTimeout(() => ok(copia), ESPERA_MS));
  return Promise.race([red.then((r) => (r.ok ? r : copia), () => copia), tarde]);
}
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const red = deRed(e.request);
  e.waitUntil(red.catch(() => {}));   // que termine de guardarse aunque ya se haya abierto con la copia
  e.respondWith(servir(red, e.request));
});
