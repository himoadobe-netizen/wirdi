/* رحلتي — التطبيق الموحّد: الرئيسية · وِرْدي (/wird/) · الأذكار · الفيديوهات · المهم · انضباطي · الإحصائيات · الإعدادات.
   وِرْدي يعيش في /wird/ على نفس النطاق ويُعرض داخل إطار دائم (#wirdHost) ← سريع ولا يُعاد تحميله في كل تنقّل. */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const KEY = 'hub.v1';
const WIRD_STATE_KEY = 'wirdi.v1';
const THEME_KEY = 'wirdi.theme';
const WIRD_FRAME = 'wird/index.html?embed=1';
const WIRD_SETTINGS_FRAME = 'wird/index.html?embed=plan';
const WIRD_REVIEW_FRAME = 'wird/index.html?embed=plan&pg=review';

/* ---------- أيقونات ---------- */
const MARK = '<svg class="mark" viewBox="0 0 796 1175" fill="currentColor" aria-hidden="true"><polygon points="398,0 795,738 645,958 314,342 213,342"/><polygon points="87,577 355,577 150,958 0,738"/><polygon points="400,668 534,922 398,1175 264,925"/></svg>';
const P = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  play: '<rect x="3" y="5" width="18" height="14" rx="3.5"/><path d="M10.2 9.4v5.2l4.4-2.6z"/>',
  list: '<path d="M9.5 6H20M9.5 12H20M9.5 18H20"/><path d="M3.5 6l1.3 1.3L7 5M3.5 12l1.3 1.3L7 11M3.5 18l1.3 1.3L7 17"/>',
  shield: '<path d="M12 3l7 3v5c0 4.8-3 8.8-7 10-4-1.2-7-5.2-7-10V6l7-3z"/><path d="M9 12.2l2 2 4-4"/>',
  stats: '<path d="M5 20V11M12 20V5M19 20v-7"/>',
  book: '<path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z"/><path d="M12 6.5v13"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  back: '<path d="M9 5l7 7-7 7"/>',
  moon: '<path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  beads: '<circle cx="12" cy="5" r="2.2"/><circle cx="18.2" cy="9" r="2.2"/><circle cx="18.2" cy="15.5" r="2.2"/><circle cx="12" cy="19" r="2.2"/><circle cx="5.8" cy="15.5" r="2.2"/><circle cx="5.8" cy="9" r="2.2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
};
const ico = (k, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[k] || ''}</svg>`;
const PLAYTRI = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- التواريخ والحالة ---------- */
const fmtDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => fmtDate(new Date());
const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); const x = new Date(y, m - 1, d); x.setDate(x.getDate() + n); return fmtDate(x); };
const dayOfYear = () => { const n = new Date(); return Math.floor((n - new Date(n.getFullYear(), 0, 0)) / 86400000); };

const DEFAULT_DISCIPLINE = [
  { id: 'd1', t: 'الصلوات الخمس في وقتها' },
  { id: 'd2', t: 'البعد عن الملهيات وتضييع الوقت' },
  { id: 'd3', t: 'النوم المبكر قبل منتصف الليل' },
  { id: 'd4', t: 'إنجاز مهام اليوم بتركيز' },
];
const blank = () => ({
  done: {},
  personal: [],
  customSeries: [],
  adhkar: {},
  noSplash: false,
  discipline: { items: DEFAULT_DISCIPLINE.map((x) => ({ ...x })), log: {}, scores: {}, targetPct: 75 },
});
let S = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    const b = blank();
    const out = Object.assign(b, raw);
    out.discipline = Object.assign(b.discipline, raw.discipline || {});
    if (!Array.isArray(out.discipline.items) || !out.discipline.items.length) out.discipline.items = b.discipline.items;
    if (!Array.isArray(out.customSeries)) out.customSeries = [];
    out.discipline.log ||= {};
    out.discipline.scores ||= {};
    return out;
  } catch (e) { return blank(); }
})();
const save = () => { updateTodayDiscipline(); localStorage.setItem(KEY, JSON.stringify(S)); scheduleHubPush(); };
{ const ks = Object.keys(S.adhkar || {}).sort(); while (ks.length > 35) delete S.adhkar[ks.shift()]; }

/* ---------- حسابي والمزامنة السحابية (Supabase الموحد لرحلتي + وِرْدي) ---------- */
const SUPA_URL = 'https://lnipyhvrrluusplhewiz.supabase.co';
const SUPA_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxuaXB5aHZycmx1dXNwbGhld2l6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyNzI1NDgsImV4cCI6MjExMjg0ODU0OH0.WdSeXQ9BFUTxXkqxUzzkSMMuva8ZnkK9y8rstOdaaJY';
const AUTH_KEY = 'wirdi.auth';
const readAuth = () => { try { return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); } catch (e) { return null; } };
const writeAuth = (a) => a ? localStorage.setItem(AUTH_KEY, JSON.stringify(a)) : localStorage.removeItem(AUTH_KEY);
const authUser = () => { const a = readAuth(); return a?.user ? { id: a.user.id, email: a.user.email } : null; };
async function supaAuth(path, body) {
  const r = await fetch(`${SUPA_URL}/auth/v1/${path}`, { method: 'POST', headers: { apikey: SUPA_ANON, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error_description || j.msg || j.message || 'تعذّر تسجيل الدخول');
  if (j.access_token) writeAuth(j);
  return j;
}
async function supaToken() {
  let a = readAuth(); if (!a?.access_token) return null;
  if (a.expires_at && Date.now() / 1000 > a.expires_at - 60 && a.refresh_token) {
    try { a = await supaAuth('token?grant_type=refresh_token', { refresh_token: a.refresh_token }); }
    catch (e) { writeAuth(null); return null; }
  }
  return a.access_token;
}
async function supaPushTable(table, dataObj) {
  const t = await supaToken(), u = authUser(); if (!t || !u || !dataObj) return false;
  const r = await fetch(`${SUPA_URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: { apikey: SUPA_ANON, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify({ user_id: u.id, data: dataObj, updated_at: new Date().toISOString() }),
  });
  return r.ok;
}
async function supaPullTable(table) {
  const t = await supaToken(), u = authUser(); if (!t || !u) return null;
  const r = await fetch(`${SUPA_URL}/rest/v1/${table}?user_id=eq.${u.id}&select=data,updated_at`, {
    headers: { apikey: SUPA_ANON, Authorization: `Bearer ${t}` },
  });
  if (!r.ok) return null;
  const rows = await r.json();
  return rows[0]?.data || null;
}
let syncT = null;
function scheduleHubPush() {
  // v41: الرفع التلقائي انتقل إلى js/gate.js (مزامنة ثنائية الاتجاه على مستوى التخزين). تُترك فارغة كي لا يتضارب رفعان.
}
async function syncAllNow(dir) {
  if (dir === 'push') {
    const ok1 = await supaPushTable('hub_state', S);
    const wst = readWirdi();
    if (wst) await supaPushTable('wirdi_state', wst);
    return ok1;
  }
  const hData = await supaPullTable('hub_state');
  const wData = await supaPullTable('wirdi_state');
  if (hData) { S = Object.assign(blank(), hData); localStorage.setItem(KEY, JSON.stringify(S)); }
  if (wData) localStorage.setItem(WIRD_STATE_KEY, JSON.stringify(wData));
  return !!(hData || wData);
}

let DATA = { series: [], adhkar: { cats: [] } };
const allSeries = () => [...DATA.series, ...(S.customSeries || [])];
const series = (id) => allSeries().find((s) => s.id === id);
function stats(s) {
  const m = S.done[s.id] || {};
  const n = s.eps.filter((e) => m[e.id]).length;
  const dt = s.eps.filter((e) => m[e.id] === today()).length;
  return { n, total: s.eps.length, doneToday: dt, next: s.eps.find((e) => !m[e.id]), pct: Math.round((100 * n) / s.eps.length), left: s.eps.length - n };
}
const isDone = (sid, eid) => !!(S.done[sid] || {})[eid];
function toggle(sid, eid) {
  const m = S.done[sid] || (S.done[sid] = {});
  if (m[eid]) delete m[eid]; else m[eid] = today();
  save();
}
const theme = () => document.documentElement.dataset.theme || 'light';
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* */ }
  const m = $('meta[name=theme-color]'); if (m) m.content = t === 'dark' ? '#171717' : '#212121';
}

/* ---------- حالة وِرْدي الحقيقية (نفس النطاق) ---------- */
function readWirdi() {
  try { const st = JSON.parse(localStorage.getItem(WIRD_STATE_KEY)); return st && st.v === 1 ? st : null; } catch (e) { return null; }
}
function wirdToday() {
  const st = readWirdi(); if (!st) return null;
  const lg = (st.log || {})[today()] || {}, r = lg.rated || {}, tr = (st.settings && st.settings.tracks) || {};
  const list = [];
  if (!st.settings || st.settings.nearReview !== false) list.push(['near', 'تسميع الأمس', r.near]);
  list.push(['new', 'الجديد', lg.q]);
  if (!tr.asc || tr.asc.on !== false) list.push(['asc', 'صاعدة', r.asc]);
  if (!tr.desc || tr.desc.on !== false) list.push(['desc', 'نازلة', r.desc]);
  return { done: !!lg.done, tracks: list.map(([k, l, q]) => ({ k, l, q: q || null })) };
}

