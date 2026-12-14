/* قفل برمز من ٤ أرقام + حساب سحابي «اسم + رمز» (بلا بريد) + مزامنة تلقائية للبيانات.
   يُحمَّل أول شيء في <head> في «رحلتي» ووِرْدي (نسختان متطابقتان تُولَّدان بـ tools/set_pin.py).

   1) القفل: الواجهة لا تظهر قبل رمز الموقع؛ النجاح يُحفظ على الجهاز («?lock» في الرابط يعيد القفل).
   2) الحساب: يُنشأ من الإعدادات باسمك (عربي) ورمز؛ المفتاح = PBKDF2 من الرمز + الاسم ويُحفظ على الجهاز فقط.
      الخادم لا يرى الرمز، ويخزّن تجزئة المفتاح، ويُقفل الحساب ١٥ دقيقة بعد ١٠ محاولات خاطئة (دوال wirdi_* في Supabase).
   3) المزامنة: كل تعديل على wirdi.v1 / hub.v1 يُرفع بعد ثوانٍ؛ وعند الفتح/العودة تُسحب أحدث نسخة من أي جهاز
      (ثم تُعاد الصفحة مرة). عند التعارض تفوز الأحدث وتُحفظ الخاسرة في wirdi.cloud.backup.*.
   تنبيه: حماية البيانات = الاسم + رمز قصير خلف حدّ المحاولات؛ مقبولة لبيانات شخصية عادية، لا لأسرار. */
