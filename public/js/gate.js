/* قفل برمز من ٤ أرقام + دخول تلقائي لحسابك في Supabase + مزامنة تلقائية للبيانات (حساب واحد).
   يُحمَّل أول شيء في <head> في «رحلتي» ووِرْدي (نسختان متطابقتان تُولَّدان بـ tools/set_pin.py).

   ما يفعله:
   1) القفل: الواجهة لا تظهر قبل الرمز؛ النجاح يُحفظ على الجهاز («?lock» في الرابط يعيد القفل).
   2) الدخول: كلمة مرور حسابك = اشتقاق PBKDF2 من الرمز + بريد الحساب (لا تُكتب في الكود). أول مرة يُنشأ الحساب، وبعدها يدخل تلقائياً.
   3) المزامنة: كل تعديل على بيانات وِرْدي (wirdi.v1) أو رحلتي (hub.v1) يُرفع بعد ثوانٍ؛ وعند الفتح/العودة للتطبيق تُسحب أحدث نسخة
      من أي جهاز (ثم تُعاد الصفحة مرة واحدة). عند التعارض تفوز الأحدث وتُحفظ الخاسرة في wirdi.cloud.backup.*.

   تنبيه أمني صريح: حماية بياناتك السحابية = رمز من ٤ أرقام (١٠٬٠٠٠ احتمال) خلف حدّ محاولات Supabase — أفضل من ستار بلا حماية
   لكنها ليست قوية؛ لا تحفظ هنا ما يضرّك لو كُشف. بريد الحساب ظاهر في هذا الملف العام (يُحدَّد بـ tools/set_pin.py --email). */