/* ---------- الأذكار والمهام الشخصية: مساعدات ---------- */
const EVENING_FROM = 15;
const uid = () => Math.random().toString(36).slice(2, 8);
const dhCat = (id) => ((DATA.adhkar && DATA.adhkar.cats) || []).find((c) => c.id === id);
const dhItems = (id) => (dhCat(id) || {}).items || [];
const normAr = (t) => String(t).replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[إأآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();
const dhCount = (w, id, d = today()) => (((S.adhkar || {})[d] || {})[w] || {})[id] || 0;
function dhState(w, d = today()) {
  const it = dhItems(w), k = it.filter((i) => dhCount(w, i.id, d) >= i.n).length;
  return { k, total: it.length, done: it.length > 0 && k === it.length };
}
function dhDailyPick() {
  const cats = ((DATA.adhkar && DATA.adhkar.cats) || []).filter((c) => c.id !== 'm' && c.id !== 'e' && c.items && c.items.length);
  if (!cats.length) return null;
  return cats[dayOfYear() % cats.length];
}
function personalVisible(p) { if (p.daily) return true; const log = p.log || {}; return !Object.keys(log).length || !!log[today()]; }
const isArchived = (p) => !p.daily && Object.keys(p.log || {}).length > 0 && !(p.log || {})[today()];
const lastDone = (p) => Object.keys(p.log || {}).sort().pop();

/* ---------- انضباطي: حساب النسبة والسلسلة ---------- */
function disciplineBreakdown() {
  const d = today(), h = new Date().getHours();
  const wd = wirdToday();
  const wTime = h < EVENING_FROM ? 'm' : 'e';
  const dh = dhState(wTime, d);
  const vidDone = allSeries().some((s) => stats(s).doneToday > 0);
  const pers = (S.personal || []).filter(personalVisible);
  const persDone = pers.filter((p) => p.log && p.log[d]).length;
  const items = (S.discipline && S.discipline.items) || [];
  const dlog = ((S.discipline && S.discipline.log) || {})[d] || {};
  const indDone = items.filter((x) => dlog[x.id]).length;

  let pts = 0, max = 0;
  // مكونات اليوم (وزن متوازن)
  max += 3; if (wd && wd.done) pts += 3;
  max += 2; if (dh.done) pts += 2; else if (dh.k > 0) pts += 1;
  max += 2; if (vidDone) pts += 2;
  if (pers.length) { max += 1; if (persDone === pers.length) pts += 1; }
  if (items.length) { max += items.length; pts += indDone; }

  const pct = max ? Math.round((100 * pts) / max) : 0;
  const target = (S.discipline && S.discipline.targetPct) || 75;
  const label = pct >= 85 ? 'انضباط عالٍ 🔥' : pct >= target ? 'منضبط ✓' : pct >= 45 ? 'جيد — واصل' : 'يحتاج شدّ حيل';
  return {
    pct, target, label, ok: pct >= target,
    auto: [
      { l: 'وِرْدي اليوم', done: !!(wd && wd.done), href: '#/wird' },
      { l: h < EVENING_FROM ? 'أذكار الصباح' : 'أذكار المساء', done: dh.done, href: `#/adhkar/${wTime}` },
      { l: 'فيديو اليوم', done: vidDone, href: '#/videos' },
      { l: pers.length ? `المهام (${persDone}/${pers.length})` : 'المهام الشخصية', done: pers.length ? persDone === pers.length : true, href: '#/indibat' },
    ],
    items, dlog, indDone,
  };
}
function updateTodayDiscipline() {
  if (!S.discipline) return;
  const b = disciplineBreakdown();
  S.discipline.scores ||= {};
  S.discipline.scores[today()] = b.pct;
}
function indibatStreak() {
  const sc = (S.discipline && S.discipline.scores) || {}, target = (S.discipline && S.discipline.targetPct) || 75;
  let k = 0, d = today();
  if ((sc[d] || 0) >= target) k++;
  d = addDays(d, -1);
  while ((sc[d] || 0) >= target && k < 365) { k++; d = addDays(d, -1); }
  return k;
}

/* ---------- المهام ---------- */
function tasks() {
  const out = [], h = new Date().getHours();
  for (const [w, title, ic, due] of [['m', 'أذكار الصباح', 'sun', h < EVENING_FROM], ['e', 'أذكار المساء', 'moon', h >= EVENING_FROM]]) {
    const st = dhState(w);
    if (st.total && (due || st.done)) out.push({ id: 'dh-' + w, sec: 'الأذكار', ico: ic, title, sub: st.done ? 'تقبّل الله' : `${st.k} من ${st.total} ذكراً`, done: st.done, kind: 'adhkar', w });
  }
  const wd = wirdToday();
  out.push({
    id: 'wird', sec: 'وِرْدي', ico: 'book', title: 'ورد اليوم', kind: 'wird', chips: wd ? wd.tracks : null,
    sub: !wd ? 'لم تبدأ بعد — افتح وردك' : wd.done ? 'أُتمّ ورد اليوم' : `${wd.tracks.filter((t) => t.q).length} من ${wd.tracks.length} مسارات`,
    done: !!(wd && wd.done),
  });
  for (const s of allSeries()) {
    const st = stats(s);
    out.push({ id: 'v-' + s.id, sec: s.group ? 'الفيديوهات · ' + s.group : 'الفيديوهات', ico: s.icon === 'heart' ? 'heart' : 'bolt', title: s.title, sub: st.next ? st.next.t : 'اكتملت السلسلة 🎉', done: st.doneToday > 0 || !st.next, sid: s.id, eid: st.next && st.next.id, kind: 'video' });
  }
  for (const p of S.personal || []) {
    if (personalVisible(p)) out.push({ id: 'p-' + p.id, sec: p.daily ? 'مهمة يومية' : 'مهمة شخصية', ico: 'user', title: p.t, sub: p.daily ? 'تتكرر كل يوم' : '', done: !!(p.log && p.log[today()]), kind: 'personal', pid: p.id });
  }
  return out;
}
const pendingCount = () => tasks().filter((t) => !t.done).length;

/* ---------- تذكرة اليوم ---------- */
const QUOTES = [
  ['«أحبُّ الأعمال إلى الله أدومُها وإن قلّ»', 'متفق عليه'],
  ['«خيركم من تعلّم القرآن وعلّمه»', 'رواه البخاري'],
  ['«احرص على ما ينفعك، واستعن بالله ولا تعجز»', 'رواه مسلم'],
  ['«ألا بذكر الله تطمئن القلوب»', 'سورة الرعد · ٢٨'],
  ['«والذين جاهدوا فينا لنهدينّهم سبلنا»', 'سورة العنكبوت · ٦٩'],
  ['«فاذكروني أذكركم واشكروا لي ولا تكفرون»', 'سورة البقرة · ١٥٢'],
  ['«إنما الأعمال بالخواتيم»', 'رواه البخاري'],
  ['«نِعمتان مغبونٌ فيهما كثيرٌ من الناس: الصحة والفراغ»', 'رواه البخاري'],
  ['«القرآن حُجّةٌ لك أو عليك»', 'رواه مسلم'],
  ['«من سلك طريقاً يلتمس فيه علماً سهّل الله له به طريقاً إلى الجنة»', 'رواه مسلم'],
];

/* ---------- مكوّنات ---------- */
const thumb = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
const ytUrl = (s, id) => s.playlist ? `https://www.youtube.com/watch?v=${id}&list=${s.playlist}` : `https://www.youtube.com/watch?v=${id}`;
function ring(done, total) {
  const C = 2 * Math.PI * 22, f = total ? done / total : 0;
  return `<div class="ring${total && done === total ? ' full' : ''}"><svg viewBox="0 0 54 54"><circle class="tr" cx="27" cy="27" r="22"/><circle class="fg" cx="27" cy="27" r="22" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - f)).toFixed(1)}"/></svg><b>${done}/${total}</b></div>`;
}
function secIcons() {
  const p = pendingCount();
  const it = [
    { l: 'وِردي', i: 'book', href: '#/wird' },
    { l: 'الأذكار', i: 'beads', href: '#/adhkar' },
    { l: 'الفيديوهات', i: 'play', href: '#/videos' },
    { l: 'انضباطي', i: 'shield', href: '#/indibat', bd: p },
    { l: 'إحصائياتي', i: 'stats', href: '#/stats' },
  ];
  return `<div class="sec-icons">${it.map((x) => `<button class="si" data-act="go" data-href="${x.href}">
    <span class="c">${ico(x.i)}</span><span class="l">${x.l}</span>${x.bd ? `<span class="bd">${x.bd}</span>` : ''}</button>`).join('')}</div>`;
}
function seriesCard(s, tag = 'button') {
  const st = stats(s);
  return `<${tag} class="${tag === 'button' ? 'scard' : 'sl'}" data-act="go" data-href="#/s/${s.id}">
    <div class="sc-h"><span class="sc-i">${ico(s.icon)}</span><span class="sc-n"><b>${esc(s.title)}</b><small>${s.group ? esc(s.group) + ' · ' : ''}${esc(s.channel)}</small></span>
      ${st.doneToday ? '<span class="chip ok">✓ اليوم</span>' : ''}</div>
    <div class="bar"><i style="width:${st.pct}%"></i></div>
    <div class="sc-f"><span><b>${st.n}</b> من ${st.total}</span><span>${st.pct}%</span></div>
    ${st.next ? `<div class="sc-next"><small>${st.doneToday ? 'التالي' : 'فيديو اليوم'}</small>${esc(st.next.t)}</div>` : '<div class="sc-next"><small>🎉</small>أنهيت السلسلة كاملة</div>'}
  </${tag}>`;
}
function promoCard() {
  const cand = allSeries().map((s) => ({ s, st: stats(s) })).filter((x) => x.st.next);
  const pick = cand.find((x) => !x.st.doneToday) || cand[0];
  if (!pick) return `<div class="promo done-all"><div><div class="pr-k">أحسنت</div><div class="pr-t">أنهيت كل السلاسل 🎉</div></div></div>`;
  const { s, st } = pick, e = st.next, again = st.doneToday > 0;
  return `<div class="promo"><div>
      <div class="pr-k">${again ? 'أنجزت اليوم · التالي' : 'فيديو اليوم'}</div>
      <div class="pr-t">${esc(e.t)}</div>
      <div class="pr-s">${esc(s.title)} · ${st.n + 1} من ${st.total}</div>
      <button class="pr-btn" data-act="open" data-s="${s.id}" data-e="${e.id}">${PLAYTRI.replace('<svg', '<svg class="ic"')} شاهد على يوتيوب</button>
    </div>
    <button class="pr-img" data-act="open" data-s="${s.id}" data-e="${e.id}" aria-label="تشغيل"><img src="${thumb(e.id)}" alt="" loading="lazy"><i>${PLAYTRI}</i></button></div>`;
}
function dhWirdSection() {
  const h = new Date().getHours();
  const timeId = h < EVENING_FROM ? 'm' : 'e';
  const timeCat = dhCat(timeId);
  const pick = dhDailyPick();
  const card = (cat, tag, isDaily) => {
    if (!cat) return '';
    const st = dhState(cat.id), pct = st.total ? Math.round((100 * st.k) / st.total) : 0;
    return `<button class="dh-wird-card ${isDaily ? 'daily' : ''}" data-act="go" data-href="#/adhkar/${cat.id}">
      <div class="dhw-top">
        <span class="sc-n"><b>${esc(cat.title)}</b><small>${st.k} من ${st.total} ذكراً</small></span>
        <span class="dhw-tag">${st.done ? '✓ أُتمّ' : tag}</span>
      </div>
      <div class="bar"><i style="width:${pct}%"></i></div>
    </button>`;
  };
  return `<div class="sh"><h2>وِردك من الأذكار</h2><button class="more" data-act="go" data-href="#/adhkar">كل الأذكار</button></div>
    <div class="dh-wird-list">${card(timeCat, h < EVENING_FROM ? 'وِرد الصباح' : 'وِرد المساء', false)}${card(pick, 'وِرد اليوم المتجدد', true)}</div>`;
}
const themeBtn = () => `<button class="icon-btn" data-act="theme" aria-label="الوضع النهاري/الليلي">${ico(theme() === 'dark' ? 'sun' : 'moon')}</button>`;
const statsBtn = () => `<button class="icon-btn" data-act="go" data-href="#/stats" aria-label="إحصائياتي" title="إحصائياتي">${ico('stats')}</button>`;
function topBar(title, meta, back) {
  return `<header class="top">${back ? `<button class="icon-btn" data-act="go" data-href="${back}" aria-label="رجوع">${ico('back')}</button>` : ''}
    <h1>${esc(title)}</h1>${meta ? `<span class="meta">${esc(meta)}</span>` : ''}<span class="hero-act">${statsBtn()}${themeBtn()}</span></header>`;
}

/* ---------- الصفحات ---------- */
function viewHome() {
  const t = tasks(), pend = t.filter((x) => !x.done).length, dn = t.length - pend;
  const h = new Date().getHours();
  const greet = h < 12 ? 'صباح الخير' : h < 18 ? 'نهارك سعيد' : 'مساء الخير';
  const date = new Intl.DateTimeFormat('ar-LY-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  const ind = disciplineBreakdown(), strk = indibatStreak(), wd = wirdToday();
  const nextT = t.find((x) => !x.done);
  const nextHref = !nextT ? '#/indibat' : nextT.kind === 'wird' ? '#/wird' : nextT.kind === 'adhkar' ? `#/adhkar/${nextT.w}` : nextT.kind === 'video' ? `#/s/${nextT.sid}` : '#/indibat';
  const [qt, qs] = QUOTES[dayOfYear() % QUOTES.length];
  return `<header class="hero">
      <div class="hero-top"><span class="logo">${MARK}</span>
        <div class="hello"><b>${greet}</b><span>${date}</span></div>
        <div class="hero-act">${statsBtn()}${themeBtn()}</div></div>
      <div class="hero-sum">${ring(dn, t.length)}
        <div class="hs-t"><b>${pend ? `باقي ${pend} ${pend === 1 ? 'مهمة' : 'مهام'} اليوم` : 'أنجزت مهام اليوم كلها ✨'}</b><small>${dn} من ${t.length} منجزة</small></div>
        <button class="hs-go" data-act="go" data-href="#/indibat">انضباطي</button></div>
    </header>
    <button class="pulse-bar" data-act="go" data-href="#/indibat" style="width:calc(100% - 32px)">
      <span class="pl-item">🛡️ انضباطك: <b>${ind.pct}%</b></span>
      <span class="pl-item">📖 وِرْدي: <b>${wd && wd.done ? 'تمّ ✓' : 'متبقٍ'}</b></span>
      <span class="pl-item">🔥 <b>${strk}</b> يوم</span>
    </button>
    ${secIcons()}
    ${nextT ? `<div class="next-card" data-act="go" data-href="${nextHref}"><div><small>خطوتك التالية الآن</small><b>${esc(nextT.title)}</b></div><span class="go">ابدأ</span></div>` : ''}
    ${promoCard()}
    <div class="sh"><h2>سلاسلك</h2><button class="more" data-act="go" data-href="#/videos">عرض الكل</button></div>
    <div class="hscroll">${allSeries().map((s) => seriesCard(s)).join('')}</div>
    ${dhWirdSection()}
    <div class="quote-card"><small>تذكرة اليوم</small><p>${qt}</p><span>${qs}</span></div>`;
}
function groupSeries() {
  const gs = [];
  for (const sr of allSeries()) { const g = sr.group || 'سلاسل'; let o = gs.find((x) => x.g === g); if (!o) gs.push((o = { g, list: [] })); o.list.push(sr); }
  return gs;
}
function viewVideos() {
  const srvs = allSeries();
  const total = srvs.reduce((a, s) => a + s.eps.length, 0), done = srvs.reduce((a, s) => a + stats(s).n, 0);
  return `${topBar('الفيديوهات', `${done} / ${total}`)}
    ${groupSeries().map((o) => `<div class="sh"><h2>${esc(o.g)}</h2><span class="meta">${o.list.length} ${o.list.length === 1 ? 'سلسلة' : 'سلاسل'}</span></div>
      <div class="vlist g">${o.list.map((sr) => seriesCard(sr, 'a')).join('')}</div>`).join('')}`;
}
let FILTER = 'all';
function viewSeries(id) {
  const s = series(id); if (!s) return viewVideos();
  const st = stats(s);
  const rows = s.eps.map((e, i) => ({ e, i, d: isDone(s.id, e.id) })).filter((x) => FILTER === 'all' || (FILTER === 'done' ? x.d : !x.d));
  const nextId = st.next && st.next.id;
  const list = rows.length ? rows.map(({ e, i, d }) => {
    const isT = e.id === nextId;
    return `<div class="ep ${d ? 'done' : ''} ${isT ? 'today' : ''}" ${isT ? 'id="today-ep"' : ''}>
      <button class="th" data-act="open" data-s="${s.id}" data-e="${e.id}" aria-label="تشغيل"><img src="${thumb(e.id)}" alt="" loading="lazy"><i>${PLAYTRI}</i></button>
      <button class="tx" data-act="open" data-s="${s.id}" data-e="${e.id}"><small>${i + 1}${isT ? ' <span class="chip today">اليوم</span>' : ''}${d ? ' <span class="chip ok">✓ تمّ</span>' : ''}</small><b>${esc(e.t)}</b></button>
      <button class="ck${popc('ep:' + s.id + ':' + e.id)}" data-act="toggle" data-s="${s.id}" data-e="${e.id}" aria-label="${d ? 'إلغاء التمام' : 'تمّ'}">${ico('check')}</button></div>`;
  }).join('') : `<div class="empty"><div class="ei">${ico('check')}</div><b>${FILTER === 'done' ? 'لا شيء منجز بعد' : 'لا شيء متبقٍ 🎉'}</b>${FILTER === 'done' ? 'ابدأ بفيديو اليوم' : 'أنهيت كل الحلقات'}</div>`;
  return `${topBar(s.title, '', '#/videos')}
    <div class="s-hero"><div class="sc-h"><span class="sc-i">${ico(s.icon)}</span><span class="sc-n"><b>${esc(s.title)}</b><small>${esc(s.channel)} · ${esc(s.note || '')}</small></span></div>
      <div class="bar"><i style="width:${st.pct}%"></i></div>
      <div class="s-stats"><div><b>${st.n}</b><small>تمّ</small></div><div><b>${st.left}</b><small>مزال</small></div><div><b>${st.pct}%</b><small>الإنجاز</small></div></div></div>
    ${st.next ? `<div class="promo" style="margin-top:14px"><div><div class="pr-k">${st.doneToday ? 'أنجزت اليوم · التالي' : 'فيديو اليوم'}</div><div class="pr-t">${esc(st.next.t)}</div>
      <div class="pr-s">الحلقة ${st.n + 1} من ${st.total}</div><button class="pr-btn" data-act="open" data-s="${s.id}" data-e="${st.next.id}">${PLAYTRI.replace('<svg', '<svg class="ic"')} شاهد على يوتيوب</button></div>
      <button class="pr-img" data-act="open" data-s="${s.id}" data-e="${st.next.id}" aria-label="تشغيل"><img src="${thumb(st.next.id)}" alt="" loading="lazy"><i>${PLAYTRI}</i></button></div>` : ''}
    <div class="tabs" role="tablist">${[['all', `الكل (${st.total})`], ['todo', `مزال (${st.left})`], ['done', `تمّ (${st.n})`]].map(([k, l]) => `<button role="tab" class="${FILTER === k ? 'on' : ''}" data-act="filter" data-f="${k}">${l}</button>`).join('')}</div>
    <div class="eps">${list}</div>`;
}
const CHIP = { good: ['ok', '✓'], weak: ['weak', '↻'] };
let ADDING = false, ADDKIND = 'once', ADDTEXT = '';
function viewMuhim() { return viewIndibat(); }
function viewAdhkar() {
  const h = new Date().getHours(), cats = (DATA.adhkar && DATA.adhkar.cats) || [];
  const feat = (id, ic) => {
    const c = dhCat(id); if (!c) return '';
    const st = dhState(id), pct = st.total ? Math.round((100 * st.k) / st.total) : 0, now = (id === 'm') === (h < EVENING_FROM);
    return `<button class="sl dh-card" data-act="go" data-href="#/adhkar/${id}">
      <div class="sc-h"><span class="sc-i">${ico(ic)}</span><span class="sc-n"><b>${esc(c.title)}</b><small>${st.total} ذكراً</small></span>${st.done ? '<span class="chip ok">✓ تمّ</span>' : now ? '<span class="chip today">الآن</span>' : ''}</div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <div class="sc-f"><span><b>${st.k}</b> من ${st.total}</span><span>${pct}%</span></div></button>`;
  };
  const others = cats.filter((c) => c.id !== 'm' && c.id !== 'e');
  const q = (c) => normAr(c.title + ' ' + c.items.map((i) => (i.title || '') + ' ' + i.t).join(' '));
  return `${topBar('الأذكار')}
    <div class="vlist">${(h < EVENING_FROM ? ['m', 'e'] : ['e', 'm']).map((id) => feat(id, id === 'm' ? 'sun' : 'moon')).join('')}</div>
    <div class="sh"><h2>جميع الأذكار</h2><span class="meta">${others.length} تصنيفاً</span></div>
    <div class="dh-search"><input class="inp" id="dhq" type="search" placeholder="ابحث في الأذكار… (دخول، نوم، سفر)" autocomplete="off"></div>
    <div class="dh-grid" id="dhGrid">${others.map((c) => `<button class="dh-tile" data-act="go" data-href="#/adhkar/${c.id}" data-q="${esc(q(c))}"><span class="ti">${ico(c.ico || 'beads')}</span><b>${esc(c.title)}</b><small>${c.items.length} ${c.items.length === 1 ? 'ذكر' : 'أذكار'}</small></button>`).join('')}</div>
    <div class="empty hidden" id="dhNone"><b>لا نتائج</b>جرّب كلمة أخرى</div>`;
}
function viewAdhkarList(w) {
  const cat = dhCat(w), items = cat.items, st = dhState(w), pct = st.total ? Math.round((100 * st.k) / st.total) : 0;
  const rows = items.map((i, k) => {
    const c = dhCount(w, i.id), done = c >= i.n;
    return `<div class="dh ${done ? 'done' : ''}">
      <div class="dh-h"><span class="num">${k + 1}</span>${i.title ? `<b>${esc(i.title)}</b>` : ''}</div>
      <p class="dh-t">${esc(i.t)}</p>
      <div class="dh-f"><small>${esc(i.src || '')}${i.n > 1 ? ` · ${i.n} مرة` : ''}</small>
        <span class="dh-ctl">${c > 0 && !done ? `<button class="dh-undo" data-act="dh-reset" data-w="${w}" data-id="${i.id}" aria-label="إعادة العدّ">↺</button>` : ''}
        <button class="dh-c${done ? ' on' : ''}${popc('dh:' + w + ':' + i.id)}" data-act="dh" data-w="${w}" data-id="${i.id}" aria-label="عدّ">${done ? ico('check') : `<b>${i.n - c}</b><small>متبقٍ</small>`}</button></span></div></div>`;
  }).join('');
  return `${topBar(cat.title, `${st.k} / ${st.total}`, '#/adhkar')}
    <div class="m-sum"><div class="hs-t" style="flex:1"><b>${st.done ? 'تقبّل الله منك 🤍' : `${st.k} من ${st.total} ذكراً`}</b><small>المس الدائرة بعد كل ذكر</small><div class="bar"><i style="width:${pct}%"></i></div></div>
      <button class="mini-btn" data-act="dh-reset-all" data-w="${w}">تصفير</button></div>
    <div class="dhs">${rows}</div>`;
}

/* ---------- انضباطي (بديل التمارين) ---------- */
let ADD_IND = false;
function viewIndibat() {
  const b = disciplineBreakdown(), strk = indibatStreak(), t = today();
  const cells = Array.from({ length: 28 }, (_, idx) => {
    const d = addDays(t, idx - 27), sc = ((S.discipline && S.discipline.scores) || {})[d] || 0;
    const lv = sc >= b.target ? 'lv3' : sc >= 45 ? 'lv2' : sc > 0 ? 'lv1' : '';
    return `<span class="ind-cell ${lv} ${d === t ? 'today' : ''}" title="${d}: ${sc}%"></span>`;
  }).join('');
  const addBox = ADD_IND
    ? `<div class="card addp"><h3>بند انضباط جديد</h3>
        <input class="inp" id="indText" type="text" maxlength="60" placeholder="مثلاً: قيام الليل أو عدم تأجيل العمل" autocomplete="off">
        <div class="seg" style="margin-top:10px"><button class="on" data-act="ind-add">إضافة</button><button data-act="ind-cancel">إلغاء</button></div></div>`
    : `<div class="addp-wrap"><button class="row-btn addb" data-act="ind-open"><span>＋ إضافة بند انضباط خاص</span></button></div>`;
  const rows = b.items.map((x) => {
    const dn = !!b.dlog[x.id], arm = ARMED === 'ind:' + x.id;
    return `<div class="tk ${dn ? 'done' : ''}"><span class="ti">${ico('shield')}</span>
      <span class="tt"><b>${esc(x.t)}</b><small>${dn ? 'منجز اليوم ✓' : 'المس عند الالتزام'}</small></span>
      <span class="ta"><button class="px ${arm ? 'armed' : ''}" data-act="ind-del" data-id="${x.id}" aria-label="حذف">${arm ? 'حذف؟' : ico('x')}</button>
        <button class="ck${popc('ind:' + x.id)}" data-act="ind-toggle" data-id="${x.id}" aria-label="تمّ">${ico('check')}</button></span></div>`;
  }).join('');
  const allTasks = tasks(), pendTasks = allTasks.filter((x) => !x.done), dnTasks = allTasks.filter((x) => x.done);
  const tChips = (x) => x.chips ? `<span class="chips">${x.chips.map((c) => { const [cls, mk] = CHIP[c.q] || [x.done ? 'skip' : 'todo', x.done ? '—' : '○']; return `<span class="tchip ${cls}">${mk} ${c.l}</span>`; }).join('')}</span>` : '';
  const tAct = (x) => {
    if (x.kind === 'personal') {
      const arm = ARMED === 'p:' + x.pid;
      return `<button class="px ${arm ? 'armed' : ''}" data-act="pdel" data-id="${x.pid}" aria-label="حذف">${arm ? 'حذف؟' : ico('x')}</button><button class="ck${popc('p:' + x.pid)}" data-act="ptoggle" data-id="${x.pid}" aria-label="تمّ">${ico('check')}</button>`;
    }
    if (x.done) return `<span class="ck">${ico('check')}</span>`;
    if (x.kind === 'video') return x.eid ? `<button class="go" data-act="open" data-s="${x.sid}" data-e="${x.eid}">شاهد</button><button class="ck${popc('ep:' + x.sid + ':' + x.eid)}" data-act="toggle" data-s="${x.sid}" data-e="${x.eid}" aria-label="تمّ">${ico('check')}</button>` : `<span class="ck">${ico('check')}</span>`;
    const go = x.kind === 'wird' ? '#/wird' : `#/adhkar/${x.w}`;
    return `<button class="go" data-act="go" data-href="${go}">${x.kind === 'wird' ? 'افتح' : 'اقرأ'}</button><span class="ck">${ico('check')}</span>`;
  };
  const tRow = (x) => `<div class="tk ${x.done ? 'done' : ''}"><span class="ti">${ico(x.ico)}</span>
    <span class="tt"><small>${x.sec}</small><b>${esc(x.title)}</b>${x.sub ? `<span>${esc(x.sub)}</span>` : ''}${tChips(x)}</span>
    <span class="ta">${tAct(x)}</span></div>`;
  const persBox = ADDING
    ? `<div class="card addp"><h3>مهمة شخصية</h3>
        <input class="inp" id="pText" type="text" maxlength="80" placeholder="اكتب المهمة…" value="${esc(ADDTEXT)}" autocomplete="off">
        <div class="seg" style="margin:10px 0"><button class="${ADDKIND === 'once' ? 'on' : ''}" data-act="pkind" data-v="once">مرة واحدة</button><button class="${ADDKIND === 'daily' ? 'on' : ''}" data-act="pkind" data-v="daily">كل يوم</button></div>
        <div class="seg"><button class="on" data-act="padd">إضافة</button><button data-act="padd-cancel">إلغاء</button></div></div>`
    : `<div class="addp-wrap"><button class="row-btn addb" data-act="padd-open"><span>＋ إضافة مهمة شخصية</span></button></div>`;
  return `${topBar('انضباطي والمهام', `${b.pct}%`)}
    <div class="ind-hero">${ring(b.pct, 100)}
      <div class="hs-t"><b>${b.label}</b><small>سلسلة الانضباط: 🔥 <b>${strk}</b> يوم · الهدف: ${b.target}%</small>
      <span class="ind-badge ${b.ok ? 'ok' : ''}">${b.ok ? 'حققت هدف اليوم ✓' : `باقي ${Math.max(0, b.target - b.pct)}% لهدف اليوم`}</span></div></div>
    <div class="sh" id="tasks-sec"><h2>المهام اليومية</h2><span class="meta">${dnTasks.length} / ${allTasks.length}</span></div>
    <div class="m-sum">${ring(dnTasks.length, allTasks.length)}<div class="hs-t"><b>${pendTasks.length ? `باقي ${pendTasks.length} ${pendTasks.length === 1 ? 'مهمة' : 'مهام'}` : 'أنجزت كل المهام اليوم ✨'}</b><small>الأذكار والورد والفيديوهات ومهامك الشخصية</small></div></div>
    ${persBox}
    <div class="sh"><h2>المطلوب اليوم</h2></div>
    ${pendTasks.length ? pendTasks.map(tRow).join('') : `<div class="empty"><div class="ei">${ico('check')}</div><b>لا شيء متبقٍ</b>بارك الله فيك</div>`}
    ${dnTasks.length ? `<div class="sh"><h2>أنجزته اليوم</h2></div>${dnTasks.map(tRow).join('')}` : ''}
    <div class="sh"><h2>انضباطك التلقائي</h2><span class="meta">من إنجازك اليوم</span></div>
    <div class="ind-auto">${b.auto.map((a) => `<button class="ind-pill ${a.done ? 'done' : ''}" data-act="go" data-href="${a.href}"><span>${esc(a.l)}</span><span>${a.done ? '✓' : '○'}</span></button>`).join('')}</div>
    <div class="sh"><h2>بنود الانضباط اليومية</h2><span class="meta">${b.indDone} / ${b.items.length}</span></div>
    ${addBox}
    <div style="margin-top:8px">${rows || '<div class="empty">أضف بنود انضباطك اليومية</div>'}</div>
    <div class="sh"><h2>سجل آخر 28 يوماً</h2><span class="meta">الهدف ${b.target}%</span></div>
    <div class="ind-grid">${cells}</div>`;
}

/* ---------- إحصائياتي الشاملة (الأذكار + الفيديوهات + الانضباط + وِرْدي) ---------- */
function viewStats() {
  const t = today(), ad = S.adhkar || {}, days = Object.keys(ad).sort();
  let dhToday = 0, dhTotal = 0, mornDays = 0, eveDays = 0;
  const catHits = {};
  for (const d of days) {
    const rec = ad[d] || {};
    for (const [cid, mp] of Object.entries(rec)) {
      const sum = Object.values(mp || {}).reduce((a, b) => a + b, 0);
      dhTotal += sum;
      if (d === t) dhToday += sum;
      if (sum > 0) catHits[cid] = (catHits[cid] || 0) + sum;
    }
    if (dhState('m', d).done) mornDays++;
    if (dhState('e', d).done) eveDays++;
  }
  const topCats = Object.entries(catHits).sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([cid, n]) => { const c = dhCat(cid); return c ? `<div class="set-row"><span class="sr-t"><b>${esc(c.title)}</b><small>${n} تسبيحة/ذكر مسجّل</small></span></div>` : ''; }).join('');

  const b = disciplineBreakdown(), strk = indibatStreak();
  const sc = (S.discipline && S.discipline.scores) || {};
  const last7 = Array.from({ length: 7 }, (_, i) => sc[addDays(t, -i)]).filter((v) => v != null);
  const avg7 = last7.length ? Math.round(last7.reduce((a, x) => a + x, 0) / last7.length) : b.pct;

  const srvs = allSeries();
  const epTot = srvs.reduce((a, s) => a + s.eps.length, 0);
  const epDone = srvs.reduce((a, s) => a + stats(s).n, 0);
  const epToday = srvs.reduce((a, s) => a + stats(s).doneToday, 0);
  const archN = (S.personal || []).filter(isArchived).length;
  const wst = readWirdi();
  const wSegs = wst ? (wst.segments || []).length : 0;
  const wMin = wst ? Math.round(((wst.time || {})[t] || 0) / 60) : 0;

  return `${topBar('إحصائياتي', 'رحلتي', '#/home')}
    <div class="st-grid">
      <div class="st-box"><small>أذكار اليوم</small><b>${dhToday}</b><span>إجمالي المسجّل: ${dhTotal} ذكراً</span></div>
      <div class="st-box"><small>مواظبة الصباح/المساء</small><b>${mornDays} / ${eveDays}</b><span>أيام الإتمام (آخر 35 يوماً)</span></div>
      <div class="st-box"><small>متوسط انضباط الأسبوع</small><b>${avg7}%</b><span>سلسلة الانضباط: 🔥 ${strk} يوم</span></div>
      <div class="st-box"><small>الحلقات المنجزة</small><b>${epDone} / ${epTot}</b><span>اليوم: ${epToday} · الأرشيف: ${archN}</span></div>
    </div>
    ${topCats ? `<div class="card" style="margin-top:14px"><h3>أكثر الأذكار مواظبة</h3>${topCats}</div>` : ''}
    <div class="card"><h3>السلاسل</h3>${srvs.map((s) => { const x = stats(s); return `<div class="set-row"><span class="sr-t"><b>${esc(s.title)}</b><small>${x.n} من ${x.total} · ${x.pct}%</small></span></div>`; }).join('')}</div>
    <div class="card"><h3>وِرْدي (القرآن)</h3>
      <p>${wst ? `محفوظ مسجّل: ${wSegs} مقطعاً · وقت التركيز اليوم: ${wMin} دقيقة.` : 'لم تبدأ خطة في وِرْدي بعد.'}</p>
      <button class="row-btn" data-act="go" data-href="#/wird"><span>فتح وِرْدي (تفاصيل الحفظ داخل التطبيق)</span>${ico('back')}</button>
    </div>`;
}

function viewArchive() {
  const list = (S.personal || []).filter(isArchived).sort((x, y) => lastDone(y).localeCompare(lastDone(x)));
  const fmt = (d) => new Intl.DateTimeFormat('ar-LY-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(d + 'T12:00:00'));
  const rows = list.map((p) => { const arm = ARMED === 'pa:' + p.id;
    return `<div class="tk done arch"><span class="ti">${ico('check')}</span><span class="tt"><small>أُنجزت ${fmt(lastDone(p))}</small><b>${esc(p.t)}</b></span>
      <span class="ta"><button class="mini-btn" data-act="arch-restore" data-id="${p.id}">استعادة</button><button class="px ${arm ? 'armed' : ''}" data-act="arch-del" data-id="${p.id}" aria-label="حذف">${arm ? 'حذف؟' : ico('x')}</button></span></div>`; }).join('');
  return `${topBar('الأرشيف', `${list.length} مهمة`, '#/settings')}
    ${list.length
      ? `<div class="sh"><h2>مهام منجزة</h2></div>${rows}<div class="addp-wrap"><button class="row-btn danger ${ARMED === 'pa:all' ? 'armed' : ''}" data-act="arch-clear"><span>${ARMED === 'pa:all' ? 'اضغط مرة ثانية — سيُحذف الأرشيف كله' : 'مسح الأرشيف'}</span></button></div>`
      : `<div class="empty"><div class="ei">${ico('check')}</div><b>الأرشيف فارغ</b>المهام الشخصية المنجزة تنتقل إلى هنا في اليوم التالي.</div>`}`;
}
function addPersonal() {
  const v = (($('#pText') && $('#pText').value) || '').trim();
  if (!v) { if ($('#pText')) $('#pText').focus(); return toast('اكتب نص المهمة'); }
  S.personal.push({ id: uid(), t: v.slice(0, 80), daily: ADDKIND === 'daily', created: today(), log: {} });
  save(); ADDING = false; ADDTEXT = ''; toast('أُضيفت المهمة'); route();
}

let ARMED = null, JUST = null;
const popc = (k) => (JUST === k ? ' pop' : '');
function viewSettings() {
  const dark = theme() === 'dark', archN = (S.personal || []).filter(isArchived).length;
  const srvs = allSeries();
  const total = srvs.reduce((a, s) => a + s.eps.length, 0), done = srvs.reduce((a, s) => a + stats(s).n, 0);
  const tgt = (S.discipline && S.discipline.targetPct) || 75;
  const u = authUser();
  const sRow = (s) => { const st = stats(s); const arm = ARMED === s.id;
    return `<div class="set-row"><span class="sr-t"><b>${esc(s.title)}</b><small>${st.n} من ${st.total} · ${st.pct}%</small></span>
      <button class="mini-btn danger ${arm ? 'armed' : ''}" data-act="reset-series" data-s="${s.id}">${arm ? 'تأكيد التصفير' : 'تصفير'}</button></div>`; };
  const acctName = window.WirdiCloud && WirdiCloud.account(), lastSync = window.WirdiCloud && WirdiCloud.last();
  const authCard = acctName
    ? `<div class="card"><h3>👤 حسابي (متصل ✓)</h3>
        <p>الاسم: <b>${esc(acctName)}</b><br>بياناتك تتزامن تلقائياً مع أي جهاز تدخل منه بنفس الاسم والرمز.${lastSync && lastSync.at ? `<br><small>آخر مزامنة: ${new Date(lastSync.at).toLocaleString('ar-LY-u-nu-latn')}</small>` : ''}</p>
        <div class="seg"><button class="on" data-act="acct-sync">🔄 مزامنة الآن</button><button data-act="acct-out">خروج من الحساب</button></div></div>`
    : `<div class="card"><h3>👤 حسابي</h3>
        <p>اكتب اسمك ورمزاً من 4 أرقام. أول مرة يُنشأ حسابك، وعلى أي جهاز آخر نفس الاسم والرمز يُظهر بياناتك نفسها.</p>
        <input class="inp" id="acctName" type="text" placeholder="اسمك (مثلاً: عبد الرحيم)" autocomplete="name" style="margin-bottom:8px">
        <input class="inp" id="acctPin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" placeholder="الرمز (4 أرقام)" dir="ltr" style="margin-bottom:10px">
        <div class="seg"><button class="on" data-act="acct-go">دخول / إنشاء حساب</button></div></div>`;
  return `${topBar('الإعدادات الشاملة')}
    ${authCard}
    <div class="card"><h3>الإحصائيات والأرشيف</h3>
      <button class="row-btn" data-act="go" data-href="#/stats"><span>📊 إحصائياتي الشاملة<small>الأذكار · الانضباط · الفيديوهات · ملخص وِرْدي</small></span>${ico('back')}</button>
      <button class="row-btn" style="margin-top:8px" data-act="go" data-href="#/archive"><span>📦 أرشيف المهام المنجزة<small>${archN ? `${archN} مهمة منجزة` : 'فارغ'}</small></span>${ico('back')}</button></div>
    <div class="card"><h3>المظهر والتجربة</h3>
      <div class="seg"><button class="${dark ? '' : 'on'}" data-act="theme-set" data-v="light">☀️ نهاري</button><button class="${dark ? 'on' : ''}" data-act="theme-set" data-v="dark">🌙 ليلي</button></div>
      <div class="set-row" style="margin-top:10px"><span class="sr-t"><b>شاشة البداية السريعة</b><small>إظهار شعار رحلتي عند الفتح</small></span>
        <button class="mini-btn ${!S.noSplash ? 'on' : ''}" data-act="toggle-splash">${!S.noSplash ? 'مفعّلة ✓' : 'معطّلة'}</button></div></div>
    <div class="card"><h3>إعدادات انضباطي</h3>
      <p>الحدّ الأدنى لاعتبار اليوم «منضبطاً»: <b id="indTgtV">${tgt}%</b></p>
      <input class="range-inp" id="indTgt" type="range" min="50" max="95" step="5" value="${tgt}">
      <button class="row-btn" style="margin-top:10px" data-act="go" data-href="#/indibat"><span>إدارة بنود الانضباط والمهام الشخصية<small>${((S.discipline && S.discipline.items) || []).length} بنود انضباط</small></span>${ico('back')}</button></div>
    <div class="card"><h3>وِرْدي (القرآن)</h3>
      <button class="row-btn" data-act="go" data-href="#/settings/wird"><span>إعدادات وِرْدي<small>الحفظ · المراجعة · الصوت والمصحف · المزامنة السحابية</small></span>${ico('back')}</button>
      <button class="row-btn" style="margin-top:8px" data-act="go" data-href="#/settings/wird-review"><span>🧭 إعدادات المراجعة (الصاعدة والنازلة)<small>تعديل عدد الأسطر، السور، التفعيل، ونظام المراجعة الذكي</small></span>${ico('back')}</button></div>
    <div class="card"><h3>🎬 إضافة فيديو أو سلسلة خاصة</h3>
      <p>أضف رابط فيديو يوتيوب لتظهر لك سلسلة خاصة في قسم الفيديوهات والمهم.</p>
      <input class="inp" id="cvUrl" type="url" placeholder="رابط يوتيوب (youtube.com/watch?v=... أو youtu.be/...)" dir="ltr" style="margin-bottom:8px">
      <input class="inp" id="cvTitle" type="text" placeholder="عنوان الفيديو" maxlength="80" style="margin-bottom:8px">
      <input class="inp" id="cvGroup" type="text" placeholder="اسم السلسلة (افتراضي: فيديوهاتي الخاصة)" maxlength="50" style="margin-bottom:10px">
      <button class="row-btn addb" data-act="cv-add"><span>＋ إضافة الفيديو لقائمة السلاسل</span></button></div>
    <div class="card"><h3>الأذكار والفيديوهات</h3>
      <div class="set-row"><span class="sr-t"><b>أذكار اليوم</b><small>تصفير عدّادات اليوم فقط</small></span>
        <button class="mini-btn danger ${ARMED === 'dh-day' ? 'armed' : ''}" data-act="reset-dh-day">${ARMED === 'dh-day' ? 'تأكيد التصفير' : 'تصفير اليوم'}</button></div>
      ${srvs.map(sRow).join('')}</div>
    <div class="card"><h3>النسخ الاحتياطي والبيانات</h3>
      <p>${done} حلقة منجزة من ${total} · البيانات محفوظة على جهازك ومزامنة عند تسجيل الدخول.</p>
      <div class="seg" style="margin-bottom:10px"><button data-act="hub-export">⬇️ تصدير نسخة</button><button data-act="hub-import">⬆️ استيراد نسخة</button></div>
      <input type="file" id="hubImportFile" accept="application/json" class="hidden">
      <button class="row-btn danger ${ARMED === 'all' ? 'armed' : ''}" data-act="reset-all"><span>${ARMED === 'all' ? 'اضغط مرة ثانية للتأكيد — سيُمسح تقدّم الفيديوهات والأذكار والانضباط' : 'تصفير تقدّم الفيديوهات والأذكار والانضباط'}</span></button></div>`;
}

/* ---------- إطار وِرْدي الدائم (تجنّب إعادة التحميل والبطء) ---------- */
let frameObs = null;
function syncWirdFrame(mode) {
  const host = $('#wirdHost'), f = $('#wframe');
  if (!host || !f) return;
  if (!mode) { host.classList.add('hidden'); return; }
  const src = mode === 'plan' ? WIRD_SETTINGS_FRAME : mode === 'review' ? WIRD_REVIEW_FRAME : WIRD_FRAME;
  host.classList.toggle('has-top', mode === 'plan' || mode === 'review');
  host.classList.remove('hidden');
  if (f.dataset.src !== src) { f.dataset.src = src; f.src = src; }
}
function watchFrame() {
  const f = $('#wframe'); if (!f || f.dataset.watched) return;
  f.dataset.watched = '1';
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'wirdi-go-wird') {
      try { window.WirdiCloud?.pushNow?.(); } catch (err) { /* */ }
      location.hash = '#/wird';
    }
  });
  const apply = () => { try { const b = f.contentDocument.body; document.body.classList.toggle('immersive', b.classList.contains('focus-open')); } catch (e) { /* */ } };
  f.addEventListener('load', () => {
    apply();
    try { if (frameObs) frameObs.disconnect(); frameObs = new MutationObserver(apply); frameObs.observe(f.contentDocument.body, { attributes: true, attributeFilter: ['class'] }); } catch (e) { /* */ }
  });
}

