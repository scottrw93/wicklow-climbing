// SHELL, FILES and PACKS are generated from the deployed build.
const prefix = 'wicklow-';
const reload = (path) => new Request(path, { cache: 'reload' });

self.addEventListener('install', (event) => event.waitUntil(install()));
async function install() {
  const keys = await caches.keys();
  const shell = await caches.open(SHELL);
  await shell.addAll(FILES.map(reload));
  // Refresh only crags the reader downloaded, keeping the previous version
  // intact until the complete replacement is available.
  for (const pack of PACKS) {
    if (keys.some((key) => key.startsWith(pack.prefix)) && !keys.includes(pack.key)) {
      const cache = await caches.open(pack.key);
      try {
        await cache.addAll(pack.photos.map(reload));
      } catch (error) {
        await caches.delete(pack.key);
        throw error;
      }
    }
  }
  await self.skipWaiting();
}

self.addEventListener('activate', (event) => event.waitUntil(activate()));
async function activate() {
  const keep = new Set([SHELL, ...PACKS.map((pack) => pack.key)]);
  for (const name of await caches.keys()) {
    if (name.startsWith(prefix) && !keep.has(name)) await caches.delete(name);
  }
  await self.clients.claim();
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const path = url.pathname;
  if (FILES.includes(path)) {
    event.respondWith(caches.match(path, { cacheName: SHELL }).then((hit) => hit || fetch(request)));
  } else if (path.startsWith('/photos/')) {
    event.respondWith(photo(request, path));
  }
});

async function photo(request, path) {
  for (const pack of PACKS) {
    if (!pack.photos.includes(path)) continue;
    const saved = await caches.match(path, { cacheName: pack.key });
    if (saved) return saved;
  }
  return fetch(request);
}
