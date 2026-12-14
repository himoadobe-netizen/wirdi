// Service Worker «رحلتي» (نطاق الجذر /).
// • يحلّ محلّ SW وِرْدي القديم الذي كان على الجذر (نفس المسار /sw.js): يمسح كاشات وِرْدي القديمة wirdi-v1..v39
//   (وِرْدي الجديد له SW خاص في /wird/ بكاشات wirdi-v40 فما فوق، فلا تُمسّ).
// • الشبكة أولاً لملفات التطبيق مع الرجوع للكاش دون اتصال. لا يتدخّل في /wird/ ولا الصوت ولا الـAPI.
const V = 'hub-v11';
const SHELL = ['./', './index.html', './css/app.css', './js/app.js', './js/gate.js', './data/series.json', './data/adhkar.json', './manifest.json', './img/mark.svg', './icons/icon-192.png'];
const OLD_WIRDI = /^wirdi-v(\d+)(-img|-font)?$/;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => (k.startsWith('hub-') && k !== V) || (OLD_WIRDI.test(k) && +k.match(OLD_WIRDI)[1] <= 39)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;                                  // يوتيوب والخطوط وغيرها: شبكة مباشرة
  const rel = url.pathname.slice(new URL(self.registration.scope).pathname.length);   // نسبةً لنطاق الـSW (الجذر أو /wirdi/)
  if (/^(wird|aud|api)\//.test(rel) || url.pathname.startsWith('/.netlify/')) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(V).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