(function () {
  'use strict';
  var KEY = 'wirdi.gate.v2', HASH = '2a49e1100fde1', SALT = 'wirdi-gate:';
  var CLOUD = { url: 'https://lnipyhvrrluusplhewiz.supabase.co', anon: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxuaXB5aHZycmx1dXNwbGhld2l6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyNzI1NDgsImV4cCI6MjExMjg0ODU0OH0.WdSeXQ9BFUTxXkqxUzzkSMMuva8ZnkK9y8rstOdaaJY' };
  var ACCT = 'wirdi.cloud.acct', META = 'wirdi.cloud.meta', LAST = 'wirdi.cloud.last', BACKUP = 'wirdi.cloud.backup.';
  var noop = function () {};

  /* ---------- تخزين آمن ---------- */
  var origSet = Storage.prototype.setItem;
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { origSet.call(localStorage, k, v); } catch (e) { /* */ } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* */ } }
  function jparse(s) { try { return JSON.parse(s); } catch (e) { return null; } }
  var store = { get: function () { return ls(KEY); }, set: function (v) { lsSet(KEY, v); }, del: function () { lsDel(KEY); } };

  /* ---------- تجزئة رمز الموقع (cyrb53) ---------- */
  function h(s) {
    var a = 0xdeadbeef, b = 0x41c6ce57, c, i;
    for (i = 0; i < s.length; i++) { c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(16);
  }

  /* ============================ الحساب والسحابة ============================ */
  var TABLES = [
    { t: 'wirdi_state', k: 'wirdi.v1', empty: function (o) { return !!o.demo || (!o.setupDone && !o.cursor && !(o.segments && o.segments.length) && !Object.keys(o.log || {}).length); } },   // العرض التجريبي أو غير المُعدّ يُعدّ فارغاً
    { t: 'hub_state', k: 'hub.v1', empty: function (o) {
      var d = o.discipline || {};
      return !Object.keys(o.done || {}).length && !(o.personal || []).length && !(o.customSeries || []).length && !Object.keys(o.adhkar || {}).length &&
             !Object.keys(d.log || {}).length && !Object.keys(d.scores || {}).length; } }
  ];
  function acct() { var a = jparse(ls(ACCT)); return a && a.n && a.k ? a : null; }
  function cloudOn() { return !!CLOUD.url && !!acct(); }
  function normName(n) { return String(n || '').normalize('NFC').replace(/\s+/g, ' ').trim(); }
  function hex(u8) { var s = '', i; for (i = 0; i < u8.length; i++) s += (u8[i] < 16 ? '0' : '') + u8[i].toString(16); return s; }
  function stable(o) {
    if (o === null || typeof o !== 'object') return JSON.stringify(o);
    if (Array.isArray(o)) return '[' + o.map(stable).join(',') + ']';
    return '{' + Object.keys(o).sort().map(function (k) { return JSON.stringify(k) + ':' + stable(o[k]); }).join(',') + '}';
  }
  function meta() { return jparse(ls(META)) || {}; }
  function setMeta(k, patch) { var m = meta(), c = m[k] || {}, p; for (p in patch) c[p] = patch[p]; m[k] = c; lsSet(META, JSON.stringify(m)); }
  function recentReload() { try { return Date.now() - (+sessionStorage.getItem('wirdi.cloud.rl') || 0) < 20000; } catch (e) { return false; } }
  function markReload() { try { sessionStorage.setItem('wirdi.cloud.rl', String(Date.now())); } catch (e) { /* */ } }

  async function deriveKey(name, pin) {
    var enc = new TextEncoder();
    var key = await crypto.subtle.importKey('raw', enc.encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
    var bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode('wirdi-acct-v1:' + normName(name)), iterations: 150000, hash: 'SHA-256' }, key, 256);
    return hex(new Uint8Array(bits));
  }
  async function rpc(fn, body) {
    var r = await fetch(CLOUD.url + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: CLOUD.anon, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(fn + ' ' + r.status);
    return r.json();
  }
  async function rget(table) {
    var a = acct(); if (!a) return undefined;
    var res = await rpc('wirdi_get', { p_name: a.n, p_key: a.k, p_tbl: table });
    if (res && res.error) { lsSet(LAST, JSON.stringify({ at: new Date().toISOString(), res: ['auth:' + res.error] })); return undefined; }
    if (!res || res.empty) return null;
    return res;                                            // {data, updated_at}
  }
  async function rput(table, data) {
    var a = acct(); if (!a) throw new Error('noauth');
    var res = await rpc('wirdi_put', { p_name: a.n, p_key: a.k, p_tbl: table, p_data: data });
    if (!res || res.error) throw new Error('put ' + (res && res.error));
    return res.updated_at;
  }

  var adopting = false;
  function adopt(sp, remote, snapAt) {
    if (recentReload()) return 'skipped';
    adopting = true; try { origSet.call(localStorage, sp.k, JSON.stringify(remote.data)); } finally { adopting = false; }
    setMeta(sp.k, { syncedAt: remote.updated_at, pushedMs: snapAt, mt: snapAt });
    return 'adopted';
  }
  /* مزامنة مفتاح واحد: none | same | pushed | adopted | skipped | noauth */
  async function syncKey(sp) {
    var snapAt = Date.now();
    var remote = await rget(sp.t);
    if (remote === undefined) return 'noauth';
    var raw = ls(sp.k), local = raw ? jparse(raw) : null, m = meta()[sp.k] || {};
    var localEmpty = !local || sp.empty(local);
    async function push() { var ts = await rput(sp.t, local); setMeta(sp.k, { syncedAt: ts, pushedMs: snapAt }); return 'pushed'; }
    if (!remote) return localEmpty ? 'none' : await push();
    if (localEmpty) return adopt(sp, remote, snapAt);
    if (sp.empty(remote.data)) return await push();                           // السحابة تجريبية/فارغة وعندي بيانات حقيقية
    if (stable(local) === stable(remote.data)) { setMeta(sp.k, { syncedAt: remote.updated_at, pushedMs: snapAt, mt: Math.min(m.mt || 0, snapAt) }); return 'same'; }
    if (m.syncedAt === remote.updated_at) return await push();                 // السحابة لم تتغيّر منذ آخر مزامنة ← تعديلي محلي
    var dirty = (m.mt || 0) > (m.pushedMs || 0), rts = Date.parse(remote.updated_at);
    if (dirty && m.mt > rts) { lsSet(BACKUP + 'remote.' + sp.k, JSON.stringify(remote.data)); return await push(); }   // تعديلي أحدث
    lsSet(BACKUP + sp.k, raw);                                                  // السحابة أحدث: نحتفظ بنسختي
    return adopt(sp, remote, snapAt);
  }
  var syncing = null;
  function syncAll(opts) {
    if (!cloudOn()) return Promise.resolve([]);
    if (syncing) return syncing;
    syncing = (async function () {
      var out = [], i, res;
      for (i = 0; i < TABLES.length; i++) {
        try { res = await syncKey(TABLES[i]); } catch (e) { res = 'error'; }
        out.push(TABLES[i].t + ':' + res);
      }
      lsSet(LAST, JSON.stringify({ at: new Date().toISOString(), res: out }));
      if (out.join().indexOf(':adopted') >= 0 && opts && opts.reload) { markReload(); location.reload(); }
      return out;
    })().then(function (x) { syncing = null; return x; }, function (e) { syncing = null; throw e; });
    return syncing;
  }

  /* واجهة للإعدادات: إنشاء/دخول/خروج. القيم: created | ok | taken | bad | none | locked | invalid | offline | nocrypto */
  async function connect(fn, name, pin) {
    name = normName(name);
    if (name.length < 2) return 'invalid';
    if (!/^\d{4,8}$/.test(String(pin || ''))) return 'invalid';
    if (!(window.crypto && crypto.subtle)) return 'nocrypto';
    var key = await deriveKey(name, pin), r;
    try { r = await rpc(fn, { p_name: name, p_key: key }); } catch (e) { return 'offline'; }
    if (r === 'created' || r === 'ok') {
      lsSet(ACCT, JSON.stringify({ n: name, k: key }));
      lsDel(META);                                          // حساب جديد على هذا الجهاز: مزامنة من الصفر
      bootCloud();
      await syncAll({ reload: true }).catch(noop);         // يسحب بيانات الحساب إن وُجدت (ويعيد التحميل) أو يرفع ما على الجهاز
    }
    return r;
  }
  window.WirdiCloud = {
    register: function (name, pin) { return connect('wirdi_register', name, pin); },
    login: function (name, pin) { return connect('wirdi_login', name, pin); },
    logout: function () { lsDel(ACCT); lsDel(META); },
    account: function () { var a = acct(); return a ? a.n : null; },
    sync: function () { return syncAll({ reload: true }); },
    pushNow: function () { return syncAll({ reload: false }); },
    last: function () { return jparse(ls(LAST)); },
    enabled: cloudOn
  };

  /* كل كتابة على مفتاحَي البيانات تُحدّث وقت التعديل المحلي وتجدول مزامنة بعد ثوانٍ */
  var timers = {};
  function touch(sp) {
    setMeta(sp.k, { mt: Date.now() });
    if (!cloudOn()) return;
    clearTimeout(timers[sp.t]);
    timers[sp.t] = setTimeout(function () { if (navigator.onLine !== false) syncKey(sp).then(function (r) { if (r === 'adopted') { markReload(); location.reload(); } }, noop); }, 3500);
  }
  Storage.prototype.setItem = function (k, v) {
    origSet.call(this, k, v);
    if (adopting) return;
    var i; try { if (this !== window.localStorage) return; } catch (e) { return; }
    for (i = 0; i < TABLES.length; i++) if (TABLES[i].k === k) { touch(TABLES[i]); return; }
  };

  function autoRecover() {
    var changed = false;
    TABLES.forEach(function (sp) {
      var cur = jparse(ls(sp.k)), bk = jparse(ls(BACKUP + sp.k));
      if (bk && !sp.empty(bk) && (!cur || sp.empty(cur))) { localStorage.setItem(sp.k, JSON.stringify(bk)); changed = true; }   // setItem ← يُعلَّم ويُرفع
    });
    return changed;
  }
  var booted = false;
  function bootCloud() {                                    // سحب/دفع عند الفتح وعند العودة للتطبيق وعند عودة الاتصال
    if (booted || window !== window.top || !cloudOn()) return;
    booted = true;
    if (autoRecover() && !recentReload()) { markReload(); location.reload(); return; }
    var lastRun = 0;
    function run() { if (Date.now() - lastRun < 30000) return; lastRun = Date.now(); syncAll({ reload: true }).catch(noop); }
    setTimeout(run, 700);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') run(); });
    window.addEventListener('online', function () { lastRun = 0; run(); });
    window.addEventListener('storage', function (e) {
      var i;
      for (i = 0; i < TABLES.length; i++) if (TABLES[i].k === e.key) { touch(TABLES[i]); return; }
    });
  }

  /* ============================ قفل الموقع ============================ */
  window.wirdiLock = function () { store.del(); location.reload(); };
  if (/[?&]lock(?:=|&|$)/.test(location.search)) store.del();
  if (store.get() === HASH) { bootCloud(); return; }

  var root = document.documentElement;
  root.classList.add('gate-on');
  var css = document.createElement('style');
  css.textContent =
    'html.gate-on{overflow:hidden!important}' +
    'html.gate-on body>*:not(#gate){display:none!important}' +
    '#gate{position:fixed;inset:0;z-index:2147483647;display:grid;place-content:center;justify-items:center;gap:14px;padding:24px;direction:rtl;' +
    'font-family:"IBM Plex Sans Arabic",system-ui,sans-serif;color:#fff;background-color:#171717;' +
    'background:radial-gradient(80% 60% at 50% 100%,rgba(242,88,47,.32),transparent 65%),linear-gradient(118deg,transparent 28%,rgba(255,255,255,.07) 34%,transparent 40%),' +
    'linear-gradient(118deg,transparent 58%,rgba(255,255,255,.11) 61%,transparent 64%),linear-gradient(118deg,#171717,#262626 45%,#121212)}' +
    '#gate .gm{width:54px;color:#fff}#gate .gm svg{width:100%;height:auto;display:block}' +
    '#gate h1{margin:0;font-size:22px;font-weight:700}#gate p{margin:0;font-size:13px;color:rgba(255,255,255,.65);min-height:20px}' +
    '#gate .dots{display:flex;gap:14px;margin:6px 0 4px}#gate .dots i{width:14px;height:14px;border-radius:50%;border:2px solid rgba(255,255,255,.45);transition:.15s}' +
    '#gate .dots i.on{background:#f2582f;border-color:#f2582f;transform:scale(1.15)}' +
    '#gate .pad{display:grid;grid-template-columns:repeat(3,72px);gap:12px;direction:ltr}' +
    '#gate .pad button{height:72px;border-radius:50%;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.07);color:#fff;font:600 26px inherit;font-family:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '#gate .pad button:active{background:rgba(242,88,47,.6);transform:scale(.94)}#gate .pad .x{font-size:20px;color:rgba(255,255,255,.7)}' +
    '#gate.bad .dots{animation:gshake .4s}#gate.bad p{color:#ff8a62}' +
    '@keyframes gshake{20%,60%{transform:translateX(-9px)}40%,80%{transform:translateX(9px)}}' +
    '@media (prefers-reduced-motion:reduce){#gate .dots{animation:none!important}}';
  (document.head || root).appendChild(css);

  var pin = '', box;
  function paint() { var d = box.querySelectorAll('.dots i'), k; for (k = 0; k < 4; k++) d[k].className = k < pin.length ? 'on' : ''; }
  function msg(t, bad) { box.querySelector('p').textContent = t; box.classList.toggle('bad', !!bad); }
  function press(c) {
    if (pin.length >= 4) return;
    pin += c; paint(); msg('');
    if (pin.length === 4) setTimeout(check, 120);
  }
  function unlock() {
    if (!box) return;
    root.classList.remove('gate-on'); box.remove(); css.remove(); box = null;
    document.removeEventListener('keydown', onKey, true);
    try { window.dispatchEvent(new Event('wirdi-unlocked')); } catch (e) { /* */ }
    bootCloud();
  }
  // «رحلتي» تحمّل وِرْدي في إطار خلفي وهي مقفلة: حين يُفتح القفل في إحدى النافذتين تُفتح الأخرى فوراً
  window.addEventListener('storage', function (e) { if (e.key === KEY && e.newValue === HASH) unlock(); });
  function check() {
    if (h(SALT + pin) === HASH) { pin = ''; store.set(HASH); unlock(); }
    else { pin = ''; box.classList.remove('bad'); void box.offsetWidth; paint(); msg('الرمز غير صحيح', true); }
  }
  function onKey(e) {
    if (e.key >= '0' && e.key <= '9') { e.preventDefault(); press(e.key); }
    else if (e.key === 'Backspace') { e.preventDefault(); pin = pin.slice(0, -1); paint(); msg(''); }
  }
  function build() {
    box = document.createElement('div'); box.id = 'gate'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'أدخل الرمز');
    var keys = '', n;
    for (n = 1; n <= 9; n++) keys += '<button type="button" data-k="' + n + '">' + n + '</button>';
    keys += '<span></span><button type="button" data-k="0">0</button><button type="button" class="x" data-k="x" aria-label="مسح">⌫</button>';
    box.innerHTML =
      '<div class="gm"><svg viewBox="0 0 796 1175" fill="currentColor" aria-hidden="true"><polygon points="398,0 795,738 645,958 314,342 213,342"/><polygon points="87,577 355,577 150,958 0,738"/><polygon points="400,668 534,922 398,1175 264,925"/></svg></div>' +
      '<h1>رحلتي</h1><p>أدخل الرمز للمتابعة</p><div class="dots"><i></i><i></i><i></i><i></i></div><div class="pad">' + keys + '</div>';
    box.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-k]'); if (!b) return;
      if (b.dataset.k === 'x') { pin = pin.slice(0, -1); paint(); msg(''); } else press(b.dataset.k);
    });
    document.body.appendChild(box);
    document.addEventListener('keydown', onKey, true);
  }
  if (document.body) build(); else document.addEventListener('DOMContentLoaded', build);
})();