(function () {
  'use strict';
  var KEY = 'wirdi.gate.v2', HASH = '2a49e1100fde1', SALT = 'wirdi-gate:';
  var CLOUD = { url: 'https://lnipyhvrrluusplhewiz.supabase.co', anon: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxuaXB5aHZycmx1dXNwbGhld2l6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyNzI1NDgsImV4cCI6MjExMjg0ODU0OH0.WdSeXQ9BFUTxXkqxUzzkSMMuva8ZnkK9y8rstOdaaJY', email: 'abdarhemsheet@gmail.com' };
  var AUTH = 'wirdi.auth', CRED = 'wirdi.cloud.cred', META = 'wirdi.cloud.meta', LAST = 'wirdi.cloud.last', BACKUP = 'wirdi.cloud.backup.';
  var noop = function () {};

  /* ---------- تخزين آمن ---------- */
  var origSet = Storage.prototype.setItem;
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { origSet.call(localStorage, k, v); } catch (e) { /* */ } }
  function jparse(s) { try { return JSON.parse(s); } catch (e) { return null; } }
  var store = { get: function () { return ls(KEY); }, set: function (v) { lsSet(KEY, v); }, del: function () { try { localStorage.removeItem(KEY); } catch (e) { /* */ } } };

  /* ---------- تجزئة الرمز المحلية (cyrb53) ---------- */
  function h(s) {
    var a = 0xdeadbeef, b = 0x41c6ce57, c, i;
    for (i = 0; i < s.length; i++) { c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(16);
  }

  /* ============================ السحابة ============================ */
  var TABLES = [
    { t: 'wirdi_state', k: 'wirdi.v1', empty: function (o) { return !(o.segments && o.segments.length) && !Object.keys(o.log || {}).length; } },
    { t: 'hub_state', k: 'hub.v1', empty: function (o) {
      var d = o.discipline || {};
      return !Object.keys(o.done || {}).length && !(o.personal || []).length && !(o.customSeries || []).length && !Object.keys(o.adhkar || {}).length &&
             !Object.keys(d.log || {}).length && !Object.keys(d.scores || {}).length; } }
  ];
  function cloudOn() { return !!CLOUD.email && !!CLOUD.url; }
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

  async function derive(pin) {
    var enc = new TextEncoder();
    var key = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
    var bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode('wirdi-cloud-v1:' + CLOUD.email), iterations: 150000, hash: 'SHA-256' }, key, 256);
    return hex(new Uint8Array(bits));
  }
  async function authReq(path, body) {
    var r = await fetch(CLOUD.url + '/auth/v1/' + path, { method: 'POST', headers: { apikey: CLOUD.anon, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    var j = await r.json().catch(function () { return {}; });
    return { ok: r.ok, j: j };
  }
  function saveSession(j) { lsSet(AUTH, JSON.stringify(j)); }
  function errText(j) { return String((j && (j.error_description || j.msg || j.message || j.error_code || j.error)) || '').toLowerCase(); }

  /* يدخل بكلمة المرور المخزّنة؛ وإن كان الحساب غير موجود يُنشئه. يعيد: ok | created | confirm | error:... ويرمي عند انقطاع الشبكة */
  async function ensureSession(pw, allowSignup) {
    var r = await authReq('token?grant_type=password', { email: CLOUD.email, password: pw });
    if (r.ok && r.j.access_token) { saveSession(r.j); return 'ok'; }
    var msg = errText(r.j);
    if (/not confirmed/.test(msg)) return 'confirm';
    if (allowSignup && /invalid login|invalid_credentials|invalid grant/.test(msg)) {
      var s = await authReq('signup', { email: CLOUD.email, password: pw });
      if (s.ok && s.j.access_token) { saveSession(s.j); return 'created'; }
      if (s.ok) return 'confirm';          // أُنشئ ويحتاج تأكيد البريد (أو الحساب موجود بكلمة مرور أخرى)
      return 'error:' + errText(s.j);
    }
    return 'error:' + msg;
  }
  var reloginFailAt = 0;
  async function relogin() {                               // محاولة خلفية بكلمة المرور المخزّنة (بلا إنشاء حساب، وبفاصل دقيقة بعد الفشل)
    var c = jparse(ls(CRED)); if (!c || c.e !== CLOUD.email) return null;
    if (Date.now() - reloginFailAt < 60000) return null;
    var out = null;
    try { var st = await ensureSession(c.p, false); out = (st === 'ok' || st === 'created') ? (jparse(ls(AUTH)) || {}).access_token : null; } catch (e) { out = null; }
    if (!out) reloginFailAt = Date.now();
    return out;
  }
  async function token() {
    var a = jparse(ls(AUTH));
    if (a && a.user && a.user.email !== CLOUD.email) a = null;          // جلسة حساب آخر: تُتجاهل
    if (a && a.access_token) {
      if (a.expires_at && Date.now() / 1000 > a.expires_at - 60) {
        try { var r = await authReq('token?grant_type=refresh_token', { refresh_token: a.refresh_token }); if (r.ok && r.j.access_token) { saveSession(r.j); return r.j.access_token; } } catch (e) { return null; }
        return await relogin();
      }
      return a.access_token;
    }
    return await relogin();
  }
  function uid() { var a = jparse(ls(AUTH)); return a && a.user && a.user.id; }
  async function rget(table) {
    var tk = await token(), u = uid(); if (!tk || !u) return undefined;
    var r = await fetch(CLOUD.url + '/rest/v1/' + table + '?user_id=eq.' + u + '&select=data,updated_at', { headers: { apikey: CLOUD.anon, Authorization: 'Bearer ' + tk } });
    if (!r.ok) throw new Error('get ' + r.status);
    var rows = await r.json();
    return rows[0] || null;
  }
  async function rput(table, data) {
    var tk = await token(), u = uid(); if (!tk || !u) throw new Error('noauth');
    var now = new Date().toISOString();
    var r = await fetch(CLOUD.url + '/rest/v1/' + table, { method: 'POST',
      headers: { apikey: CLOUD.anon, Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ user_id: u, data: data, updated_at: now }) });
    if (!r.ok) throw new Error('put ' + r.status);
    return now;
  }

  var adopting = false;
  function adopt(sp, remote, snapAt) {
    if (recentReload()) return 'skipped';
    adopting = true; try { origSet.call(localStorage, sp.k, JSON.stringify(remote.data)); } finally { adopting = false; }
    setMeta(sp.k, { syncedAt: remote.updated_at, pushedMs: snapAt, mt: snapAt });
    return 'adopted';
  }
  /* مزامنة مفتاح واحد: يعيد none | same | pushed | adopted | skipped | noauth */
  async function syncKey(sp) {
    var snapAt = Date.now();
    var remote = await rget(sp.t);
    if (remote === undefined) return 'noauth';
    var raw = ls(sp.k), local = raw ? jparse(raw) : null, m = meta()[sp.k] || {};
    var localEmpty = !local || sp.empty(local);
    async function push() { var ts = await rput(sp.t, local); setMeta(sp.k, { syncedAt: ts, pushedMs: snapAt }); return 'pushed'; }
    if (!remote) return localEmpty ? 'none' : await push();
    if (localEmpty) return adopt(sp, remote, snapAt);
    if (stable(local) === stable(remote.data)) { setMeta(sp.k, { syncedAt: remote.updated_at, pushedMs: snapAt, mt: Math.min(m.mt || 0, snapAt) }); return 'same'; }
    if (m.syncedAt === remote.updated_at) return await push();               // السحابة لم تتغيّر منذ آخر مزامنة ← تعديلي محلي
    var dirty = (m.mt || 0) > (m.pushedMs || 0), rts = Date.parse(remote.updated_at);
    if (dirty && m.mt > rts) { lsSet(BACKUP + 'remote.' + sp.k, JSON.stringify(remote.data)); return await push(); }   // تعديلي أحدث من السحابة (نحتفظ بنسختها المُستبدَلة)
    lsSet(BACKUP + sp.k, raw);                                                 // نسخة احتياطية لما سيُستبدل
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
  window.WirdiCloud = { sync: function () { return syncAll({ reload: true }); }, last: function () { return jparse(ls(LAST)); }, enabled: cloudOn };

  /* كل كتابة على مفتاحَي البيانات تُحدّث وقت التعديل المحلي وتجدول مزامنة (دفع) بعد ثوانٍ */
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

  function bootCloud() {                                  // على الجهاز المفتوح أصلاً: سحب/دفع عند الفتح وعند العودة للتطبيق
    if (window !== window.top || !cloudOn()) return;
    var lastRun = 0;
    function run() { if (Date.now() - lastRun < 30000) return; lastRun = Date.now(); syncAll({ reload: true }).catch(noop); }
    setTimeout(run, 700);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') run(); });
    window.addEventListener('online', function () { lastRun = 0; run(); });
  }

  /* ============================ القفل ============================ */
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
    '#gate h1{margin:0;font-size:22px;font-weight:700}#gate p{margin:0;font-size:13px;color:rgba(255,255,255,.65);min-height:36px;max-width:300px;text-align:center;line-height:1.6}' +
    '#gate .dots{display:flex;gap:14px;margin:6px 0 4px}#gate .dots i{width:14px;height:14px;border-radius:50%;border:2px solid rgba(255,255,255,.45);transition:.15s}' +
    '#gate .dots i.on{background:#f2582f;border-color:#f2582f;transform:scale(1.15)}' +
    '#gate .pad{display:grid;grid-template-columns:repeat(3,72px);gap:12px;direction:ltr}' +
    '#gate .pad button{height:72px;border-radius:50%;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.07);color:#fff;font:600 26px inherit;font-family:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '#gate .pad button:active{background:rgba(242,88,47,.6);transform:scale(.94)}#gate .pad .x{font-size:20px;color:rgba(255,255,255,.7)}' +
    '#gate.busy .pad,#gate.busy .dots{opacity:.35;pointer-events:none}#gate.busy p{color:#ffb59e}' +
    '#gate.bad .dots{animation:gshake .4s}#gate.bad p{color:#ff8a62}' +
    '@keyframes gshake{20%,60%{transform:translateX(-9px)}40%,80%{transform:translateX(9px)}}' +
    '@media (prefers-reduced-motion:reduce){#gate .dots{animation:none!important}}';
  (document.head || root).appendChild(css);

  var pin = '', box, busy = false;
  function paint() { var d = box.querySelectorAll('.dots i'), k; for (k = 0; k < 4; k++) d[k].className = k < pin.length ? 'on' : ''; }
  function msg(t, bad) { box.querySelector('p').textContent = t; box.classList.toggle('bad', !!bad); }
  function press(c) {
    if (busy || pin.length >= 4) return;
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
  // «رحلتي» تحمّل وِرْدي في إطار خلفي وهي مقفلة: حين يُفتح القفل في إحدى النافذتين تُفتح الأخرى فوراً (حدث storage بين النوافذ)
  window.addEventListener('storage', function (e) { if (e.key === KEY && e.newValue === HASH) unlock(); });
  function sleep(ms, v) { return new Promise(function (r) { setTimeout(function () { r(v); }, ms); }); }
  var MSGS = {
    confirm: 'أُرسلت رسالة تأكيد إلى بريدك — افتحها مرة واحدة، ثم تعمل المزامنة تلقائياً. (وإن كان الحساب موجوداً بكلمة مرور أخرى فلن يدخل بهذا الرمز.)',
    rate: 'وصلتَ إلى حدّ رسائل البريد في Supabase (رسالتان كل ساعة). تعمل محلياً الآن — اكتب الرمز مرة أخرى بعد ساعة، أو عطّل «Confirm email» من لوحة Supabase فيعمل فوراً.',
    offline: 'لا يوجد اتصال — تعمل محلياً الآن وتتزامن بياناتك تلقائياً عند عودة الإنترنت.'
  };
  async function afterPin(p) {
    busy = true; box.classList.add('busy'); msg('جارٍ الاتصال بحسابك…');
    var note = '', adoptedAny = false, retry = false, st;
    try {
      lsSet(CRED, JSON.stringify({ e: CLOUD.email, p: await derive(p) }));
      st = await Promise.race([ensureSession(jparse(ls(CRED)).p, true), sleep(15000, 'offline')]);
      if (st === 'ok' || st === 'created') {
        msg('جارٍ مزامنة بياناتك…');
        var res = await Promise.race([syncAll({ reload: false }), sleep(15000, [])]);
        adoptedAny = (res || []).join().indexOf(':adopted') >= 0;
      } else if (st === 'confirm') note = MSGS.confirm;
      else if (st === 'offline') note = MSGS.offline;
      else { var em = String(st).replace(/^error:/, ''); note = /rate limit/i.test(em) ? MSGS.rate : 'تعذّر الدخول للحساب (' + em + ') — تعمل محلياً الآن.'; retry = true; }
    } catch (e) { note = MSGS.offline; }
    if (adoptedAny) { markReload(); location.reload(); return; }
    if (note) { box.classList.remove('busy'); msg(note, false); await sleep(note === MSGS.offline ? 2200 : 8000); }
    unlock();
    if (retry) store.del();                       // فشل لا يُصلحه الانتظار وحده: يُطلب الرمز في الفتح التالي لإعادة المحاولة
  }
  function check() {
    if (h(SALT + pin) === HASH) {
      var p = pin; pin = ''; store.set(HASH);
      if (!cloudOn() || !(window.crypto && crypto.subtle)) { unlock(); return; }
      afterPin(p);
    } else { pin = ''; box.classList.remove('bad'); void box.offsetWidth; paint(); msg('الرمز غير صحيح', true); }
  }
  function onKey(e) {
    if (busy) return;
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
      if (busy) return;
      var b = e.target.closest && e.target.closest('button[data-k]'); if (!b) return;
      if (b.dataset.k === 'x') { pin = pin.slice(0, -1); paint(); msg(''); } else press(b.dataset.k);
    });
    document.body.appendChild(box);
    document.addEventListener('keydown', onKey, true);
  }
  if (document.body) build(); else document.addEventListener('DOMContentLoaded', build);
})();
