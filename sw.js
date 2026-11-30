// שומר את כל קבצי המשחק בטלפון, כדי שיעבוד בלי אינטרנט.
// קוד ועיצוב: קודם מהרשת (כדי שעדכון יגיע מיד), ובלי אינטרנט מהזיכרון.
// מפה וספריות, שלא משתנים: קודם מהזיכרון, כדי לא להוריד אותם בכל פתיחה.
const CACHE = 'world-quiz-v3';
const FILES = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'manifest.webmanifest',
  'vendor/d3.min.js',
  'vendor/topojson-client.min.js',
  'data/world-50m.json',
  'data/countries.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];
const STATIC = /\/(vendor|icons)\/|world-50m\.json$/;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  if (STATIC.test(new URL(req.url).pathname)) {
    e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req)));
    return;
  }

  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }))
  );
});
