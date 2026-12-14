// Service Worker — يعمل التطبيق أوفلاين بعد أول فتح
// • واجهة التطبيق وبيانات المصحف: تُخزّن مسبقاً وتُحدَّث بالخلفية
// • صور الأسطر والصفحات: تُخزّن عند أول عرض (cache-first)
// • الصوت (سيرفر الأوقاف): يمرّ مباشرة دون تخزين — ملفات كبيرة وطلبات Range
const V = 'wirdi-v50';
const SHELL = [
  './', './index.html', './css/style.css',
  './js/app.js', './js/gate.js', './js/mushaf.js', './js/wqaf.js', './js/wqaf-lib.js', './js/sync.js', './js/store.js', './js/srs.js', './js/audio.js',
  './data/mushaf.json', './data/athman.json', './data/mutashabihat.json', './data/timings.json', './manifest.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('wirdi-') && k !== V && k !== V + '-img' && k !== V + '-font').map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // الصوت: بلا تدخل
  if (url.hostname.endsWith('awqaf.gov.ly') || req.headers.has('range')) return;
  // الصوت عبر الموقع (للصدى) ودالة Gemini: بلا تخزين
  if (url.origin === location.origin && /\/(aud|api)\//.test(url.pathname)) return;

  // خطوط وبيانات المصحف من mushaf.wqaf.ly: الخطوط cache-first والـ JSON stale-while-revalidate
  if (url.hostname === 'mushaf.wqaf.ly') {
    if (url.pathname.startsWith('/fonts/')) {
      e.respondWith(
        caches.open(V + '-font').then(async (c) => {
          const hit = await c.match(req);
          if (hit) return hit;
          const res = await fetch(req);
          if (res.ok) c.put(req, res.clone());
          return res;
        })
      );
    } else {
      e.respondWith(swr(req, V + '-font'));
    }
    return;
  }

  // الخطوط: stale-while-revalidate
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(swr(req, V + '-font'));
    return;
  }
  if (url.origin !== location.origin) return;

  // صور المصحف: cache-first
  if (/\/(lines|lines_dark|pages)\//.test(url.pathname)) {
    e.respondWith(
      caches.open(V + '-img').then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone());
        return res;
      })
    );
    return;
  }

  // واجهة التطبيق: الشبكة أولاً ثم الكاش (حتى تظهر التحديثات فوراً)
  e.respondWith(netFirst(req, V));
});

async function netFirst(req, cacheName) {
  const c = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res.ok) c.put(req, res.clone());
    return res;
  } catch (e) {
    return await c.match(req, { ignoreSearch: true });
  }
}

async function swr(req, cacheName) {
  const c = await caches.open(cacheName);
  const hit = await c.match(req, { ignoreSearch: true });
  const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || net;
}
