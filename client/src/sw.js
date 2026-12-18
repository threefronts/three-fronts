const CACHE = 'three-fronts-__VERSION__';
const ASSETS = __ASSETS__;
const scoped = (path) => new URL(path, self.registration.scope).href;
const TAG = 'x-tf-hash';

const tell = async (msg) => { for (const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage({ t: 'sw-progress', ...msg }); };

async function download(cache, url, hash, step) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const reader = res.body.getReader(), parts = [];
  for (let r; !(r = await reader.read()).done;) { parts.push(r.value); step(r.value.length); }
  await cache.put(url, new Response(new Blob(parts), { headers: { 'content-type': res.headers.get('content-type') ?? '', [TAG]: hash } }));
}

async function install() {
  const cache = await caches.open(CACHE), old = (await caches.keys()).filter((k) => k !== CACHE);
  const reuse = async (url, hash) => { for (const k of old) { const hit = await (await caches.open(k)).match(url); if (hit?.headers.get(TAG) === hash) return hit; } };
  const todo = [];
  await Promise.all(ASSETS.map(async ([path, size, hash]) => { const url = scoped(path), hit = await reuse(url, hash); if (hit) await cache.put(url, hit); else todo.push([url, size, hash]); }));
  const total = todo.reduce((s, [, size]) => s + size, 0);
  let done = 0, last = 0;
  const step = (n) => { done += n; const now = Date.now(); if (now - last > 250) { last = now; tell({ done, total }); } };
  await tell({ done, total });
  await Promise.all(todo.map(([url, , hash]) => download(cache, url, hash, step)));
  await tell({ done: total, total });
}

self.addEventListener('install', (e) => e.waitUntil(install()));
self.addEventListener('message', (e) => e.data === 'activate' && self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const key = req.mode === 'navigate' ? scoped('index.html') : req;
  e.respondWith(caches.match(key, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit ?? fetch(req)));
});