/* ---------- التوجيه ---------- */
function route() {
  const [, a, b] = (location.hash || '#/home').split('/');
  const app = $('#app');
  document.body.classList.remove('immersive');
  const y = window.scrollY, same = app.dataset.r === (a || 'home') + '/' + (b || '');
  let html = '', nav = 'home', frameMode = null;
  if (a === 'videos') { html = viewVideos(); nav = 'videos'; }
  else if (a === 's') { html = viewSeries(b); nav = 'videos'; }
  else if (a === 'muhim' || a === 'indibat') { html = viewIndibat(); nav = 'indibat'; }
  else if (a === 'adhkar') { html = b && dhCat(b) ? viewAdhkarList(b) : viewAdhkar(); nav = 'home'; }
  else if (a === 'stats') { html = viewStats(); nav = 'settings'; }
  else if (a === 'archive') { html = viewArchive(); nav = 'settings'; }
  else if (a === 'wird') { frameMode = 'wird'; nav = 'wird'; }
  else if (a === 'settings') {
    if (b === 'wird') { html = topBar('إعدادات الورد', '', '#/settings'); frameMode = 'plan'; }
    else if (b === 'wird-review') { html = topBar('إعدادات المراجعة', '', '#/settings'); frameMode = 'review'; }
    else html = viewSettings();
    nav = 'settings';
  }
  else html = viewHome();

  document.body.dataset.page = frameMode ? 'framed' : '';
  app.innerHTML = html; JUST = null; app.dataset.r = (a || 'home') + '/' + (b || ''); app.classList.toggle('enter', !same && !frameMode);
  syncWirdFrame(frameMode);
  drawNav(nav); watchFrame();
  if (same) window.scrollTo(0, y);
  else if (a === 's') setTimeout(() => $('#today-ep')?.scrollIntoView({ block: 'center' }), 60);
  else window.scrollTo(0, 0);
}
function drawNav(active) {
  const p = pendingCount();
  const it = [['home', 'الرئيسية', 'home', '#/home'], ['wird', 'وِردي', 'book', '#/wird'], ['videos', 'الفيديوهات', 'play', '#/videos'],
    ['indibat', 'انضباطي', 'shield', '#/indibat'], ['settings', 'الإعدادات', 'gear', '#/settings']];
  $('#bnav').innerHTML = it.map(([k, l, i, h]) => `<button class="${active === k ? 'on' : ''}" data-act="go" data-href="${h}">${ico(i)}<span>${l}</span>${k === 'indibat' && p ? `<span class="bd">${p}</span>` : ''}</button>`).join('');
}

