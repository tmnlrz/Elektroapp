// Offline-Betrieb. Bei jeder Änderung an der App VERSION hier UND in js/kern.js hochzählen.
const VERSION = 'elektro-app-3.4';
const DATEIEN = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  ...['abgleich', 'abhilfe', 'app', 'beispiel', 'calc', 'db', 'diagnose', 'kern', 'limits', 'messarten', 'messen', 'messstellen', 'motor', 'pdf', 'pdflesen', 'planlesen', 'projekt', 'protokoll', 'rechner', 'schaltung', 'schaltzeichen', 'schrankbau', 'simulation', 'stueckliste', 'ui', 'zeichnen'].map(n => `js/${n}.js`)];

self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('elektro-app-') && n !== VERSION).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(VERSION).then(async c => await c.match(e.request, { ignoreSearch: true }) || fetch(e.request)));
});
