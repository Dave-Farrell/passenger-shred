// Offline copy of the game. Change VERSION on every release: that is what makes devices pick up new files.
const VERSION = 'shred-77-4';
const FILES = ['./', 'style.css', 'manifest.json', 'icon.png', 'js/core.js', 'js/rules.js', 'js/audio.js', 'js/soundtrack.js', 'js/synth.js', 'js/formats.js',
  'js/library.js', 'js/shelf.js', 'js/downloads.js', 'js/lettering.js', 'js/scene.js', 'js/show.js', 'js/game.js', 'js/studio.js', 'js/main.js'];

/* All or nothing: a new version is used only once every file of it is saved, so a dropped connection can never leave
   half of one version mixed with half of another. Each file is retried, because the first visit may be on bad wifi. */
async function fetchFile(cache, f) {
  if (await cache.match(f)) return;                          // kept from an earlier try at this same version
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(f, { cache: 'reload' }); if (!r.ok) throw Error(f + ' ' + r.status);
      // Some hosts redirect "/" or "index.html". A redirected response can't answer a page load, so keep a clean copy.
      return await cache.put(f, r.redirected ? new Response(await r.blob(), { headers: r.headers }) : r);
    } catch (e) { if (i >= 5) throw e; await new Promise(ok => setTimeout(ok, 1000 * 2 ** i)); }
  }
}
addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => Promise.all(FILES.map(f => fetchFile(c, f))))));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('shred-') && x !== VERSION).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('message', e => {
  if (e.data === 'update') skipWaiting();
  if (e.data === 'ready?') e.waitUntil(caches.open(VERSION).then(c => c.keys()).then(k => e.ports[0].postMessage({ version: VERSION, ready: k.length >= FILES.length })));
});
/* Saved copy first, and no background refresh: a full-bars-but-dead connection never gets the chance to slow a launch. */
addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/songs/')) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(m => m || fetch(e.request)));
});