/* ---------- أفعال ---------- */
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 1800); }
function openEp(sid, eid) {
  const s = series(sid); if (!s) return;
  sessionStorage.setItem('hub.pending', JSON.stringify({ sid, eid }));
  window.open(ytUrl(s, eid), '_blank', 'noopener');
}
function showConfirm() {
  let p = null; try { p = JSON.parse(sessionStorage.getItem('hub.pending') || 'null'); } catch (e) { /* */ }
  const box = $('#confirm');
  if (!p) return box.classList.add('hidden');
  const s = series(p.sid), e = s && s.eps.find((x) => x.id === p.eid);
  if (!e || isDone(p.sid, p.eid)) { sessionStorage.removeItem('hub.pending'); return box.classList.add('hidden'); }
  $('#cfTitle').textContent = e.t; box.classList.remove('hidden');
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { showConfirm(); if (document.body.dataset.page !== 'framed') route(); } });
$('#cfYes').onclick = () => { const p = JSON.parse(sessionStorage.getItem('hub.pending') || 'null'); if (p && !isDone(p.sid, p.eid)) { toggle(p.sid, p.eid); toast('✓ سُجّل — بارك الله فيك'); } sessionStorage.removeItem('hub.pending'); $('#confirm').classList.add('hidden'); route(); };
$('#cfNo').onclick = () => { sessionStorage.removeItem('hub.pending'); $('#confirm').classList.add('hidden'); };

function arm(key) { ARMED = key; setTimeout(() => { if (ARMED === key) { ARMED = null; if (['#/settings', '#/muhim', '#/archive', '#/indibat'].includes(location.hash)) route(); } }, 4000); route(); }
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act;
  if (a === 'go') { const h = el.dataset.href; if (h) location.hash = h; }
  else if (a === 'open') openEp(el.dataset.s, el.dataset.e);
  else if (a === 'toggle') { const was = isDone(el.dataset.s, el.dataset.e); toggle(el.dataset.s, el.dataset.e); toast(was ? 'أُلغي' : '✓ تمّ'); if (!was) JUST = 'ep:' + el.dataset.s + ':' + el.dataset.e; route(); }
  else if (a === 'filter') { FILTER = el.dataset.f; route(); }
  else if (a === 'arch-restore') { const p = S.personal.find((x) => x.id === el.dataset.id); if (p) { p.log = {}; save(); toast('أُعيدت إلى المهم'); route(); } }
  else if (a === 'arch-del') {
    const key = 'pa:' + el.dataset.id; if (ARMED !== key) return arm(key);
    ARMED = null; S.personal = S.personal.filter((x) => x.id !== el.dataset.id); save(); toast('حُذفت'); route();
  }
  else if (a === 'arch-clear') {
    if (ARMED !== 'pa:all') return arm('pa:all');
    ARMED = null; S.personal = S.personal.filter((p) => !isArchived(p)); save(); toast('مُسح الأرشيف'); route();
  }
  else if (a === 'dh') {
    const w = el.dataset.w, id = el.dataset.id, it = dhItems(w).find((i) => i.id === id);
    if (!it) return;
    const day = S.adhkar[today()] || (S.adhkar[today()] = {}), m = day[w] || (day[w] = {}), c = m[id] || 0;
    if (c < it.n) { m[id] = c + 1; JUST = 'dh:' + w + ':' + id; save(); if (navigator.vibrate) navigator.vibrate(8); route(); }
  }
  else if (a === 'dh-reset') { const day = S.adhkar[today()]; if (day && day[el.dataset.w]) { delete day[el.dataset.w][el.dataset.id]; save(); route(); } }
  else if (a === 'dh-reset-all') { const day = S.adhkar[today()]; if (day) { delete day[el.dataset.w]; save(); toast('تمّ التصفير'); route(); } }
  else if (a === 'reset-dh-day') {
    if (ARMED !== 'dh-day') return arm('dh-day');
    ARMED = null; delete S.adhkar[today()]; save(); toast('تم تصفير أذكار اليوم'); route();
  }
  else if (a === 'padd-open') { ADDING = true; ADDTEXT = ''; route(); setTimeout(() => { const i = $('#pText'); if (i) i.focus(); }, 50); }
  else if (a === 'padd-cancel') { ADDING = false; route(); }
  else if (a === 'pkind') { ADDTEXT = ($('#pText') && $('#pText').value) || ''; ADDKIND = el.dataset.v; route(); setTimeout(() => { const i = $('#pText'); if (i) i.focus(); }, 50); }
  else if (a === 'padd') addPersonal();
  else if (a === 'ptoggle') { const p = S.personal.find((x) => x.id === el.dataset.id); if (p) { p.log = p.log || {}; const d = today(); if (p.log[d]) delete p.log[d]; else { p.log[d] = true; JUST = 'p:' + p.id; } save(); route(); } }
  else if (a === 'pdel') {
    const key = 'p:' + el.dataset.id; if (ARMED !== key) return arm(key);
    ARMED = null; S.personal = S.personal.filter((x) => x.id !== el.dataset.id); save(); toast('حُذفت المهمة'); route();
  }
  else if (a === 'ind-open') { ADD_IND = true; route(); setTimeout(() => $('#indText')?.focus(), 50); }
  else if (a === 'ind-cancel') { ADD_IND = false; route(); }
  else if (a === 'ind-add') {
    const v = (($('#indText') && $('#indText').value) || '').trim();
    if (!v) { $('#indText')?.focus(); return toast('اكتب اسم البند'); }
    S.discipline.items.push({ id: uid(), t: v.slice(0, 60) }); ADD_IND = false; save(); toast('أُضيف البند ✓'); route();
  }
  else if (a === 'ind-toggle') {
    const d = today(), lg = S.discipline.log[d] || (S.discipline.log[d] = {}), id = el.dataset.id;
    if (lg[id]) delete lg[id]; else { lg[id] = true; JUST = 'ind:' + id; }
    save(); route();
  }
  else if (a === 'ind-del') {
    const key = 'ind:' + el.dataset.id; if (ARMED !== key) return arm(key);
    ARMED = null; S.discipline.items = S.discipline.items.filter((x) => x.id !== el.dataset.id); save(); toast('حُذف البند'); route();
  }
  else if (a === 'toggle-splash') { S.noSplash = !S.noSplash; save(); toast(S.noSplash ? 'تم تعطيل شاشة البداية' : 'تم تفعيل شاشة البداية'); route(); }
  else if (a === 'cv-add') {
    const raw = ($('#cvUrl')?.value || '').trim(), title = ($('#cvTitle')?.value || '').trim(), grp = ($('#cvGroup')?.value || '').trim() || 'فيديوهاتي الخاصة';
    const m = raw.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([A-Za-z0-9_-]{11})/) || (/^[A-Za-z0-9_-]{11}$/.test(raw) ? [null, raw] : null);
    if (!m) return toast('أدخل رابط فيديو يوتيوب صحيح');
    if (!title) return toast('اكتب عنوان الفيديو');
    S.customSeries ||= [];
    let cs = S.customSeries.find((x) => x.title === grp);
    if (!cs) { cs = { id: 'c_' + uid(), title: grp, channel: 'مضاف يدوياً', group: 'فيديوهاتي', icon: 'play', eps: [] }; S.customSeries.push(cs); }
    cs.eps.push({ id: m[1], t: title });
    save(); toast('أُضيف الفيديو بنجاح ✓'); route();
  }
  else if (a === 'acct-go') {
    const nm = ($('#acctName')?.value || '').trim(), pn = ($('#acctPin')?.value || '').trim();
    if (nm.length < 2) return toast('اكتب اسمك');
    if (!/^\d{4,8}$/.test(pn)) return toast('الرمز أرقام فقط (4 أرقام)');
    if (!window.WirdiCloud) return toast('المزامنة غير متاحة');
    el.disabled = true; el.textContent = '… لحظة';
    (async () => {
      let r = await WirdiCloud.login(nm, pn);
      if (r === 'none') r = await WirdiCloud.register(nm, pn);
      const M = { ok: 'تم الدخول ✓ بياناتك تتزامن الآن', created: 'تم إنشاء حسابك ✓ وحُفظت بياناتك في السحابة', bad: 'الرمز غير صحيح لهذا الاسم', taken: 'هذا الاسم مستخدم برمز آخر',
        locked: 'محاولات كثيرة — جرّب بعد 15 دقيقة', offline: 'لا يوجد اتصال بالإنترنت', invalid: 'تحقق من الاسم والرمز', nocrypto: 'هذا المتصفح لا يدعم التشفير المطلوب' };
      toast(M[r] || ('تعذّر: ' + r)); route();
    })();
  }
  else if (a === 'acct-sync') {
    if (!window.WirdiCloud) return;
    WirdiCloud.sync().then((r) => { const j = (r || []).join(); toast(/error|noauth/.test(j) ? 'تعذّرت المزامنة الآن' : 'تمت المزامنة ✓'); route(); }).catch(() => toast('تعذّرت المزامنة الآن'));
  }
  else if (a === 'acct-out') { if (window.WirdiCloud) WirdiCloud.logout(); toast('خرجت من الحساب — بياناتك باقية على هذا الجهاز'); route(); }
  else if (a === 'supa-in' || a === 'supa-up') {
    const em = ($('#hubEmail')?.value || '').trim(), pw = $('#hubPass')?.value || '';
    if (!em || pw.length < 6) return toast('أدخل الإيميل وكلمة مرور (6 أحرف فأكثر)');
    (async () => {
      try {
        const res = await supaAuth(a === 'supa-in' ? 'token?grant_type=password' : 'signup', { email: em, password: pw });
        if (a === 'supa-up' && !res.access_token) return toast('تم إنشاء الحساب — فعّل رابط التأكيد في بريدك ثم ادخل');
        await syncAllNow('pull'); toast('تم تسجيل الدخول والمزامنة ✓'); route();
      } catch (e) { toast(e.message); }
    })();
  }
  else if (a === 'supa-push') {
    syncAllNow('push').then(() => toast('تم حفظ كل بياناتك في السحابة ✓')).catch(() => toast('تعذّر الرفع الآن'));
  }
  else if (a === 'supa-pull') {
    syncAllNow('pull').then((ok) => { toast(ok ? 'تم استرجاع بياناتك من السحابة ✓' : 'لا توجد بيانات محفوظة بعد'); route(); }).catch(() => toast('تعذّر الاسترجاع'));
  }
  else if (a === 'supa-out') { writeAuth(null); toast('تم تسجيل الخروج'); route(); }
  else if (a === 'hub-export') {
    const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob);
    link.download = `rehlaty-backup-${today()}.json`; link.click(); toast('تم تنزيل النسخة الاحتياطية');
  }
  else if (a === 'hub-import') $('#hubImportFile')?.click();
  else if (a === 'theme') { setTheme(theme() === 'dark' ? 'light' : 'dark'); route(); }
  else if (a === 'theme-set') { setTheme(el.dataset.v); route(); }
  else if (a === 'reset-series') {
    const id = el.dataset.s; if (ARMED !== id) return arm(id);
    ARMED = null; delete S.done[id]; save(); toast('تمّ التصفير'); route();
  }
  else if (a === 'reset-all') {
    if (ARMED !== 'all') return arm('all');
    ARMED = null; S = Object.assign(blank(), { personal: S.personal, noSplash: S.noSplash }); save(); sessionStorage.removeItem('hub.pending'); toast('تمّ التصفير'); route();
  }
});
window.addEventListener('hashchange', route);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target?.id === 'pText') addPersonal();
  if (e.key === 'Enter' && e.target?.id === 'indText') document.querySelector('[data-act=ind-add]')?.click();
});
document.addEventListener('input', (e) => {
  if (!e.target) return;
  if (e.target.id === 'indTgt') {
    const v = +e.target.value; S.discipline.targetPct = v;
    const lbl = $('#indTgtV'); if (lbl) lbl.textContent = v + '%';
    save(); return;
  }
  if (e.target.id !== 'dhq') return;
  const v = normAr(e.target.value); let n = 0;
  $$('#dhGrid .dh-tile').forEach((t) => { const ok = !v || t.dataset.q.includes(v); t.classList.toggle('hidden', !ok); if (ok) n++; });
  const none = $('#dhNone'); if (none) none.classList.toggle('hidden', n > 0);
});
document.addEventListener('change', (e) => {
  if (e.target?.id !== 'hubImportFile') return;
  const f = e.target.files?.[0]; if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const j = JSON.parse(rd.result);
      S = Object.assign(blank(), j); save(); toast('تم استيراد النسخة بنجاح ✓'); route();
    } catch (err) { toast('ملف غير صالح'); }
  };
  rd.readAsText(f);
});

/* ---------- الإقلاع ---------- */
Promise.all([fetch('data/series.json').then((r) => r.json()), fetch('data/adhkar.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)])
  .then(([sr, ad]) => {
    DATA = { series: sr.series, adhkar: ad || { cats: [] } };
    route(); showConfirm();
    // تهيئة إطار وِرْدي بالخلفية بعد الاستقرار حتى يفتح فوراً بلا ثقل
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 2200));
    idle(() => {
      const f = $('#wframe');
      if (f && !f.dataset.src) { f.dataset.src = WIRD_FRAME; f.src = WIRD_FRAME; watchFrame(); }
    });
  })
  .catch(() => { $('#app').innerHTML = '<div class="empty" style="margin-top:80px"><b>تعذّر تحميل البيانات</b>أعد فتح الصفحة.</div>'; });

/* شاشة بداية قصيرة بالشعار: مرة لكل جلسة، وتُلغى عند التعطيل أو تقليل الحركة */
(function splash() {
  const sp = $('#splash'); if (!sp) return;
  if (S.noSplash || sessionStorage.getItem('hub.sp') || matchMedia('(prefers-reduced-motion:reduce)').matches) return sp.remove();
  sessionStorage.setItem('hub.sp', '1');
  setTimeout(() => sp.classList.add('out'), 950); setTimeout(() => sp.remove(), 1400);
})();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
