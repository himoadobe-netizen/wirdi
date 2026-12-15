import * as M from './mushaf.js';
import * as SRS from './srs.js';
import * as Sync from './sync.js';
import { load, save, clear, defaults, today, addDays, parse, diffDays } from './store.js';
import { Player, READERS } from './audio.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const fmtG = new Intl.DateTimeFormat('ar-LY-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtS = new Intl.DateTimeFormat('ar-LY-u-nu-latn', { weekday: 'short', day: 'numeric', month: 'short' });
let fmtH;
try { fmtH = new Intl.DateTimeFormat('ar-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { fmtH = null; }

const TABS = ['near', 'new', 'asc', 'desc', 'far'];
const KIND = {
  near: { t: 'تسميع الأمس', short: 'تسميع الأمس', ico: '◉', cls: 'ico-near' },
  new: { t: 'الحفظ الجديد', short: 'الجديد', ico: '✦', cls: 'ico-new' },
  asc: { t: 'مراجعة صاعدة', short: 'صاعدة ↑', ico: '↑', cls: 'ico-far' },
  desc: { t: 'مراجعة نازلة', short: 'نازلة ↓', ico: '↓', cls: 'ico-desc' },
  far: { t: 'المراجعة البعيدة', short: 'البعيدة', ico: '◈', cls: 'ico-far2' },
};

let st;                       // الحالة
let player;
let ahead = false;            // متابعة مبكرة لورد الغد
let curTab = null;            // near | new | asc | desc | far
let tasmee = false;
let unlockNew = false;        // فتح الحفظ الجديد دون تسميع الأمس
let lastTab = 'wird';
let current = null;           // المقطع المعروض الآن (لوضع التركيز)

/* ======================= أدوات ======================= */
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2400);
}
function confetti() {
  const box = document.createElement('div'); box.className = 'confetti';
  const colors = ['#e5c17a', '#35d0ba', '#4ade80', '#b9a8ff', '#ffd2a1'];
  for (let i = 0; i < 46; i++) {
    const c = document.createElement('i');
    c.style.left = Math.random() * 100 + '%';
    c.style.background = colors[i % colors.length];
    c.style.animationDelay = Math.random() * 0.4 + 's';
    c.style.animationDuration = 1.2 + Math.random() * 0.9 + 's';
    box.appendChild(c);
  }
  document.body.appendChild(box); setTimeout(() => box.remove(), 2600);
}
const persist = () => { save(st); Sync.schedulePush(st); };
const T = () => today();
const viewDate = () => (ahead ? addDays(T(), 1) : T());
const dayLog = (d) => (st.log[d] ||= { rated: {} });
const segKey = (x) => `${x.s}:${x.a0}-${x.a1}`;
const segLines = (seg) => seg.lines || M.range(seg.from, seg.to).filter(M.isText);
const sName = (n) => M.surah(n).name;
const keyLabel = (k) => { const [s, r] = k.split(':'); const [a0, a1] = r.split('-').map(Number); return `${sName(+s)} ${a0 === a1 ? a0 : a0 + '–' + a1}`; };
const mins = (sec) => Math.round((sec || 0) / 60);
const dur = (sec) => {
  sec = Math.round(sec || 0);
  if (sec < 60) return sec + ' ث';
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  return h ? `${h} س ${m} د` : `${m} د`;
};
const surahOpts = (v) => M.surahs().map((x) => `<option value="${x.n}" ${x.n === v ? 'selected' : ''}>${x.n}. ${x.name}</option>`).join('');

function streak() {
  let d = st.log[T()]?.done ? T() : addDays(T(), -1), n = 0, g = 0;
  for (;;) {
    if (st.log[d]?.done) n++;
    else if (!st.graced?.[d] || ++g > 60) break;     // يوم فائت رُحّل ورده: لا يُحتسب ولا يكسر السلسلة
    d = addDays(d, -1);
  }
  return n;
}
function weekStart(d) { const dt = parse(d); return addDays(d, -((dt.getDay() + 1) % 7)); } // السبت

/* ======================= العرض التجريبي ======================= */
function seedDemo() {
  const t = T();
  st = defaults(); st.demo = true; st.setupDone = true;
  // حفظ متتابع في الروم: 6 أيام × 3 أسطر (بلوك مكتمل من 4 وحدات + وحدتان في البلوك الجاري)
  let c = { s: 30, a: 1 };
  const segs = [];
  for (let d = -6; d <= -1; d++) {
    const w = M.buildWird(c, 3);
    segs.push(SRS.newSegment(st, w, addDays(t, d), d === -4 ? 'weak' : 'good'));
    c = M.nextCursor(w, false);
  }
  st.cursor = c;
  // مسارا المراجعة: وحدات سابقة لبلوكات التأكيد التراكمي (صاعدة 6 وحدات، نازلة 5)
  st.thist = { asc: [], desc: [] };
  for (const [k, n] of [['asc', 6], ['desc', 5]]) {
    const tr = st.settings.tracks[k];
    let p = null;
    for (let i = 0; i < n; i++) { const ch = M.trackChunk(tr, p, tr.lines); st.thist[k].push({ s: ch.w.s, a0: ch.w.a0, a1: ch.w.a1, n: ch.w.lines.length }); p = ch.next; }
    st.tpos[k] = p;
  }
  segs.forEach((sg, i) => {
    const d = addDays(t, i - 6), prev = segs[i - 1];
    st.log[d] = { done: true, seg: sg.id, q: sg.lastQ, rated: { ...(prev ? { near: 'good' } : {}), asc: 'good', desc: i === 3 ? 'weak' : 'good' } };
    if (prev) st.ratings.push({ date: d, kind: 'near', q: 'good', s: prev.s, a0: prev.a0, a1: prev.a1 });
  });
  const [ya, ah, r1, r2] = segs.slice(2);
  // وقت الحفظ والتكرارات (توضيحية)
  [1260, 900, 1680, 600, 1440, 1980].forEach((sec, i) => { st.time[addDays(t, i - 6)] = sec; });
  st.time[addDays(t, -9)] = 720; st.time[addDays(t, -12)] = 2400; st.time[addDays(t, -15)] = 1100;
  [14, 9, 21, 6, 17, 25].forEach((n, i) => { st.repsDay[addDays(t, i - 6)] = n; });
  st.reps = { [segKey(ya)]: 18, [segKey(ah)]: 31, [segKey(r1)]: 22, [segKey(r2)]: 25, '39:1-7': 6, '42:1-5': 9 };
  st.bestStreak = 6; st.since = addDays(t, -6);
  persist();
}

/* ======================= عرض المصحف ======================= */
const view = (item) => (item.lines && 'cutEnd' in item ? item : M.buildRange(item.s, item.a0, item.a1));

/* ---- v24: المصحف من صور الأوقاف نفسها (صفحات كاملة بلا أي تغيير) — أسطر خارج ورد اليوم مظلّلة ---- */
function pageLines(p, night, isIn, cuts = {}, only = false) {
  let h = '';
  for (let l = 1; l <= M.LPP; l++) {
    const i = M.idx(p, l), r = M.line(i);
    if (only && !(r && r[0] && isIn(i))) continue;          // «باقي الصفحة» مطفأ: أسطر الورد فقط
    if (!r || !r[0]) { h += '<div class="lnw empty-ln"></div>'; continue; }
    const inw = isIn(i), c = cuts[i] || '';
    h += `<div class="lnw ${inw ? 'in' : 'out'}" data-i="${i}"><img class="ln ${inw && r[0] === 3 ? 't' : ''} ${night && r[0] === 1 ? 'dk' : ''}" src="${M.lineImg(i, night)}" alt="" decoding="async" draggable="false">${c}</div>`;
  }
  return `<div class="mpage" data-page="${p}">${h}</div>`;
}
function paperHTML(item, opts = {}) {
  const night = st.settings.paper === 'night';
  if (!item) return `<div class="paper img ${night ? 'night' : ''}" id="${opts.id || ''}"><div class="empty">${opts.empty || 'لا يوجد مقطع'}</div></div>`;
  const v = view(item), dl = M.displayLines(v);
  const inSet = new Set([...dl.pre, ...v.lines]);
  const p0 = M.pos(dl.pre[0] ?? v.lines[0]).p, p1 = M.pos(v.lines[v.lines.length - 1]).p;
  const cuts = {};
  if (v.cutStart != null) cuts[v.lines[0]] = `<span class="cut start" style="width:${((1120 - v.cutStart) / 1120 * 100).toFixed(2)}%"></span>`;
  if (v.cutEnd != null) { const e = v.lines[v.lines.length - 1]; cuts[e] = (cuts[e] || '') + `<span class="cut end" style="width:${(v.cutEnd / 1120 * 100).toFixed(2)}%"></span>`; }
  let pages = '';
  const only = opts.only ?? st.settings.fullPage === false;
  for (let p = p0; p <= p1; p++) pages += pageLines(p, night, (i) => inSet.has(i), cuts, only);
  return `<div class="paper img ${night ? 'night' : ''} ${opts.tasmee ? 'tasmee' : ''}" id="${opts.id || ''}" data-req="${item.s}:${item.a0}-${item.a1}">
    ${FZC}<div class="pzoom"><div class="pinner">${pages}</div></div></div>`;
}

/** الآية تحت نقطة اللمس في سطر (x بإحداثيات الصورة 0–1120 من اليسار) — من الخريطة فقط */
function ayahAtPoint(i, x) {
  const r = M.line(i);
  if (!r || r[0] !== 3) return null;
  const ends = r[5] || [];
  for (let j = 0; j < ends.length; j++) if (x >= ends[j]) return { s: r[1], a: r[2] + j };
  const a = r[2] + ends.length;
  return a <= M.surah(r[1]).ayat ? { s: r[1], a } : { s: r[1], a: r[2] + Math.max(0, ends.length - 1) };
}

/* ---- v23: حجم خط المصحف (أ− / أ+) — يُحفظ في الإعدادات ويطبَّق على الورد والتركيز والقارئ ---- */
const FZ = [0.85, 1, 1.15, 1.3, 1.5, 1.75, 2];
const FZC = '<span class="fzc" role="group" aria-label="حجم الخط"><button data-fz="-1" aria-label="تصغير الخط">أ−</button><button data-fz="1" aria-label="تكبير الخط">أ+</button></span>';
function applyFz() {
  const i = Math.max(0, Math.min(FZ.length - 1, st.settings.fz ?? 1));
  document.documentElement.style.setProperty('--fzs', FZ[i]);
  return i;
}
function stepFz(d) {
  const i = Math.max(0, Math.min(FZ.length - 1, (st.settings.fz ?? 1) + d));
  if (i === (st.settings.fz ?? 1)) return toast(d > 0 ? 'هذا أكبر حجم' : 'هذا أصغر حجم');
  st.settings.fz = i; persist(); applyFz();
  toast(`حجم الخط: ${i + 1} من ${FZ.length}`);
}

/** الصور جاهزة فوراً: يكفي رسم التظليل */
function fillPaper(el, item) {
  if (!el || !item) return;
  paintHL();
}

/* ---- تظليل الآية المقروءة الآن (متزامن مع الصوت) ---- */
const HL = { s: null, k: null }, SEGC = new Map();
function ayahSegs(s, a) {
  const key = s + ':' + a;
  if (SEGC.has(key)) return SEGC.get(key);
  const st = M.ayahStart(s, a), en = M.ayahEnd(s, a), out = [];
  if (st && en) for (let i = st.i; i <= en.i; i++) {
    if (!M.isText(i)) continue;
    out.push([i, i === st.i && st.cut != null ? st.cut : 1100, i === en.i ? en.x : 20]);
  }
  SEGC.set(key, out);
  return out;
}
function paintHL() {
  $$('.paper .hl').forEach((e) => e.remove());
  if (!HL.k) return;
  for (const [i, xr, xl] of ayahSegs(HL.s, HL.k)) {
    $$(`.paper .lnw[data-i="${i}"]`).forEach((w) => {
      const h = document.createElement('i');
      h.className = 'hl';
      h.style.right = ((1120 - Math.min(1120, xr + 10)) / 1120 * 100).toFixed(2) + '%';
      h.style.left = (Math.max(0, xl - 10) / 1120 * 100).toFixed(2) + '%';
      w.appendChild(h);
    });
  }
}
function onAyah(s, k) {
  HL.s = s; HL.k = k; paintHL();
  if (R.on) renderRoad();
  if (RD.open && k && RD.follow) {
    const sg = ayahSegs(s, k)[0], p = sg && M.pos(sg[0]).p;
    if (p && p !== RD.p) { RD.p = p; renderReader(); }
  }
  if (F.open) {
    fNowDraw();
    // في وضع التركيز المقسّم صفحات: انتقل تلقائياً لصفحة الآية المقروءة
    if (k && (F.pages || 0) > 1) {
      const sg = ayahSegs(s, k)[0];
      const p = sg && M.pos(sg[0]).p;
      if (p && F.pageList && F.pageList[F.pg] !== p && F.pageList.includes(p)) { F.pg = F.pageList.indexOf(p); renderFocus(); }
    }
  }
}

/* ======================= تبويب: وردي ======================= */
function renderHeader() {
  const now = new Date();
  const hj = fmtH ? fmtH.formatToParts(now).filter((x) => x.type === 'day' || x.type === 'month').map((x) => x.value).join(' ') : '';
  $('#dateLine').innerHTML = `<span>${fmtG.format(now).replace('،', '')}</span>${hj ? `<span class="hj"> · ${hj}</span>` : ''}`;
  $('#streakN').textContent = streak();
  $('#demoBanner').classList.toggle('hidden', !st.demo);
  $('#demoTag').classList.toggle('hidden', !st.demo);
  $('#todayMin').textContent = Math.round((st.time[T()] || 0) / 60);
  const bn = $('#bestN'); if (bn) bn.textContent = Math.max(st.bestStreak || 0, streak());
}

/* ---- القائمة الجانبية (v21): الأقسام + مسارات اليوم + الأدوات ---- */
/* v31: على الجوال تُنقل بطاقة المهمة (المسارات، التسميع، التركيز، المتشابهات، التقييم) إلى القائمة ☰ */
const sideInMenu = () => matchMedia('(max-width:999px)').matches;
function placeSide() {
  const side = document.querySelector('#wirdCard .wside, #drTask .wside'), slot = $('#drTask');
  if (!side || !slot) return;
  if (sideInMenu()) { if (side.parentElement !== slot) { slot.innerHTML = ''; slot.appendChild(side); } }
  else if (side.parentElement === slot) $('#wirdCard').appendChild(side);
}
function openDrawer() {
  const d = $('#drawer'); d.classList.add('open'); d.setAttribute('aria-hidden', 'false');
  $('#menuBtn').setAttribute('aria-expanded', 'true'); document.body.classList.add('dr-on');
  setTimeout(() => $('#drClose').focus(), 50);
}
function closeDrawer() {
  const d = $('#drawer'); if (!d.classList.contains('open')) return;
  d.classList.remove('open'); d.setAttribute('aria-hidden', 'true');
  $('#menuBtn').setAttribute('aria-expanded', 'false'); document.body.classList.remove('dr-on');
}

function renderWeek() {
  const t = T(), ws = weekStart(t), tm = addDays(t, 1);
  let done = 0, html = '';
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i), lg = st.log[d], isDone = !!lg?.done;
    if (isDone) done++;
    let cls = 'day', dot = parse(d).getDate();
    if (d === t) cls += ' today';
    if (isDone) { cls += ' done'; dot = '✓'; }
    else if (d > t) {
      if (d === tm && st.log[t]?.done) { cls += ' unlocked'; dot = '🔓'; }
      else { cls += ' locked'; dot = '🔒'; }
    } else if (d < t) cls += st.graced?.[d] ? ' graced' : ' missed';
    html += `<i class="${cls}" title="${DAYS[i]}${isDone ? ' · منجز' : d === t ? ' · اليوم' : ''}"></i>`;
  }
  $('#week').innerHTML = html;
  $('#weekMeta').textContent = `${done}/7`;
}


/* ======================= التأكيد التراكمي والتخفيف التدريجي ======================= */
// كل وحدة (جزئية يوم) تنتقل في اليوم التالي إلى «تأكيد» قبل الجديد، وتتجمّع الوحدات في «بلوك»
// (4 وحدات أو 60 سطراً = 4 صفحات). اليوم التالي لاكتمال البلوك: تثبيته كاملاً مرة واحدة،
// ثم يُخفَّف إلى نصفه (يتناوب النصف الأول والثاني) طوال تجميع البلوك التالي، ثم يخرج للمراجعة البعيدة.
// الحدود دائماً من الخريطة: الوحدات مقاطع محفوظة بآياتها، وتُدمج المتجاورة فقط (buildRange).
const ROLE = { full: 'تثبيت البلوك', thin: 'تخفيف ½', confirm: 'تأكيد', new: 'جديد', far: 'بعيدة' };
const BLOCK_LINES = 60, JUZ_LINES = 300, JUZ_READY = 225;   // الجزء = 20 صفحة من الحفظ (300 سطر)، ويُفعّل عند ¾ الجزء
let curPart = {};                                            // الجزء المعروض من كل مسار
const unitN = (u) => u.n ?? M.buildRange(u.s, u.a0, u.a1).lines.length;
/** دمج الوحدات المتجاورة (نفس السورة والآيات متتالية) في مقاطع عرض */
function mergeUnits(us) {
  const out = [];
  for (const u of us) {
    const l = out[out.length - 1];
    if (l && l.s === u.s && u.a0 === l.a1 + 1) { l.a1 = u.a1; if (u.id != null) l.ids.push(u.id); }
    else out.push({ s: u.s, a0: u.a0, a1: u.a1, ids: u.id != null ? [u.id] : [] });
  }
  return out.map((x) => Object.assign(M.buildRange(x.s, x.a0, x.a1), { ids: x.ids }));
}
/** تقسيم سجل الوحدات إلى بلوكات */
function blocks(H) {
  const B = st.settings.blockDays || 4, closed = [];
  let open = [], L = 0;
  for (const u of H) {
    open.push(u); L += unitN(u);
    if (open.length >= B || L >= BLOCK_LINES) { closed.push(open); open = []; L = 0; }
  }
  return { last: closed[closed.length - 1] || null, open, n: closed.length };
}
/** أجزاء المراجعة التراكمية لمسار: [تثبيت البلوك | تخفيف ½] + تأكيد (بترتيب متناوب) */
function cumulParts(H, salt) {
  const { last, open, n } = blocks(H), k = open.length, parts = [];
  if (last) {
    if (!k) parts.push(...mergeUnits(last).map((item) => ({ role: 'full', item })));
    else {
      const h = Math.ceil(last.length / 2), half = k % 2 ? last.slice(0, h) : last.slice(h);
      parts.push(...mergeUnits(half.length ? half : last).map((item) => ({ role: 'thin', item, half: k % 2 ? 1 : 2 })));
    }
  }
  const rev = k >= 2 && (H.length + salt) % 2 === 1;        // تنويع: مرة من مقدمة البلوك ومرة من آخره
  if (k) {
    const c = Math.ceil(k / 2);
    (rev ? [open.slice(c), open.slice(0, c)] : [open]).forEach((g) => mergeUnits(g).forEach((item) => parts.push({ role: 'confirm', item, rev })));
  }
  parts.meta = { k, B: st.settings.blockDays || 4, closed: n, rev };
  return parts;
}
const nearHist = (date) => st.segments.filter((s) => s.date < date).sort((a, b) => a.id - b.id);

/** المراجعة البعيدة: تُفعّل عند ¾ الجزء (225 سطراً من 300)، وتغطي جميع الأجزاء المحفوظة السابقة (خارج التأكيد القريب) بأولوية المستحق والضعيف */
function farState(date) {
  const segs = nearHist(date), lin = [], start = [];
  let L = 0;
  segs.forEach((s, i) => { const j = Math.floor(L / JUZ_LINES); if (start[j] == null) start[j] = i; lin[j] = (lin[j] || 0) + (s.n || 0); L += s.n || 0; });
  let ready = -1;
  lin.forEach((x, j) => { if (x >= JUZ_READY) ready = j; });
  const cur = Math.max(0, lin.length - 1);
  const idle = { parts: [], have: lin[cur] || 0, need: JUZ_READY, juz: cur + 1, poolLen: 0, dueLen: 0 };
  if (ready < 0) return idle;
  const b = blocks(segs), skip = new Set([...(b.last || []), ...b.open].map((s) => s.id));   // ما زال في التأكيد القريب
  const pool = segs.filter((s) => !skip.has(s.id));                                           // كل المحفوظ السابق عبر الأجزاء
  if (!pool.length) return idle;
  const due = pool.filter((s) => (s.due && s.due <= date) || s.lastQ === 'weak')
    .sort((a, c) => (a.lastQ === 'weak' ? -1 : c.lastQ === 'weak' ? 1 : (a.due || '').localeCompare(c.due || '')));
  const want = st.settings.far?.lines || 15;
  const p = st.tpos.far || {}, cycle = p.cycle || 1;
  const i0 = Math.max(0, pool.findIndex((s) => s.id === p.id));
  let chunk = [], n = 0, next = { id: pool[i0].id, cycle };
  if (due.length) {
    for (const s of due) {
      if (n >= want && chunk.length) break;
      chunk.push(s); n += s.n || 0;
    }
    chunk.sort((a, c) => a.id - c.id);
  } else {
    let i = i0;
    while (i < pool.length && (n < want || !chunk.length)) { chunk.push(pool[i]); n += pool[i].n || 0; i++; }
    next = i < pool.length ? { id: pool[i].id, cycle } : { id: pool[0].id, cycle: cycle + 1 };
  }
  return { parts: mergeUnits(chunk).map((item) => ({ role: 'far', item })), next, cycle, pct: Math.round((i0 / pool.length) * 100), juz: ready + 1, lines: n, poolLen: pool.length, dueLen: due.length };
}

/* ======================= تحميل مسبق لصور الآيات (سرعة الجلب) =======================
   بعد رسم الورد تُجلب صور كل صفحات مهام اليوم بهدوء في الخلفية (أولوية منخفضة، وقت الفراغ)،
   وفي القارئ الصفحتان المجاورتان؛ فيظهر المصحف فوراً عند التبديل. الـ Service Worker يحفظها للأوفلاين. */
const PREF = new Set(), PQ = [];
let prefBusy = false;
function prefetchPages(pages) {
  const night = st.settings.paper === 'night';
  for (const p of pages.slice(0, 2)) for (const u of M.pageImgs(p, night)) if (!PREF.has(u)) { PREF.add(u); PQ.push(u); }
  if (!prefBusy) prefStep();
}
function prefStep() {
  if (!PQ.length) { prefBusy = false; return; }
  prefBusy = true;
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 250));
  idle(() => {
    const batch = PQ.splice(0, 3);
    let left = batch.length;
    for (const u of batch) {
      const im = new Image(); im.decoding = 'async'; try { im.fetchPriority = 'low'; } catch (e) { /* */ }
      im.onload = im.onerror = () => { if (--left === 0) setTimeout(prefStep, 120); };
      im.src = u;
    }
  });
}
const itemPages = (it) => { const a = Math.floor(it.from / 15) + 1, b = Math.floor(it.to / 15) + 1, r = []; for (let p = a; p <= b && r.length < 12; p++) r.push(p); return r; };

/* ======================= المخطط الذكي (Gemini عبر دالة خادم /api/gemini) =======================
   يُرسل ملخّص أرقام فقط (لا أسماء ولا بريد). الردّ اقتراح يُتحقَّق منه محلياً، ولا يُطبَّق إلا بضغط المستخدم. */
function aiSummary() {
  const days = Object.keys(st.log).sort().slice(-21);
  const r = st.ratings.slice(-60), good = r.filter((x) => x.q === 'good').length;
  const mins = days.map((d) => Math.round((st.time?.[d] || 0) / 60));
  return {
    linesPerDay: st.settings.linesPerDay, streak: streak(), daysLogged: days.length,
    daysDone: days.filter((d) => st.log[d]?.done).length, ratingsRecent: r.length, ratedGood: good, ratedWeak: r.length - good,
    minutesLast21: mins, memorizedSegments: st.segments.length,
    tracks: Object.fromEntries(Object.entries(st.settings.tracks || {}).map(([k, t]) => [k, { on: !!t.on, lines: t.lines }])),
    position: M.describePos(st.cursor),
  };
}
async function aiAsk() {
  const out = $('#aiOut'), btn = $('#aiAsk');
  out.classList.remove('hidden'); out.textContent = '… يفكّر'; btn.disabled = true;
  if (/\.github\.io$/i.test(location.hostname)) { out.textContent = 'المخطط الذكي غير متاح على هذا الموقع (يحتاج خادماً).'; btn.disabled = false; return; }
  try {
    const res = await fetch('/api/gemini', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ summary: aiSummary() }) });
    const j = await res.json();
    if (!res.ok || j.error) throw new Error(j.error || res.status);
    const n = Number.isInteger(j.linesPerDay) && j.linesPerDay >= 3 && j.linesPerDay <= 6 && j.linesPerDay !== st.settings.linesPerDay ? j.linesPerDay : null;
    out.innerHTML = `<p>${esc(j.advice || '')}</p>` + (n ? `<button class="btn" id="aiApply">تطبيق: ${n} أسطر يومياً</button>` : '');
    if (n) $('#aiApply').onclick = () => { st.settings.linesPerDay = n; persist(); renderAll(); renderPlan(); toast(`صار الحفظ اليومي ${n} أسطر`); out.querySelector('#aiApply').remove(); };
  } catch (e) {
    out.textContent = location.hostname === 'localhost' || location.hostname === '127.0.0.1'
      ? 'المخطط الذكي يعمل على النسخة المنشورة فقط (المفتاح محفوظ على خادم Netlify).'
      : 'تعذّر الوصول للمخطط الذكي الآن — تحقّق من الإنترنت وحاول لاحقاً.';
  } finally { btn.disabled = false; }
}
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** عناصر اليوم الخمسة — لكل مسار قائمة أجزاء (تأكيد/تخفيف/جديد…)، والمعروض جزء واحد منها */
function dayItems(date) {
  const lg = st.log[date] || { rated: {} };
  const ex = lg.extra || {};              // زيادة اليوم: آخر آية لكل مسار {new, asc, desc}
  const cr = st.carry?.[date] || {};      // الترحيل المرن: أسطر إضافية من أيام فائتة
  const w = st.cursor == null ? null : M.extendTo(M.buildWird(st.cursor, st.settings.linesPerDay + (cr.new || 0), true), ex.new);
  const parts = { new: w ? [{ role: 'new', item: w }] : [] };
  parts.near = st.settings.nearReview ? cumulParts(nearHist(date), 0) : [];
  const tr = {};
  for (const k of ['asc', 'desc']) {
    const t = st.settings.tracks[k];
    parts[k] = [];
    if (!t.on) continue;
    tr[k] = M.trackChunk(t, st.tpos[k], t.lines + (cr[k] || 0), ex[k], !!st.settings.tracksByThumn);
    const cp = cumulParts(st.thist?.[k] || [], k === 'desc' ? 1 : 0);
    parts[k] = Object.assign([...cp, { role: 'new', item: tr[k].w }], { meta: cp.meta });
  }
  const far = farState(date);
  parts.far = far.parts;
  const items = {};
  for (const k of TABS) { const P = parts[k]; items[k] = P.length ? P[Math.min(curPart[k] || 0, P.length - 1)].item : null; }
  const near = parts.near.length ? parts.near : null;
  const nearQ = near ? lg.rated?.near ?? near.flatMap((p) => p.item.ids || []).map((id) => lg.rated?.[id]).find(Boolean) ?? null : null;
  const rated = { near: nearQ, new: lg.q, asc: lg.rated?.asc, desc: lg.rated?.desc, far: lg.rated?.far };
  const locked = !!near && !rated.near && !unlockNew;
  return { lg, w, near, tr, far, parts, items, rated, locked };
}

const nLines = (n) => (n === 1 ? 'سطر' : n === 2 ? 'سطران' : n <= 10 ? n + ' أسطر' : n + ' سطراً');
const short = (it) => `${sName(it.s)} ${it.a0 === it.a1 ? it.a0 : it.a0 + '–' + it.a1}`;

/** مربعات الوصول السريع: المسارات الخمسة + وضع التركيز */
function renderTiles(D, done) {
  const { items, rated, locked, parts } = D;
  const keys = TABS.filter((k) => k !== 'near' || st.settings.nearReview);
  const html = keys.map((k) => {
    const it = items[k], r = rated[k], lock = k === 'new' && locked && !done;
    const stt = done ? '✓' : lock ? '🔒' : r === 'good' ? '✓' : r === 'weak' ? '↻' : '';
    const P = parts[k] || [], more = P.length > 1 ? ` +${P.length - 1}` : '';
    const sub = it ? short(P[0].item) + more : k === 'near' ? 'لا يوجد بعد' : k === 'new' ? 'ختمت 🎉' : k === 'far' ? 'غير مفعّل بعد' : 'متوقف';
    const idle = k === 'far' && !it;
    const cls = ['qt', 'q-' + k, curTab === k && !done ? 'on' : '', r ? 'r-' + r : '', lock ? 'lock' : '', done ? 'done' : '', idle ? 'idle' : ''].join(' ');
    return `<button class="${cls}" data-t="${k}" ${(it || idle) && !done ? '' : 'disabled'}>
      <span class="qi">${KIND[k].ico}</span><span class="qs">${stt}</span><b>${KIND[k].t}</b><small>${sub}</small></button>`;
  }).join('');
  const reps = st.repsDay[T()] || 0;
  $('#qtiles').innerHTML = html + `<button class="qt q-focus" id="qFocus" ${current ? '' : 'disabled'}>
      <span class="qi">◎</span><b>التركيز</b><small>${reps ? '🔁 ' + reps + ' اليوم' : 'صفحة + عدّاد'}</small></button>`;
  $$('#qtiles [data-t]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.t;
    if (!items[k] && k !== 'far') return;
    curTab = k; tasmee = k === 'near' && !rated.near; closeDrawer(); renderWird();
  }));
  $('#qFocus').onclick = () => { closeDrawer(); openFocus(); };
}

/* ---- v29: المتشابهات (الموسوعة القرآنية quranpedia.net، محوَّلة إلى عدّ قالون — tools/build_mutashabihat.py) ---- */
let MUT = null;
const loadMut = () => (MUT ||= fetch('data/mutashabihat.json').then((r) => (r.ok ? r.json() : null)).catch(() => null));
const mutPlace = ([s, a0, a1]) => `${sName(s)} ${a0 === a1 ? a0 : a0 + '–' + a1}`;
async function fillMut(item) {
  const d = await loadMut(), slot = $('#mutSlot');
  if (!d || !slot) return;
  const ids = new Set();
  for (let a = item.a0; a <= item.a1; a++) (d.by[`${item.s}:${a}`] || []).forEach((k) => ids.add(k));
  if (!ids.size) { slot.innerHTML = ''; return; }
  slot.innerHTML = `<button class="btn mutbtn" id="tMut">🔀 متشابهات في وردك <b>${ids.size}</b></button>`;
  $('#tMut').onclick = () => openMut(item, [...ids]);
}
function openMut(item, ids) {
  loadMut().then((D) => {
    const inW = ([s, a0, a1]) => s === item.s && a1 >= item.a0 && a0 <= item.a1;
    $('#mutList').innerHTML = ids.map((k) => {
      const n = D.notes[k];
      return `<li><p>${esc(n.t)}</p><div class="mplaces">${n.p.map((pl) => `<button class="mpl ${inW(pl) ? 'here' : ''}" data-ms="${pl[0]}" data-ma="${pl[1]}" title="افتح في المصحف">${inW(pl) ? '📍 ' : ''}${mutPlace(pl)}</button>`).join('')}</div></li>`;
    }).join('');
    $('#mutT').textContent = `متشابهات ${M.label(item)}`;
    $('#mutDlg').classList.remove('hidden');
  });
}
function initMut() {
  const close = () => $('#mutDlg').classList.add('hidden');
  $('#mutOk').onclick = close;
  $('#mutDlg').onclick = (e) => {
    if (e.target.id === 'mutDlg') return close();
    const b = e.target.closest('[data-ms]'); if (!b) return;
    close(); openReader(M.pos(M.ayahStart(+b.dataset.ms, +b.dataset.ma).i).p);
  };
}

/** الشريط السفلي (جوال): يعكس أزرار البطاقة الجانبية، ويختفي حين لا توجد مهمة قابلة للتقييم */
function actbar(o) {
  const b = $('#actbar'); if (!b) return;
  b.classList.toggle('hidden', !o);
  document.body.classList.toggle('ab-on', !!o);
  if (!o) return;
  $('#abGood').textContent = o.good;
  abPlayDraw();
}
function abPlayDraw() { const on = !!(player && player.a && !player.a.paused); $('#abPlay').textContent = on ? '❚❚' : '▶'; $('#abPlay').classList.toggle('on', on); }

function renderWird() { $('#drTask') && ($('#drTask').innerHTML = ''); renderWird0(); placeSide(); }
function renderWird0() {
  actbar(null);
  const card = $('#wirdCard');
  const date = viewDate(), D = dayItems(date), { lg, w, near, tr, far, parts, items, rated, locked } = D;
  setTimeout(() => { try { prefetchPages([...new Set(Object.values(parts).flat().filter((x) => x && x.item && x.item.from != null).flatMap((x) => itemPages(x.item)))]); } catch (e) { /* */ } }, 400);
  $('#wirdTitle').textContent = ahead ? 'ورد الغد (مبكراً)' : 'ورد اليوم';

  if (st.cursor == null && !st.segments.length) {
    current = null;
    $('#wirdMeta').textContent = '';
    $('#qtiles').innerHTML = '';
    card.innerHTML = `<div class="card surface wsolo"><div class="done-box"><div class="big">📖</div><h3>ابدأ رحلة الحفظ</h3>
      <p>حدّد السورة والآية التي تبدأ منها، وكم سطراً تحفظ يومياً.</p></div>
      <button class="cta" id="goWiz">معالج الإعداد</button></div>`;
    $('#goWiz').onclick = openWizard;
    player.load(null);
    return;
  }

  if (lg.done) {
    const seg = st.segments.find((s) => s.id === lg.seg);
    const tmDone = !!st.log[addDays(T(), 1)]?.done;
    current = seg || null;
    $('#wirdMeta').textContent = 'منجز ✓';
    $('#shellTop').style.setProperty('--prog', 1);
    renderTiles(D, true);
    card.innerHTML = `<div class="card surface wsolo"><div class="done-box"><div class="big">🌿</div>
        <h3>${ahead ? 'أتممت ورد الغد مبكراً' : 'تمّ ورد اليوم — بارك الله فيك'}</h3>
        <p>${seg ? 'حفظت: <b>' + M.label(seg) + '</b>' : 'يوم مراجعة'}<br>${st.cursor == null ? 'ختمت المصحف 🎉' : 'التالي: ' + M.describePos(st.cursor)}</p></div>
      <div id="pslot"></div>
      ${!ahead && !tmDone && st.cursor != null ? '<button class="cta ghost" id="goAhead">🔓 متابعة مبكرة لورد الغد</button>' : ''}
      ${ahead ? '<button class="cta ghost" id="goBack">العودة لليوم</button>' : ''}</div>`;
    placePlayer(seg);
    $('#goAhead') && ($('#goAhead').onclick = () => { ahead = true; curTab = null; unlockNew = false; renderAll(); });
    $('#goBack') && ($('#goBack').onclick = () => { ahead = false; curTab = null; renderAll(); });
    paintHL();
    return;
  }

  if (!curTab || (!items[curTab] && curTab !== 'far')) {
    curTab = near && !rated.near ? 'near' : w && !locked ? 'new' : TABS.find((k) => items[k]) || 'new';
    tasmee = curTab === 'near' && !rated.near;
  }
  const item = items[curTab];
  const P = parts[curTab] || [], pi = Math.min(curPart[curTab] || 0, Math.max(0, P.length - 1)), part = P[pi] || null;
  current = item;
  const n = TABS.filter((k) => items[k]).length, ok = TABS.filter((k) => items[k] && rated[k]).length;
  $('#wirdMeta').textContent = `${ok} / ${n} مقيَّم`;
  $('#drMeta').textContent = `${ok} / ${n}`;
  $('#shellTop').style.setProperty('--prog', n ? ok / n : 0);
  renderTiles(D, false);

  // ---- المراجعة البعيدة قبل تفعيلها: حالة هادئة
  if (curTab === 'far' && !item) {
    const pc = Math.min(100, Math.round((far.have / far.need) * 100));
    card.innerHTML = `<div class="card surface wsolo"><div class="wc-head"><div><span class="wc-kind k-far"><i></i>${KIND.far.t}</span>
        <h2>بانتظار قدرٍ كافٍ من الجزء</h2><small>الجزء ${far.juz} من حفظك · ${far.have} / ${far.need} سطراً</small></div><span class="chip">هادئ</span></div>
      <div class="far-idle"><div class="big">◈</div>
        <p>يُفعّل تلقائياً عند إتمام قدر كافٍ من الجزء لربط بدايته بنهايته.</p>
        <div class="meter"><i style="width:${pc}%"></i></div>
        <small>الجزء هنا = 20 صفحة (300 سطر) من محفوظك بالترتيب، ويُفعّل المسار عند ثلاثة أرباعه، ثم يأخذ كل يوم مقاطع متدرجة من بداية الجزء نحو آخره.</small></div>
      <button class="cta" id="complete" ${TABS.some((k) => items[k]) ? '' : 'disabled'}>إتمام ورد ${ahead ? 'الغد' : 'اليوم'} ✓</button></div>`;
    $('#complete').onclick = () => complete(D, date);
    placePlayer(null);
    return;
  }

  // ---- رأس البطاقة: نوع المسار + المقطع + شارات
  let sub = '', badges = '';
  const crr = part?.role === 'new' || curTab === 'new' ? (st.carry?.[date] || {})[curTab] : 0;
  const mt = P.meta;
  if (mt && part) {
    if (part.role === 'full') badges += `<span class="badge block">🧱 اكتمل بلوك (${mt.B} وحدات) — ثبّته كاملاً اليوم</span>`;
    else if (part.role === 'thin') badges += `<span class="badge block">🪶 تخفيف: نصف البلوك السابق (${part.half === 1 ? 'النصف الأول' : 'النصف الثاني'}) للمراجعة السريعة</span>`;
    else if (part.role === 'confirm') badges += `<span class="badge block">🔗 تأكيد ما سبق في البلوك · يوم ${mt.k + 1} من ${mt.B}${part.rev ? ' · اليوم من آخر البلوك' : ''}</span>`;
  }
  if (crr) badges += `<span class="badge carry">🌿 ترحيل هادئ: +${crr} ${crr === 1 ? 'سطر' : 'أسطر'} من يوم فائت</span>`;
  if (item) {
    const pp = M.pos(item.from ?? (item.lines && item.lines[0]) ?? 0);
    const nl = item.lines ? item.lines.length : item.n;
    if (curTab === 'near') sub = `${nLines(nl)} · ${ROLE[part.role]} — سمّعه غيباً أولاً`;
    else if (curTab === 'far') sub = `${nLines(nl)} · من بداية الجزء ${far.juz} نحو آخره · ${far.pct}% · الدورة ${far.cycle}`;
    else if (part && part.role !== 'new') sub = `${nLines(nl)} · ${ROLE[part.role]} · صفحة ${pp.p}`;
    else if (curTab === 'new') {
      sub = `${nLines(nl)} · صفحة ${pp.p}`;
      if (w.longAyah) badges += `<span class="badge smart">✨ آية طويلة: أُكملت حتى نهايتها (${w.lines.length} أسطر)</span>`;
      else if (w.extra > 0) badges += `<span class="badge smart">✨ وقف ذكي: +${w.extra} ${w.extra === 1 ? 'سطر' : 'أسطر'} حتى لا تنقطع الآية ${w.a1}</span>`;
      else if (w.midStop) badges += `<span class="badge smart">✨ وقف ذكي عند نهاية الآية ${w.a1} وسط السطر</span>`;
      if (w.thumn) badges += `<span class="badge block">۞ الثمن ${w.thumn.n} · ${w.thumn.ends ? (w.thumn.parts > 1 ? 'المقطع الأخير منه' : 'كاملاً') : `مقطع ${w.thumn.part} من ${w.thumn.parts}`}</span>`;
      if (w.short) badges += `<span class="badge end">🏁 خاتمة السورة</span>`;
      badges += plusBadge(w);
    } else {
      const t = st.settings.tracks[curTab], c = tr[curTab];
      sub = `${nLines(nl)} · ${sName(t.from)} ← ${sName(t.to)} · ${c.pct}% · الدورة ${c.pos.cycle || 1}`;
      if (st.tpos[curTab]?.rep) badges += '<span class="badge due">↻ يُعاد اليوم — احتاج تثبيتاً</span>';
      badges += plusBadge(c.w);
    }
  }
  const isLocked = curTab === 'new' && locked;
  const r = rated[curTab];
  const chip = isLocked ? '<span class="chip">🔒 مقفل</span>' : r === 'good' ? '<span class="chip good">✓ متقن</span>' : r === 'weak' ? '<span class="chip weak">↻ يحتاج تثبيت</span>' : '<span class="chip">لم يُقيَّم</span>';

  const others = TABS.filter((k) => k !== curTab && items[k]).length;
  const todoLeft = TABS.filter((k) => items[k] && !rated[k]);
  const nextK = TABS.slice(TABS.indexOf(curTab) + 1).find((k) => todoLeft.includes(k)) || todoLeft.find((k) => k !== curTab);
  const lockHTML = `<div class="lockbox"><div class="big">🔒</div><b>سمّع ورد الأمس أولاً</b><p>ثبّت ${near ? near.map((x) => short(x.item)).join('، ') : ''} غيباً، ثم قيّمه ليُفتح حفظ اليوم.</p>
        <div class="tools"><button class="btn on" id="goNear">◉ إلى تسميع الأمس</button><button class="btn" id="skipLock">فتح الآن</button></div></div>`;
  const nT = TABS.filter((k) => items[k]).length, iT = TABS.filter((k) => items[k]).indexOf(curTab) + 1;
  const strip = `<div class="tstrip">
      <button class="ts-main" id="tsMain" aria-label="تفاصيل المهمة وتغييرها">
        <span class="ts-dot k-${curTab}"><i></i></span>
        <span class="ts-txt"><b>${KIND[curTab].t}${r ? ` <em class="ts-r ${r}">${r === 'good' ? '✓' : '↻'}</em>` : ''}</b><small>${item ? M.label(item) : ''}${tasmee ? ' · النص مخفي — المس آية لكشفها' : ''}</small></span>
        <span class="ts-n">${iT}/${nT}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></span>
      </button>
      ${isLocked || !item ? '' : `<button class="ts-eye ${tasmee ? 'on' : ''}" id="tsEye" aria-label="${tasmee ? 'إظهار النص' : 'إخفاء النص للتسميع'}">${tasmee ? '🙈' : '👁'}</button>`}
      ${isLocked || !item ? '' : `<button class="ts-eye ts-focus" id="tsFocus" aria-label="وضع التركيز" title="وضع التركيز"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/></svg></button>`}
    </div>`;
  card.innerHTML = `<div class="wmain">
      ${strip}
      ${isLocked ? lockHTML : `${paperHTML(item, { tasmee, id: 'paper' })}
      ${tasmee ? '<div class="tasmee-hint">النص مخفي للتسميع — المس أي آية لكشفها</div>' : ''}
      <div id="pslot"></div>`}
    </div>
    <aside class="wside surface">
      <div class="wsteps" role="tablist" aria-label="مسارات ورد اليوم">${TABS.filter((k) => items[k]).map((k) => `<button class="ws k-${k} ${k === curTab ? 'on' : ''} ${rated[k] ? 'r-' + rated[k] : ''} ${k === 'new' && locked ? 'lock' : ''}" data-gt="${k}" role="tab" aria-selected="${k === curTab}"><i></i>${KIND[k].short}</button>`).join('')}</div>
      <div class="wc-head"><div>
        <button class="wc-kind k-${curTab}" id="kindBtn" title="تغيير المسار"><i></i>${KIND[curTab].t}${others ? ` <span class="kmore">+${others} ▾</span>` : ''}</button>
        <h2>${item ? M.label(item) : '—'}</h2><small>${sub}</small></div>${item ? chip : ''}</div>
      ${badges ? `<div class="badges">${badges}</div>` : ''}
      ${P.length > 1 && !isLocked ? `<div class="parts" role="tablist">${P.map((x, i) => `<button class="pt pt-${x.role} ${i === pi ? 'on' : ''}" data-pi="${i}"><b>${i + 1}. ${ROLE[x.role]}</b><small>${short(x.item)}</small></button>`).join('')}</div>` : ''}
      ${isLocked ? '' : `<div class="tools">
        <button class="btn ${tasmee ? 'on' : ''}" id="tTasmee">${tasmee ? '🙈 إظهار النص' : '👁 تسميع'}</button>
        <button class="btn ${st.settings.fullPage !== false ? 'on' : ''}" id="tFull" title="إظهار/إخفاء باقي آيات الصفحة">📄 باقي الصفحة</button>
        <button class="btn ink" id="tFocus">◎ التركيز</button>
        ${(curTab === 'asc' || curTab === 'desc' || curTab === 'far') ? '<button class="btn" id="tRevSettings">⚙️ إعدادات المراجعة</button>' : ''}
      </div>
      ${(curTab === 'asc' || curTab === 'desc') && item ? `<div class="rev-quick">
        <span>أسطر ${curTab === 'asc' ? 'الصاعدة' : 'النازلة'} يومياً:</span>
        <div class="rq-ctl">
          <button type="button" class="btn small step-btn" data-rq="-1" aria-label="إنقاص الأسطر">−</button>
          <b>${st.settings.tracks[curTab].lines}</b>
          <button type="button" class="btn small step-btn" data-rq="1" aria-label="زيادة الأسطر">+</button>
        </div>
      </div>` : ''}
      ${item ? '<div id="mutSlot"></div>' : ''}
      ${(curTab === 'new' || part?.role === 'new') && item ? extraHTML(item) : ''}`}
      ${item && !isLocked ? `<div class="rate-label">${curTab === 'near' ? 'هل أتقنت تسميع ما سبق؟' : P.length > 1 ? 'قيّم ورد هذا المسار كاملاً:' : 'قيّم هذا المقطع:'}</div>
      <div class="tools rate">
        <button class="btn good ${r === 'good' ? 'on' : ''}" data-rate="good">✓ متقن${todoLeft.filter((k) => k !== curTab).length ? ' ← التالي' : ' — أتمّ اليوم'}</button>
        <button class="btn weak ${r === 'weak' ? 'on' : ''}" data-rate="weak">↻ أعيدها</button>
      </div>` : ''}
      ${!todoLeft.length ? `<button class="cta" id="complete">إتمام ورد ${ahead ? 'الغد' : 'اليوم'} ✓</button>`
        : nextK ? `<button class="skip" id="skipNext">تخطٍّ إلى: ${KIND[nextK].t} ←</button>` : ''}
    </aside>`;
  $('#kindBtn').onclick = openDrawer;
  $('#tsMain').onclick = openDrawer;
  $('#tsEye') && ($('#tsEye').onclick = () => $('#tTasmee')?.click());
  if (item && !isLocked) fillMut(item);
  actbar(item && !isLocked ? { good: `✓ متقن${todoLeft.filter((k) => k !== curTab).length ? ' ← التالي' : ' — أتمّ اليوم'}` } : null);
  $$('[data-gt]', card).forEach((b) => (b.onclick = () => { const k = b.dataset.gt; if (k === curTab) return; curTab = k; tasmee = k === 'near' && !rated.near; renderWird(); }));

  // ---- الأحداث
  const go = (k) => { if (!items[k]) return; curTab = k; tasmee = k === 'near' && !rated.near; renderWird(); };
  $('#goNear') && ($('#goNear').onclick = () => go('near'));
  $$('[data-pi]', card).forEach((b) => (b.onclick = () => { curPart[curTab] = +b.dataset.pi; renderWird(); }));
  $('#skipLock') && ($('#skipLock').onclick = () => { unlockNew = true; renderWird(); });
  $('#tTasmee') && ($('#tTasmee').onclick = () => { tasmee = !tasmee; renderWird(); });
  $('#tFull') && ($('#tFull').onclick = () => { st.settings.fullPage = st.settings.fullPage === false; persist(); toast(st.settings.fullPage ? 'تظهر الصفحة كاملة — باقي الآيات باهتة' : 'يظهر ورد اليوم فقط'); renderWird(); });
  $('#tFocus') && ($('#tFocus').onclick = openFocus);
  $('#tsFocus') && ($('#tsFocus').onclick = openFocus);   // v40: زر وضع التركيز ظاهر في شريط المهمة
  $('#tRevSettings') && ($('#tRevSettings').onclick = () => { setPlanGroup?.('review'); switchTab('plan'); });
  $$('[data-rq]', card).forEach((b) => (b.onclick = () => {
    const trk = st.settings.tracks[curTab]; if (!trk) return;
    trk.lines = Math.max(2, Math.min(30, (+trk.lines || 10) + +b.dataset.rq));
    persist(); renderAll(); toast(`أسطر ${curTab === 'asc' ? 'الصاعدة' : 'النازلة'}: ${trk.lines}`);
  }));
  $('#tExtra') && ($('#tExtra').onclick = () => { extraOpen = !extraOpen; renderWird(); });
  $$('[data-x]', card).forEach((b) => (b.onclick = () => addExtra(curTab, item, b.dataset.x, date)));
  $('#paper')?.addEventListener('click', (e) => { const im = e.target.closest('.lnw.in img.ln.t'); if (im && tasmee) im.classList.toggle('peek'); });
  $$('[data-rate]', card).forEach((b) => (b.onclick = () => rateItem(curTab, item, b.dataset.rate, date)));
  $('#complete') && ($('#complete').onclick = () => complete(D, date));
  $('#skipNext') && ($('#skipNext').onclick = () => { curTab = nextK; tasmee = nextK === 'near' && !rated.near; renderWird(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
  placePlayer(isLocked ? null : item);
  if (!isLocked && item) fillPaper($('#paper'), item, false);
  paintHL();
}

/* ---- زيادة ورد اليوم فوراً ---- */
let extraOpen = false;
function plusBadge(w) {
  if (!w?.base) return '';
  const n = w.a1 - w.base, dl = w.lines.length - w.baseLines;
  return `<span class="badge plus">➕ زيادة اليوم: ${n === 1 ? 'آية' : n === 2 ? 'آيتان' : n + ' آيات'}${dl > 0 ? ` (+${dl} ${dl === 1 ? 'سطر' : 'أسطر'})` : ''}</span>`;
}
function extraHTML(item) {
  const atEnd = item.a1 >= M.surah(item.s).ayat;
  return `<div class="extra ${extraOpen ? 'open' : ''}">
    <button class="btn small xbtn" id="tExtra">${extraOpen ? '✕ إغلاق' : '＋ زيادة لورد اليوم'}</button>
    ${extraOpen ? `<div class="xrow">
      ${atEnd ? '<span class="note" style="margin:0">بلغ المقطع آخر السورة</span>' : `
      <button class="btn" data-x="ayah:1">+ آية</button>
      <button class="btn" data-x="line:1">+ سطر</button>
      <button class="btn" data-x="line:15">+ صفحة</button>
      <button class="btn" data-x="line:30">+ صفحتان</button>`}
      ${item.base ? '<button class="btn" data-x="reset" title="إلغاء الزيادة">↺</button>' : ''}
    </div>` : ''}</div>`;
}
function addExtra(kind, item, x, date) {
  if (!item || kind === 'near') return;
  const lg = dayLog(date);
  lg.extra ||= {};
  if (x === 'reset') { lg.extra[kind] = 0; persist(); toast('أُلغيت الزيادة'); return renderWird(); }
  const [unit, n] = x.split(':');
  const N = M.surah(item.s).ayat;
  if (item.a1 >= N) return toast('بلغت آخر السورة — يكتمل المقطع هنا');
  const a1 = M.extendEnd(item.s, item.a1, unit, +n);
  lg.extra[kind] = a1;
  persist();
  toast(`أُضيف إلى ورد اليوم: حتى الآية ${a1}${a1 === N ? ' (آخر السورة)' : ''}`);
  renderWird();
}

/** المشغّل يُوضع داخل البطاقة تحت المصحف — لا يغطي الآيات أبداً */
function placePlayer(item) {
  const slot = $('#pslot'), el = player.root;
  if (slot) slot.replaceWith(el);
  if (R.on || RD.open) return;              // رفيق الطريق / القارئ يتحكّمان بالصوت الآن
  if (!item) { player.load(null); return; }
  player.load(item, { main: sName(item.s), sub: '' });
}

function rateItem(kind, item, q, date) {
  if (!item) return;
  const lg = dayLog(date);
  if (kind === 'new') lg.q = q;
  const P = dayItems(date).parts[kind] || [];
  if (kind === 'near' || kind === 'far') {
    lg.snap ||= {};
    for (const id of new Set(P.flatMap((x) => x.item.ids || []))) {
      const seg = st.segments.find((s) => s.id === id);
      if (!seg) continue;
      if (lg.snap[seg.id]) Object.assign(seg, lg.snap[seg.id]);   // إعادة التقييم في نفس اليوم
      else lg.snap[seg.id] = (({ interval, ease, due, last, lastQ, reps, lapses }) => ({ interval, ease, due, last, lastQ, reps, lapses }))(seg);
      SRS.rate(seg, q, date);
    }
    lg.rated[kind] = q;
  } else if (kind !== 'new') lg.rated[kind] = q;
  st.ratings = st.ratings.filter((r) => !(r.date === date && r.kind === kind));
  for (const x of P.length ? P.map((y) => y.item) : [item]) st.ratings.push({ date, kind, q, key: segKey(x), s: x.s, a0: x.a0, a1: x.a1 });
  persist();
  // v23: كل مسار مهمة مستقلة — «متقن» ينقلك للمهمة التالية، وآخر مهمة تُتمّ اليوم تلقائياً
  const D2 = dayItems(date);
  const todo = TABS.filter((k) => D2.items[k] && !D2.rated[k]);
  if (q === 'good') {
    if (!todo.length) { complete(D2, date); return; }
    const nx = TABS.slice(TABS.indexOf(kind) + 1).find((k) => todo.includes(k)) || todo[0];
    curTab = nx; tasmee = nx === 'near'; curPart[nx] = 0;
    toast(`✓ ${KIND[kind].t} — التالي: ${KIND[nx].t}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else {
    tasmee = false;
    toast(kind === 'near' ? 'كرّره في وضع التركيز حتى يثبت، ثم اضغط «متقن»' : 'أعِده حتى يثبت، ثم اضغط «متقن» — أو انتقل للمهمة التالية');
  }
  renderWird();
}

/* تثبيت تقدّم اليوم. partial=true: يوم لم تُقيَّم كل مهامه — يُثبَّت ما قُيِّم فقط (الجديد ← مقطع + تقدّم المؤشر، والمسار المتقن يتقدّم)
   وما لم يُقيَّم يبقى كما هو غداً (مثلاً النازل نفس مقطع الأمس). */
function commitDay(D, date, partial) {
  const lg = dayLog(date);
  if (D.w && (!partial || lg.q)) {
    const seg = SRS.newSegment(st, D.w, date, lg.q);
    lg.seg = seg.id;
    st.cursor = M.nextCursor(D.w, st.settings.reverse);
  }
  lg.tr = {};
  const cycled = [];
  for (const k of ['asc', 'desc']) {
    const c = D.tr[k];
    if (!c) continue;
    const q = lg.rated?.[k] || null;
    if (partial && !q) continue;
    lg.tr[k] = { s: c.w.s, a0: c.w.a0, a1: c.w.a1, q };
    st.tpos[k] = q === 'good' ? c.next : { ...c.pos, rep: q === 'weak' };   // «يحتاج تثبيت» أو لم يُراجَع ← يُعاد غداً
    if (q === 'good') {                     // الوحدة المتقنة تنتقل غداً إلى «تأكيد» داخل البلوك
      if (c.cycled) cycled.push(KIND[k].t + ' (دورة ' + c.next.cycle + ')');
      st.thist ||= {};
      st.thist[k] = [...(st.thist[k] || []), { s: c.w.s, a0: c.w.a0, a1: c.w.a1, n: c.w.lines.length }].slice(-16);
    }
  }
  if (D.far?.parts.length && (!partial || lg.rated?.far)) {
    const q = lg.rated?.far || null, f0 = D.far.parts[0].item;
    lg.tr.far = { s: f0.s, a0: f0.a0, a1: f0.a1, q };
    if (q === 'good') st.tpos.far = D.far.next;
  }
  lg.done = true;
  if (partial) lg.partial = true;
  st.bestStreak = Math.max(st.bestStreak, streak());
  return cycled;
}

function complete(D, date) {
  const cycled = commitDay(D, date, false);
  curPart = {};
  persist();
  confetti();
  toast(cycled.length ? `🎉 أتممت دورة ${cycled.join(' و')}!` : ahead ? 'أتممت ورد الغد مبكراً 🌟' : 'تمّ ورد اليوم — وفّقك الله 🌿');
  curTab = null; tasmee = false; unlockNew = false;
  renderAll();
}

/* ======================= وضع التركيز ======================= */
const F = { open: false, item: null, key: null, hide: false, t0: 0, iv: 0, hit: false };
const C_TAP = 2 * Math.PI * 45;

function openFocus() {
  if (!current) return toast('لا يوجد مقطع لعرضه');
  F.open = true; F.item = current; F.key = segKey(current); F.hide = false; F.hit = false; F.pg = 0;   // التركيز = قراءة الصفحة كاملة بوضوح (لا إخفاء)
  setAud(false);                        // شريط الصوت مغلق افتراضياً — الهدوء أولاً
  $('#fHud').title = M.label(current);
  renderFocus();
  fPlayDraw();
  $('#focus').classList.remove('hidden');
  document.body.classList.add('focus-open');
  clockStart();
  tapDraw();
}
function closeFocus() {
  if (!F.open) return;
  clockFlush(); clockStop();
  F.open = false;
  $('#focus').classList.add('hidden');
  document.body.classList.remove('focus-open');
  renderWird();                         // الوقت والتكرارات الجديدة تظهر في مربعَي التركيز والإحصائيات
}
function renderFocus() {
  F.pages = 1; F.pageList = [];
  $('#fBody').innerHTML = paperHTML(F.item, { tasmee: F.hide, id: 'fPaper' });
  fillPaper($('#fPaper'), F.item, true);
}
function fPage(d) {
  if (!F.open || (F.pages || 0) < 2) return;
  const n = Math.max(0, Math.min(F.pg + d, F.pages - 1));
  if (n !== F.pg) { F.pg = n; renderFocus(); }
}
function fPlayDraw() {
  const on = !!(player && player.a && !player.a.paused);
  $('#fPlay').textContent = on ? '❚❚' : '▶';
  $('#fPlay').classList.toggle('on', on);
  $('#fAud').classList.toggle('on', on || !!F.aud);
  $('#fLoop').classList.toggle('on', !!player?.loop);
  fNowDraw();
}
function fNowDraw() {
  const it = F.item;
  if (!it) return;
  $('#fNow').textContent = HL.k ? `آية ${HL.k}` : it.a0 === it.a1 ? `آية ${it.a0}` : `${it.a0}–${it.a1}`;
}
// شريط الصوت المصغّر داخل الكبسولة: تشغيل/إيقاف + تكرار + الآية الآن
function setAud(v) {
  F.aud = v;
  $('#fAudBar').classList.toggle('hidden', !v);
  $('#focus').classList.toggle('aud-open', v);     // الشاشة الطولية: تُحجز مساحة لشريط الصوت فوق الكبسولة
  fPlayDraw();
}
// ساعة الوقت التراكمي — تعمل بصمت ما دام وضع التركيز مفتوحاً والصفحة ظاهرة
function clockStart() { if (F.open && !document.hidden && !F.t0) { F.t0 = Date.now(); clearInterval(F.iv); F.iv = setInterval(clockFlush, 10000); } }
function clockFlush() {
  if (!F.t0) return;
  const now = Date.now(), d = T();
  st.time[d] = Math.round(((st.time[d] || 0) + (now - F.t0) / 1000) * 10) / 10;
  F.t0 = now; persist();
}
function clockStop() { clearInterval(F.iv); F.t0 = 0; }

function tapDraw(bump) {
  const n = st.reps[F.key] || 0, tg = st.settings.focusTarget;
  $('#tapN').textContent = n;
  $('#tapT').textContent = '/ ' + tg;
  const f = Math.min(1, n / tg);
  $('#tapRing').style.strokeDasharray = `${f * C_TAP} ${C_TAP}`;
  $('#tap').classList.toggle('hit', n >= tg);
  if (bump) { const b = $('#tap'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
}
function tapAdd() {
  if (!F.open) return;
  clockStart();
  const d = T();
  st.reps[F.key] = (st.reps[F.key] || 0) + 1;
  st.repsDay[d] = (st.repsDay[d] || 0) + 1;
  persist();
  const n = st.reps[F.key];
  if (n === st.settings.focusTarget) { navigator.vibrate?.([30, 60, 30]); toast('بلغت الهدف: ' + n + ' تكرارات 🌿'); }
  else navigator.vibrate?.(12);
  tapDraw(true);
}
function tapReset() {
  const d = T(), n = st.reps[F.key] || 0;
  st.repsDay[d] = Math.max(0, (st.repsDay[d] || 0) - n);
  delete st.reps[F.key]; persist(); tapDraw(); toast('صُفّر عدّاد هذا المقطع');
}
function initFocus() {
  $('#fClose').onclick = closeFocus;
  $('#fAud').onclick = () => setAud(!F.aud);
  $('#fPlay').onclick = () => player.toggle();
  $('#fLoop').onclick = () => { player.setLoop(!player.loop); toast(player.loop ? 'تكرار المقطع: مفعّل' : 'تكرار المقطع: متوقف'); };
  // تعدد الصفحات (مقطع أطول من 15 سطراً): سحب أفقي أو الأسهم، ويتبع الصوت صفحة الآية تلقائياً
  // سحب أفقي على الصفحة: يميناً = الصفحة التالية (كتقليب المصحف)، يساراً = السابقة
  let sx = null, sy = 0;
  $('#fBody').addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; });
  $('#fBody').addEventListener('pointerup', (e) => {
    if (sx == null) return;
    const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) fPage(dx > 0 ? 1 : -1);
  });
  ['play', 'pause', 'ended'].forEach((ev) => player.a.addEventListener(ev, fPlayDraw));
  // ضغطة = +1 · ضغط مطوّل = تصفير
  const tap = $('#tap');
  let lp = 0, long = false;
  tap.addEventListener('pointerdown', () => { long = false; lp = setTimeout(() => { long = true; tapReset(); }, 700); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => tap.addEventListener(ev, () => clearTimeout(lp)));
  tap.addEventListener('click', (e) => { if (long) { long = false; return; } tapAdd(); });
  tap.addEventListener('contextmenu', (e) => e.preventDefault());
}

/* ======================= معالج الإعداد ======================= */
let wz = null;
function trackFormHTML(tr) {
  return ['asc', 'desc'].map((k) => {
    const t = tr[k];
    return `<div class="trk" data-k="${k}">
      <div class="switch"><span>${k === 'asc' ? '↑ مراجعة صاعدة' : '↓ مراجعة نازلة'} <small>${k === 'asc' ? 'من سورة نحو موضع حفظك' : 'الاتجاه المعاكس'}</small></span><button class="tg ${t.on ? 'on' : ''}" data-f="on" aria-label="تفعيل"></button></div>
      <div class="row2 ${t.on ? '' : 'off'}">
        <label class="mf">من سورة<select class="inp" data-f="from">${surahOpts(t.from)}</select></label>
        <label class="mf">إلى سورة<select class="inp" data-f="to">${surahOpts(t.to)}</select></label>
      </div>
      <div class="range-row ${t.on ? '' : 'off'}"><span class="lbl">أسطر يومياً</span><input type="range" min="2" max="30" data-f="lines" value="${t.lines}"><button type="button" class="btn small step-btn" data-step="-1" aria-label="إنقاص">−</button><span class="v">${t.lines}</span><button type="button" class="btn small step-btn" data-step="1" aria-label="زيادة">+</button></div>
    </div>`;
  }).join('');
}
function bindTrackForm(root, tr, onChange) {
  $$('.trk', root).forEach((el) => {
    const k = el.dataset.k;
    $('[data-f=on]', el).onclick = (e) => {
      tr[k].on = !tr[k].on; e.currentTarget.classList.toggle('on', tr[k].on);
      $$('.row2,.range-row', el).forEach((x) => x.classList.toggle('off', !tr[k].on)); onChange(k, false);
    };
    $$('select', el).forEach((s) => (s.onchange = () => { tr[k][s.dataset.f] = +s.value; onChange(k, true); }));
    const r = $('input[type=range]', el);
    r.oninput = () => { tr[k].lines = +r.value; $('.v', el).textContent = r.value; };
    r.onchange = () => onChange(k, false);
    $$('[data-step]', el).forEach((b) => (b.onclick = () => {
      const nxt = Math.max(2, Math.min(30, (+tr[k].lines || 10) + +b.dataset.step));
      tr[k].lines = nxt; r.value = nxt; $('.v', el).textContent = nxt; onChange(k, false);
    }));
  });
}

function openWizard() {
  const s = st.settings;
  const c = st.cursor || { s: 18, a: 48 };     // الافتراضي: منتصف سورة الكهف
  wz = { step: 0, c: { ...c }, lines: s.linesPerDay, reverse: s.reverse, tracks: JSON.parse(JSON.stringify(s.tracks)) };
  $('#wiz').classList.remove('hidden');
  document.body.classList.add('wiz-open');
  renderWizard();
}
function closeWizard() { $('#wiz').classList.add('hidden'); document.body.classList.remove('wiz-open'); wz = null; }
function renderWizard() {
  const box = $('#wizIn'), n = wz.step;
  const dots = [0, 1, 2].map((i) => `<i class="${i === n ? 'on' : i < n ? 'ok' : ''}"></i>`).join('');
  let body = '';
  if (n === 0) {
    body = `<h2>📍 من أين تبدأ؟</h2><p class="note">اختر السورة والآية التي يبدأ منها حفظك الجديد (أو الصفحة والسطر من مصحف الأوقاف).</p>
      <div class="row2"><label class="mf">السورة<select class="inp" id="wS">${surahOpts(wz.c.s)}</select></label>
      <label class="mf">الآية<select class="inp" id="wA"></select></label></div>
      <div class="row2" style="margin-top:8px"><input class="inp" id="wP" type="number" min="1" max="612" placeholder="أو الصفحة" inputmode="numeric"><input class="inp" id="wL" type="number" min="1" max="15" placeholder="السطر" inputmode="numeric"></div>
      <div class="preview" id="wPrev"></div>`;
  } else if (n === 1) {
    body = `<h2>🎯 كم تحفظ يومياً؟</h2><p class="note">مع «الوقف الذكي»: لا تُقطع آية — يُكمل حتى نهايتها أو يقف عند أقرب نهاية آية.</p>
      <div class="bigstep"><button data-w="-1" aria-label="إنقاص">−</button><div><b id="wN">${wz.lines}</b><small>أسطر يومياً</small></div><button data-w="1" aria-label="زيادة">+</button></div>
      <label class="mf" style="margin-top:14px">اتجاه الحفظ</label>
      <div class="seg" id="wDir" style="margin:6px 0 0"><button data-v="0" class="${wz.reverse ? '' : 'on'}">من الفاتحة إلى الناس</button><button data-v="1" class="${wz.reverse ? 'on' : ''}">من الناس إلى الفاتحة</button></div>`;
  } else {
    body = `<h2>🧭 مسارا المراجعة</h2><p class="note">مراجعة يومية من جهتين لتثبيت محفوظك القديم. يمكنك تعديلها لاحقاً من ⚙️.</p><div id="wTr">${trackFormHTML(wz.tracks)}</div>`;
  }
  box.innerHTML = `<div class="wiz-top"><div class="dots">${dots}</div>${st.setupDone ? '<button class="fbtn" id="wX" aria-label="إغلاق">✕</button>' : ''}</div>
    ${body}
    <div class="wiz-nav">
      ${n > 0 ? '<button class="btn" id="wBack">‹ السابق</button>' : !st.setupDone ? '<button class="btn" id="wDemo">🧪 جرّب العرض التجريبي</button>' : ''}
      <button class="cta" id="wNext">${n < 2 ? 'التالي' : 'ابدأ رحلتي ✓'}</button>
    </div>`;

  if (n === 0) {
    const sel = $('#wS'), ay = $('#wA');
    const fill = () => { const N = M.surah(+sel.value).ayat; ay.innerHTML = Array.from({ length: N }, (_, i) => `<option value="${i + 1}">آية ${i + 1}</option>`).join(''); };
    fill(); ay.value = wz.c.a;
    const prev = () => {
      const p = +$('#wP').value, l = +$('#wL').value;
      const c = p >= 1 && p <= 612 ? M.ayahAtLine(M.idx(p, l >= 1 && l <= 15 ? l : 1)) : { s: +sel.value, a: +ay.value };
      if (c) wz.c = c;
      $('#wPrev').innerHTML = c ? paperHTML(M.buildWird(c, 2, true)) + `<div class="note">${M.describePos(c)}</div>` : '<div class="note">موضع غير صالح</div>';
    };
    sel.onchange = () => { fill(); $('#wP').value = ''; prev(); };
    ay.onchange = () => { $('#wP').value = ''; prev(); };
    $('#wP').oninput = prev; $('#wL').oninput = prev;
    prev();
  } else if (n === 1) {
    $$('[data-w]', box).forEach((b) => (b.onclick = () => { wz.lines = Math.min(6, Math.max(3, wz.lines + +b.dataset.w)); $('#wN').textContent = wz.lines; }));
    $$('#wDir button', box).forEach((b) => (b.onclick = () => { wz.reverse = b.dataset.v === '1'; $$('#wDir button').forEach((x) => x.classList.toggle('on', x === b)); }));
  } else bindTrackForm($('#wTr'), wz.tracks, () => {});

  $('#wX') && ($('#wX').onclick = closeWizard);
  $('#wBack') && ($('#wBack').onclick = () => { wz.step--; renderWizard(); });
  $('#wDemo') && ($('#wDemo').onclick = () => { seedDemo(); closeWizard(); curTab = null; renderAll(); initPlan(); });
  $('#wNext').onclick = () => { if (wz.step < 2) { wz.step++; renderWizard(); } else finishWizard(); };
}
function finishWizard() {
  if (st.demo) { const keep = st.settings; st = defaults(); st.settings = keep; }
  else if (st.segments.length && !confirm('تحديث الخطة ونقل موضع الحفظ إلى ' + M.describePos(wz.c) + '؟ (يبقى سجلّك ومراجعاتك)')) return;
  const old = st.settings.tracks;
  st.settings.linesPerDay = wz.lines; st.settings.reverse = wz.reverse; st.settings.tracks = wz.tracks;
  for (const k of ['asc', 'desc']) if (old[k].from !== wz.tracks[k].from || old[k].to !== wz.tracks[k].to || !st.tpos[k]) { st.tpos[k] = null; (st.thist ||= {})[k] = []; }
  st.cursor = wz.c; st.setupDone = true; st.since ||= T();
  persist(); closeWizard(); ahead = false; curTab = null;
  toast('جاهز — بسم الله نبدأ'); renderAll(); initPlan(); goWird();
}

/* ======================= الخطة والإعدادات ======================= */
function renderSyncBox() {
  const u = Sync.getUser();
  $('#syncBadge').textContent = u ? 'متصل ✓' : 'غير متصل';
  $('#syncLoggedOut').classList.toggle('hidden', !!u);
  $('#syncLoggedIn').classList.toggle('hidden', !u);
  if (u) {
    $('#syncUserEmail').textContent = u.email;
    const ts = Sync.lastSyncAt();
    $('#syncMeta').textContent = ts ? 'آخر مزامنة: ' + new Date(ts).toLocaleString('ar-LY') : 'لم تُرفع بيانات بعد';
  }
}

function renderPlan() {
  const s = st.settings;
  $('#posNow').textContent = M.describePos(st.cursor);
  $('#sLines').value = s.linesPerDay; $('#sLinesV').textContent = s.linesPerDay;
  $('#sNear').classList.toggle('on', s.nearReview);
  $('#sBlockDays').value = s.blockDays || 4; $('#sBlockDaysV').textContent = s.blockDays || 4;
  $('#sFarLines').value = s.far?.lines || 15; $('#sFarLinesV').textContent = s.far?.lines || 15;
  $('#sTracksThumn').classList.toggle('on', !!s.tracksByThumn);
  const f = farState(T());
  $('#reviewStats').innerHTML = f.poolLen
    ? `المراجعة البعيدة: <b>مفعّلة</b> (${f.poolLen} مقطعاً${f.dueLen ? ` · مستحق اليوم: <b>${f.dueLen}</b>` : ''})`
    : `المراجعة البعيدة: <b>${f.have} / ${f.need} سطراً</b> من الجزء ${f.juz} لتفعيلها`;
  $('#sBasmala').classList.toggle('on', s.basmala !== false);
  $$('#sDir button').forEach((b) => b.classList.toggle('on', +b.dataset.v === (s.reverse ? 1 : 0)));
  $$('#sPaper button').forEach((b) => b.classList.toggle('on', b.dataset.v === s.paper));
  $$('#sReader button').forEach((b) => b.classList.toggle('on', b.dataset.v === (player?.reader || s.reader || 'qaryou')));
  renderSyncBox();
}

/* v40: إعدادات منظّمة في أربع مجموعات (تبويبات) + وضع التضمين داخل «رحلتي» */
const EMBED = new URLSearchParams(location.search).get('embed');   // null | '' (كامل) | 'plan' (الإعدادات فقط)
const PLAN_GROUPS = [['save', 'الحفظ'], ['review', 'المراجعة'], ['audio', 'الصوت والمصحف'], ['data', 'الحساب والبيانات']];
let setPlanGroup = null;
function initPlanGroups() {
  const v = $('#v-plan'), stack = v && v.querySelector('.stack');
  if (!v || !stack || $('#planTabs')) return;
  const bar = document.createElement('div');
  bar.className = 'seg plan-tabs'; bar.id = 'planTabs'; bar.setAttribute('role', 'tablist');
  bar.innerHTML = PLAN_GROUPS.map(([k, l]) => `<button role="tab" data-pg="${k}">${l}</button>`).join('');
  stack.parentNode.insertBefore(bar, stack);
  const set = (k) => { v.dataset.pg = k; $$('#planTabs button').forEach((b) => b.classList.toggle('on', b.dataset.pg === k)); };
  setPlanGroup = set;
  bar.onclick = (e) => { const b = e.target.closest('button'); if (b) { set(b.dataset.pg); window.scrollTo({ top: 0 }); } };
  const pg = new URLSearchParams(location.search).get('pg');
  set(PLAN_GROUPS.some(([k]) => k === pg) ? pg : 'save');
}

function initPlan() {
  const sel = $('#pSurah'), ay = $('#pAyah');
  sel.innerHTML = M.surahs().map((x) => `<option value="${x.n}">${x.n}. ${x.name} (${x.ayat})</option>`).join('');
  const fillAyat = () => {
    const n = M.surah(+sel.value).ayat;
    ay.innerHTML = Array.from({ length: n }, (_, i) => `<option value="${i + 1}">آية ${i + 1}</option>`).join('');
  };
  if (st.cursor) { sel.value = st.cursor.s; fillAyat(); ay.value = st.cursor.a; } else { sel.value = st.settings.reverse ? 114 : 1; fillAyat(); }

  const target = () => {
    const p = +$('#pPage').value, l = +$('#pLine').value;
    if (p >= 1 && p <= 612) return M.ayahAtLine(M.idx(p, l >= 1 && l <= 15 ? l : 1));
    return { s: +sel.value, a: +ay.value };
  };
  const preview = () => {
    const c = target();
    if (!c) { $('#pPreview').outerHTML = paperHTML(null, { id: 'pPreview', empty: 'موضع غير صالح' }); return; }
    const w = M.buildWird(c, 2, true);
    $('#pPreview').outerHTML = paperHTML(w, { id: 'pPreview' });
    fillPaper($('#pPreview'), w, false);
  };
  sel.onchange = () => { fillAyat(); $('#pPage').value = ''; $('#pLine').value = ''; preview(); };
  ay.onchange = () => { $('#pPage').value = ''; $('#pLine').value = ''; preview(); };
  $('#pPage').oninput = preview; $('#pLine').oninput = preview;
  preview();

  $('#planSaveGo').onclick = () => {
    const c = target();
    if (!c) return toast('موضع غير صالح');
    if (st.demo) {
      const keep = st.settings;
      st = defaults();
      st.settings = keep;
    }
    st.cursor = c;
    st.setupDone = true;
    st.since ||= T();
    persist();
    ahead = false;
    curTab = null;
    renderAll();
    toast('تم حفظ التعديلات — بسم الله نبدأ ✓');
    goWird();
  };

  $('#sLines').oninput = (e) => { st.settings.linesPerDay = +e.target.value; $('#sLinesV').textContent = e.target.value; };
  $('#sLines').onchange = () => { persist(); renderWird(); };
  $('#sNear').onclick = () => { st.settings.nearReview = !st.settings.nearReview; persist(); curTab = null; renderAll(); };
  $('#sBlockDays').oninput = (e) => { st.settings.blockDays = +e.target.value; $('#sBlockDaysV').textContent = e.target.value; };
  $('#sBlockDays').onchange = () => { persist(); renderAll(); };
  $('#sFarLines').oninput = (e) => { st.settings.far = { ...(st.settings.far || {}), lines: +e.target.value }; $('#sFarLinesV').textContent = e.target.value; };
  $('#sFarLines').onchange = () => { persist(); renderAll(); };
  $('#sTracksThumn').onclick = () => { st.settings.tracksByThumn = !st.settings.tracksByThumn; persist(); renderAll(); renderPlan(); toast(st.settings.tracksByThumn ? 'تم تفعيل حدود الأثمان في الصاعدة والنازلة' : 'توقّف احترام الأثمان في الصاعدة والنازلة'); };
  $('#sBasmala').onclick = () => { st.settings.basmala = st.settings.basmala === false; persist(); player.basmala = st.settings.basmala !== false; player.calc?.(); player.render?.(); $('#sBasmala').classList.toggle('on', st.settings.basmala !== false); toast(st.settings.basmala !== false ? '🕌 ستُسمَع البسملة في بداية السورة' : 'لن تُسمَع البسملة'); };
  $$('#sDir button').forEach((b) => (b.onclick = () => { st.settings.reverse = b.dataset.v === '1'; persist(); renderAll(); }));
  $('#sReader').innerHTML = READERS.filter((r) => r.id !== 'local').map((r) => `<button data-v="${r.id}">${r.name}</button>`).join('');
  $$('#sReader button').forEach((b) => (b.onclick = () => { player.useReader(b.dataset.v); renderPlan(); toast('🎙 القارئ: ' + b.textContent); }));
  $$('#sPaper button').forEach((b) => (b.onclick = () => { st.settings.paper = b.dataset.v; persist(); renderAll(); preview(); }));
  $('#aiAsk').onclick = aiAsk;

  const creds = () => [$('#syncEmail').value.trim(), $('#syncPass').value];
  $('#syncInBtn').onclick = async () => {
    const [em, pw] = creds();
    if (!em || !pw) return toast('أدخل البريد الإلكتروني وكلمة المرور');
    try { await Sync.signIn(em, pw); renderSyncBox(); toast('تم تسجيل الدخول ✓'); }
    catch (e) { toast(e.message); }
  };
  $('#syncUpBtn').onclick = async () => {
    const [em, pw] = creds();
    if (!em || pw.length < 6) return toast('أدخل بريداً وكلمة مرور من 6 أحرف فأكثر');
    try {
      const r = await Sync.signUp(em, pw);
      renderSyncBox();
      toast(r.access_token ? 'تم إنشاء الحساب وتسجيل الدخول ✓' : 'تم إنشاء الحساب — فعّل رابط التأكيد في بريدك ثم سجل الدخول');
    } catch (e) { toast(e.message); }
  };
  $('#syncPushBtn').onclick = async () => {
    try { await Sync.push(st); renderSyncBox(); toast('تم رفع بياناتك للسحابة ✓'); }
    catch (e) { toast(e.message); }
  };
  $('#syncPullBtn').onclick = async () => {
    try {
      const row = await Sync.pull();
      if (!row?.data) return toast('لا توجد بيانات محفوظة في السحابة بعد');
      if (!confirm('استبدال بيانات هذا الجهاز بالنسخة السحابية؟')) return;
      st = row.data; save(st); ahead = false; curTab = null; renderAll(); toast('تمت المزامنة من السحابة ✓');
    } catch (e) { toast(e.message); }
  };
  $('#syncOutBtn').onclick = () => { Sync.signOut(); renderSyncBox(); toast('تم تسجيل الخروج'); };

  $('#trackForm').innerHTML = trackFormHTML(st.settings.tracks);
  bindTrackForm($('#trackForm'), st.settings.tracks, (k, reset) => {
    if (reset) { st.tpos[k] = null; (st.thist ||= {})[k] = []; toast('يبدأ المسار من ' + sName(st.settings.tracks[k].from)); }
    persist(); curTab = null; renderWird();
  });

  $('#exportBtn').onclick = () => {
    const blob = new Blob([JSON.stringify({ app: 'wirdi', exported: new Date().toISOString(), ...st, settings: { ...st.settings, geminiKey: '' } }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `wirdi-backup-${T()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $('#importBtn').onclick = () => $('#importFile').click();
  $('#importFile').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.v !== 1 || !Array.isArray(data.segments)) throw 0;
      if (!confirm('استبدال بياناتك الحالية بالنسخة المستوردة؟')) return;
      const { app, exported, ...rest } = data;
      localStorage.setItem('wirdi.v1', JSON.stringify({ ...rest, settings: { ...rest.settings, geminiKey: st.settings.geminiKey } }));
      st = load(); persist(); toast('تم الاستيراد'); curTab = null; renderAll(); initPlan();
    } catch (err) { toast('ملف غير صالح'); }
    e.target.value = '';
  };
  $('#resetBtn').onclick = () => {
    if (!confirm('مسح كل بياناتك (السجل، المحفوظ، الإعدادات) نهائياً من هذا الجهاز؟')) return;
    clear(); st = defaults(); persist(); ahead = false; curTab = null; renderAll(); initPlan(); openWizard();
  };
  $('#demoBtn').onclick = () => {
    if (!confirm('استبدال بياناتك ببيانات العرض التجريبي؟')) return;
    seedDemo(); ahead = false; curTab = null; renderAll(); initPlan(); switchTab('wird');
  };
  $('#wizBtn').onclick = openWizard;
}

/* ======================= تبويب: إحصائياتي ======================= */
function renderStats() {
  const lines = new Set(), ayat = new Set(), bySurah = {};
  for (const seg of st.segments) {
    segLines(seg).forEach((i) => lines.add(i));
    for (let a = seg.a0; a <= seg.a1; a++) {
      const k = seg.s + ':' + a;
      if (!ayat.has(k)) { ayat.add(k); bySurah[seg.s] = (bySurah[seg.s] || 0) + 1; }
    }
  }
  const rated = st.segments.filter((s) => s.lastQ);
  const mastery = rated.length ? Math.round((rated.filter((s) => s.lastQ === 'good').length / rated.length) * 100) : 0;
  const total = M.totalAyat();
  const khatm = (ayat.size / total) * 100;
  const daysDone = Object.values(st.log).filter((l) => l.done).length;
  const t = T(), ws = weekStart(t);

  // الوقت
  const tToday = st.time[t] || 0;
  let tWeek = 0, rWeek = 0;
  for (let i = 0; i < 7; i++) { const d = addDays(ws, i); tWeek += st.time[d] || 0; rWeek += st.repsDay[d] || 0; }
  const tAll = Object.values(st.time).reduce((a, b) => a + b, 0);
  const tDays = Object.values(st.time).filter((x) => x > 0).length;

  // أعمدة آخر 7 أيام (دقائق)
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6));
  const mx = Math.max(10, ...last7.map((d) => mins(st.time[d])));
  const bars = last7.map((d) => {
    const m = mins(st.time[d]), h = (m / mx) * 100;
    return `<div class="bc ${d === t ? 't' : ''}" title="${d}: ${m} دقيقة"><span class="bv">${m || ''}</span><i style="height:${Math.max(h, m ? 4 : 0)}%"></i><span class="bl">${fmtS.format(parse(d)).split('،')[0].split(' ')[0]}</span></div>`;
  }).join('');

  // خريطة النشاط: 12 أسبوعاً بدرجات حسب وقت الحفظ
  const start = addDays(ws, -7 * 11);
  let heat = '';
  for (let i = 0; i < 84; i++) {
    const d = addDays(start, i), m = mins(st.time[d]), dn = st.log[d]?.done;
    const lv = m >= 40 ? 4 : m >= 20 ? 3 : m >= 10 ? 2 : m > 0 || dn ? 1 : 0;
    heat += `<i class="l${lv} ${d === t ? 't' : ''} ${d > t ? 'f' : ''}" title="${d}${m ? ' · ' + m + ' د' : ''}${dn ? ' · منجز' : ''}"></i>`;
  }

  const C = 2 * Math.PI * 30;
  const ring = `<svg class="ring" viewBox="0 0 80 80"><circle class="rt" cx="40" cy="40" r="30" stroke-width="8" fill="none"/>
    <circle class="rv" cx="40" cy="40" r="30" stroke-width="8" fill="none" stroke-linecap="round" stroke-dasharray="${(mastery / 100) * C} ${C}" transform="rotate(-90 40 40)"/>
    <text x="40" y="46" text-anchor="middle" font-size="17" font-weight="800" font-family="IBM Plex Sans Arabic">${mastery}%</text></svg>`;

  // التكرارات لكل مقطع
  const repList = Object.entries(st.reps).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const rMax = repList[0]?.[1] || 1;
  const reps = repList.map(([k, n]) => `<div class="it"><div class="h">${keyLabel(k)}<span>${n} تكرار</span></div><div class="prog thin"><i style="width:${(n / rMax) * 100}%"></i></div></div>`).join('')
    || '<div class="note">اضغط زر العدّ في وضع التركيز مع كل قراءة لتظهر هنا.</div>';

  // مسارا المراجعة
  const trk = ['asc', 'desc'].map((k) => {
    const tr = st.settings.tracks[k];
    if (!tr.on) return '';
    const c = M.trackChunk(tr, st.tpos[k], tr.lines);
    return `<div class="it"><div class="h">${KIND[k].t}: ${sName(tr.from)} ← ${sName(tr.to)}<span>الدورة ${c.pos.cycle || 1} · ${c.pct}%</span></div><div class="prog thin"><i style="width:${Math.max(c.pct, 1)}%"></i></div><div class="note" style="margin-top:4px">اليوم: ${M.label(c.w)}</div></div>`;
  }).join('') || '<div class="note">المساران متوقفان — فعّلهما من ⚙️.</div>';

  const recent = Object.keys({ ...st.log, ...st.time }).sort().reverse().slice(0, 10).map((d) => {
    const lg = st.log[d] || { rated: {} }, seg = st.segments.find((s) => s.id === lg.seg);
    const r = Object.values(lg.rated || {});
    const g = r.filter((x) => x === 'good').length, wk = r.length - g;
    return `<div class="it"><span class="d">${fmtS.format(parse(d))}</span><span class="w">${seg ? M.label(seg) : lg.done ? 'مراجعة فقط' : '—'}</span>
      <span class="m">${st.time[d] ? '⏱ ' + dur(st.time[d]) : ''} ${st.repsDay[d] ? '· 🔁 ' + st.repsDay[d] : ''} ${r.length ? `· ✅${g} 🟠${wk}` : ''} ${lg.done ? '' : '⏳'}</span></div>`;
  }).join('') || '<div class="note">لا يوجد سجل بعد.</div>';

  const sp = Object.keys(bySurah).map(Number).sort((a, b) => a - b).map((n) => {
    const S = M.surah(n), p = Math.round((bySurah[n] / S.ayat) * 100);
    return `<div class="it"><div class="h">${S.name}<span>${bySurah[n]} / ${S.ayat} آية · ${p}%</span></div><div class="prog"><i style="width:${p}%"></i></div></div>`;
  }).join('') || '<div class="note">ابدأ الحفظ لتظهر السور هنا.</div>';

  $('#statsTop').innerHTML = `
      <div class="surface tile"><div class="k">🔥 الاستمرار</div><div class="n">${streak()}</div><div class="u">يوماً · الأفضل ${Math.max(st.bestStreak, streak())}</div></div>
      <div class="surface tile"><div class="k">⏱ وقت الحفظ اليوم</div><div class="n">${dur(tToday)}</div><div class="u">${st.repsDay[t] || 0} تكراراً اليوم</div></div>
      <div class="surface tile"><div class="k">📅 هذا الأسبوع</div><div class="n">${dur(tWeek)}</div><div class="u">${rWeek} تكراراً منذ السبت</div></div>
      <div class="surface tile"><div class="k">∑ الإجمالي</div><div class="n">${dur(tAll)}</div><div class="u">في ${tDays} يوماً · ${daysDone} يوم إنجاز</div></div>`;
  $('#statsBody').innerHTML = weekCardHTML() + `
    <div class="card surface">
      <div class="card-title"><h2>⏱ دقائق الحفظ · 7 أيام</h2><span class="meta">متوسط ${Math.round(last7.reduce((a, d) => a + mins(st.time[d]), 0) / 7)} د</span></div>
      <div class="bars">${bars}</div>
    </div>
    <div class="card surface">
      <div class="card-title"><h2>🗓 خريطة النشاط</h2><span class="meta">آخر 12 أسبوعاً</span></div>
      <div class="heat">${heat}</div>
      <div class="legend"><span>أقل</span><i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><span>أكثر</span><span style="margin-inline-start:auto"><i class="l0" style="outline:1.5px solid var(--accent)"></i> اليوم</span></div>
    </div>
    <div class="card surface surah-prog"><div class="card-title"><h2>🔁 التكرارات لكل مقطع</h2><span class="meta">الأكثر تكراراً</span></div>${reps}</div>
    <div class="card surface">
      <div class="card-title"><h2>📖 المحفوظ</h2><span class="meta">${khatm.toFixed(2)}% من الختمة</span></div>
      <div class="mini-tiles">
        <div><b>${lines.size}</b><small>سطراً</small></div><div><b>${(lines.size / 15).toFixed(1)}</b><small>صفحة</small></div><div><b>${ayat.size}</b><small>آية</small></div><div>${ring}<small>الإتقان</small></div>
      </div>
      <div class="prog"><i style="width:${Math.max(khatm, 0.6)}%"></i></div>
      <div class="note">رواية قالون — عدّ المدني الأول (${total} آية)</div>
    </div>
    <div class="card surface surah-prog"><div class="card-title"><h2>🕌 التقدّم في كل سورة</h2></div>${sp}</div>
    <div class="card surface surah-prog"><div class="card-title"><h2>🧭 مسارا المراجعة</h2></div>${trk}</div>
    <div class="card surface"><div class="card-title"><h2>آخر الأيام</h2></div><div class="loglist">${recent}</div></div>`;
}

/* ======================= التنقل ======================= */
function goWird() {
  switchTab('wird');
  if (EMBED === 'plan' && window.parent && window.parent !== window) {
    try { window.parent.postMessage({ type: 'wirdi-go-wird' }, '*'); } catch (e) { /* */ }
  }
}
function switchTab(tab) {
  if (tab === 'wird') lastTab = 'wird';
  closeDrawer();
  document.body.dataset.tab = tab;
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'v-' + tab));
  $$('#modules [data-mod]').forEach((b) => b.classList.toggle('on', b.dataset.mod === tab));
  $$('#bnav [data-bn]').forEach((b) => b.classList.toggle('on', b.dataset.bn === tab));
  if (tab === 'stats') { renderStats(); $('#wkImg').onclick = weekImage; $('#wkPrint').onclick = weekPrint; }
  if (tab === 'road') renderRoad();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function renderAll() {
  renderHeader(); renderWeek(); renderWird(); renderPlan();
  if ($('#v-stats').classList.contains('active')) { renderStats(); $('#wkImg').onclick = weekImage; $('#wkPrint').onclick = weekPrint; }
  if ($('#v-road').classList.contains('active')) renderRoad();
}

/* ---- الوضع النهاري/الليلي: يُحفظ في wirdi.theme، وورق المصحف يتبعه ---- */
const theme = () => document.documentElement.dataset.theme || 'light';
function setTheme(t, silent) {
  document.documentElement.dataset.theme = t;
  localStorage.setItem('wirdi.theme', t);
  $('meta[name=theme-color]').content = t === 'dark' ? '#121212' : '#f6f6f6';
  st.settings.paper = t === 'dark' ? 'night' : 'beige';
  persist();
  if (!silent) { renderAll(); if (F.open) renderFocus(); toast(t === 'dark' ? 'الوضع الليلي 🌙' : 'الوضع النهاري ☀️'); }
}

/* ======================= الترحيل التلقائي المرن ======================= */
// يوم فائت دون إتمام: لا قفل ولا تصفير للاستمرار. يُوزَّع ما فات (أسطر الحفظ والمراجعة) بالتساوي على اليوم والغد،
// بحدّ أقصى ضعف الكمية اليومية لكل يوم. الموضع نفسه لا يضيع لأن الحفظ يتقدّم بالمؤشر لا بالتاريخ.
function rollover() {
  if (!st.setupDone || (st.cursor == null && !st.segments.length)) return;
  const t = T();
  st.carry ||= {}; st.graced ||= {};
  // أيام فائتة قُيِّم بعض مهامها فقط: يُثبَّت ما قُيِّم (الجديد/الصاعد…) ويبقى الباقي كما هو، قبل حساب الترحيل
  {
    const S0 = st.settings, d2x = addDays(t, 1);
    const part = Object.keys(st.log).filter((x) => x < t && diffDays(t, x) <= 60 && !st.log[x].done && !st.log[x].partial &&
      (st.log[x].q || Object.keys(st.log[x].rated || {}).some((k) => st.log[x].rated[k]))).sort();
    for (const x of part) {
      const wasGraced = !!st.graced[x], lx = st.log[x], D0 = dayItems(x);
      commitDay(D0, x, true);
      st.graced[x] = true;
      if (wasGraced) {   // سبق أن رُحِّل عنه «فائت»: نسحب ما رُحِّل عن المهام المُنجزة لئلا يتضاعف الورد
        const base0 = { new: S0.linesPerDay, asc: S0.tracks.asc.on ? S0.tracks.asc.lines : 0, desc: S0.tracks.desc.on ? S0.tracks.desc.lines : 0 };
        const done0 = { new: !!lx.q, asc: !!lx.rated?.asc, desc: !!lx.rated?.desc };
        for (const k of ['new', 'asc', 'desc']) {
          if (!done0[k] || !base0[k]) continue;
          const h1 = Math.ceil(base0[k] / 2), h2 = base0[k] - h1;
          for (const [day, v] of [[t, h1], [d2x, h2]]) if (st.carry[day]?.[k]) st.carry[day][k] = Math.max(0, st.carry[day][k] - v);
        }
      }
    }
    if (part.length) persist();
  }
  for (const k of Object.keys(st.carry)) if (k < t) delete st.carry[k];
  let d = st.since || Object.keys(st.log).sort()[0];
  if (!d) { st.since = t; persist(); return; }
  if (diffDays(t, d) > 60) d = addDays(t, -60);
  const missed = [];
  for (; d < t; d = addDays(d, 1)) if (!st.log[d]?.done && !st.graced[d]) missed.push(d);
  if (!missed.length) { persist(); return; }
  const n = missed.length, d2 = addDays(t, 1), S = st.settings;
  const base = { new: st.cursor ? S.linesPerDay : 0, asc: S.tracks.asc.on ? S.tracks.asc.lines : 0, desc: S.tracks.desc.on ? S.tracks.desc.lines : 0 };
  const add = (day, k, v) => { const c = (st.carry[day] ||= {}); c[k] = Math.min(base[k], (c[k] || 0) + v); };
  for (const k of ['new', 'asc', 'desc']) {
    if (!base[k]) continue;
    const owe = base[k] * n, h1 = Math.ceil(owe / 2), h2 = owe - h1;
    add(t, k, h1);
    if (h2 > 0) add(d2, k, h2);
  }
  missed.forEach((x) => (st.graced[x] = true));
  persist();
  setTimeout(() => toast(`🌿 فاتك ورد ${n === 1 ? 'يوم' : n === 2 ? 'يومين' : n <= 10 ? n + ' أيام' : n + ' يوماً'} — وُزّع الباقي على اليوم والغد بهدوء`), 700);
}

/* ======================= رفيق الطريق: قائمة تشغيل الورد ======================= */
const R = { on: false, q: [], i: 0, rep: 0 };
function roadQueue() {
  const D = dayItems(viewDate());
  return TABS.flatMap((k) => (D.parts[k] || []).map((p) => ({ k, item: p.item, role: p.role })));
}
function renderRoad() {
  const reps = st.settings.roadReps || 3;
  $$('#roadReps button').forEach((b) => b.classList.toggle('on', +b.dataset.v === reps));
  const q = R.on ? R.q : roadQueue();
  $('#roadMeta').textContent = q.length ? `${q.length} مقاطع · ×${reps} لكل مقطع` : '';
  $('#roadList').innerHTML = q.length
    ? q.map((x, j) => `<div class="rl ${R.on && j === R.i ? 'on' : ''} ${R.on && j < R.i ? 'ok' : ''}"><span class="qi qd-${x.k}">${R.on && j < R.i ? '✓' : KIND[x.k].ico}</span><b>${KIND[x.k].t}${roleTag(x)}</b><small>${short(x.item)}</small></div>`).join('')
    : '<div class="note">لا يوجد ورد لليوم بعد — ابدأ من «وردي».</div>';
  const playing = R.on && !player.a.paused;
  $('#roadIco').textContent = playing ? '❚❚' : '▶';
  $('#roadBtnT').textContent = !R.on ? 'شغّل ورد اليوم' : playing ? 'إيقاف مؤقت' : 'متابعة';
  $('#roadPlay').classList.toggle('on', playing);
  $('#roadPlay').disabled = !q.length;
  const cur = R.on ? R.q[R.i] : null;
  $('#roadNow').innerHTML = cur ? `<b>${KIND[cur.k].t}${roleTag(cur)}</b> · ${M.label(cur.item)}<span>التكرار ${Math.min(R.rep + 1, reps)} من ${reps} · المقطع ${R.i + 1} من ${R.q.length}${HL.k ? ' · الآية ' + HL.k : ''}</span>` : '';
  ['#roadPrev', '#roadNext', '#roadStop'].forEach((id) => ($(id).disabled = !R.on));
}
const roleTag = (x) => (x.k === 'new' || x.role === 'far' ? '' : ` · ${ROLE[x.role]}`);
function roadLoad() { const x = R.q[R.i]; player.load(x.item, { main: sName(x.item.s), sub: '' }); }
function roadStart() {
  if (RD.open) closeReader();
  R.q = roadQueue();
  if (!R.q.length) return toast('لا يوجد ورد لليوم');
  R.on = true; R.i = 0; R.rep = 0;
  player.onEnd = roadEnd; player.onTrack = (d) => roadSkip(d);
  roadLoad(); player.playFromStart(); renderRoad();
}
/** نهاية المقطع: تكرار حتى العدد المختار ثم المقطع التالي تلقائياً */
function roadEnd() {
  R.rep++;
  if (R.rep < (st.settings.roadReps || 3)) {
    player.a.currentTime = player.rng.rs;
    if (player.a.paused) player.a.play().catch(() => {});
    renderRoad(); return true;
  }
  return roadSkip(1);
}
function roadSkip(d) {
  if (!R.on) return false;
  const j = R.i + d;
  if (j < 0) { R.rep = 0; player.playFromStart(); renderRoad(); return true; }
  if (j >= R.q.length) { roadStop(); toast('اكتمل سماع ورد اليوم 🌿'); return true; }
  R.i = j; R.rep = 0; roadLoad(); player.playFromStart(); renderRoad();
  return true;
}
function roadStop() {
  if (!R.on) return;
  R.on = false; player.onEnd = null; player.onTrack = null; player.a.pause();
  renderRoad(); renderWird();
}

/* ======================= المصحف الكامل: فهرس + قارئ ======================= */
const RD = { open: false, p: 1, playing: false, follow: true };
function renderIndex() {
  const q = ($('#idxQ').value || '').trim().replace(/^سورة\s*/, '');
  const list = M.surahs().filter((x) => !q || x.name.includes(q) || x.name.replace(/^ال/, '').includes(q.replace(/^ال/, '')) || String(x.n) === q);
  $('#sGrid').innerHTML = list.map((x) => `<button class="sc" data-s="${x.n}"><span class="sn">${x.n}</span><b>${x.name}</b><small>${x.ayat} آية · ص ${x.p}</small></button>`).join('')
    || '<div class="note">لا نتائج</div>';
}
/** اسم الصفحة: السورة التي يبدأ عنوانها فيها (إن وُجدت)، وإلا سورة أول سطر */
function surahOnPage(p) {
  let first = null, titled = null;
  for (let l = 1; l <= M.LPP; l++) {
    const r = M.line(M.idx(p, l));
    if (!r || !r[0]) continue;
    if (first == null) first = r[1];
    if (r[0] === 1 && titled == null) titled = r[1];
  }
  return titled || first || 1;
}
function readerPageHTML(p) {
  const night = st.settings.paper === 'night';
  return `<div class="paper img ${night ? 'night' : ''}" id="rPaper" data-page="${p}"><span class="loc">ص ${p}</span>${FZC}<div class="pzoom"><div class="pinner">${pageLines(p, night, () => true)}</div></div></div>`;
}
function fillReaderPage() { paintHL(); }
function openReader(p, s) {
  if (R.on) roadStop();
  if (F.open) closeFocus();
  player.a.pause();
  RD.open = true; RD.playing = false; RD.follow = true; RD.s = s || null;
  RD.p = Math.min(612, Math.max(1, +p || 1));
  renderReader();
  $('#reader').classList.remove('hidden');
  document.body.classList.add('focus-open');
  if (s) toast(`${sName(s)} — المس أي آية لتشغيلها، أو ▶ من أول الصفحة`);
}
function renderReader() {
  $('#rBody').innerHTML = readerPageHTML(RD.p);
  $('#rPg').textContent = `${sName(surahOnPage(RD.p))} · ${RD.p}`;
  $('#rNext').disabled = RD.p >= 612; $('#rPrev').disabled = RD.p <= 1;
  rPlayDraw(); fillReaderPage(RD.p);
  prefetchPages([RD.p + 1, RD.p - 1, RD.p + 2].filter((p) => p >= 1 && p <= 612));
}
function rPlayDraw() { $('#rPlay').textContent = RD.playing && !player.a.paused ? '❚❚' : '▶'; }
function readerPage(d) {
  const p = Math.min(612, Math.max(1, RD.p + d));
  if (p !== RD.p) { RD.p = p; RD.follow = false; renderReader(); }
}
/** تشغيل متواصل من آية إلى آخر السورة، ثم السورة التالية تلقائياً */
function readerPlayFrom(s, a) {
  RD.playing = true; RD.follow = true;
  player.onEnd = readerEnd; player.onTrack = null;
  player.load({ s, a0: a, a1: M.surah(s).ayat }, { main: sName(s), sub: '' });
  player.playFromStart();
}
function readerEnd() {
  const s = player.item.s;
  if (s < 114) { readerPlayFrom(s + 1, 1); return true; }
  player.a.pause(); toast('خُتم المصحف سماعاً 🌿'); return true;
}
function readerToggle() {
  if (RD.playing && player.item) { RD.follow = true; return player.toggle(); }
  if (RD.s && RD.p === M.surah(RD.s).p) return readerPlayFrom(RD.s, 1);   // فُتحت من الفهرس ← من أول السورة المختارة
  for (let l = 1; l <= M.LPP; l++) {
    const r = M.line(M.idx(RD.p, l));
    if (r && r[0] === 3) return readerPlayFrom(r[1], r[2]);       // الآية الجارية في أول سطر نصّي
  }
}
function closeReader() {
  if (!RD.open) return;
  RD.open = false; RD.playing = false;
  player.onEnd = null; player.a.pause();
  $('#reader').classList.add('hidden');
  document.body.classList.remove('focus-open');
  renderWird();
}
function initRoad() {
  $('#roadPlay').onclick = () => { if (!R.on) roadStart(); else player.toggle(); };
  $('#roadNext').onclick = () => roadSkip(1);
  $('#roadPrev').onclick = () => roadSkip(-1);
  $('#roadStop').onclick = roadStop;
  $$('#roadReps button').forEach((b) => (b.onclick = () => { st.settings.roadReps = +b.dataset.v; persist(); renderRoad(); }));
  $('#idxQ').oninput = renderIndex;
  const go = () => { const p = +$('#idxPage').value; if (p >= 1 && p <= 612) openReader(p); else toast('أدخل صفحة من 1 إلى 612'); };
  $('#idxGo').onclick = go;
  $('#idxPage').onkeydown = (e) => { if (e.key === 'Enter') go(); };
  $('#sGrid').onclick = (e) => { const b = e.target.closest('[data-s]'); if (b) { const x = M.surah(+b.dataset.s); openReader(x.p, x.n); } };
  renderIndex();
  // القارئ
  $('#rClose').onclick = closeReader;
  $('#rNext').onclick = () => readerPage(1);
  $('#rPrev').onclick = () => readerPage(-1);
  $('#rPlay').onclick = readerToggle;
  let sx = null, sy = 0, moved = false;
  $('#rBody').addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; moved = false; });
  $('#rBody').addEventListener('pointerup', (e) => {
    if (sx == null) return;
    const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { moved = true; readerPage(dx > 0 ? 1 : -1); }
  });
  // لمس أي آية ← تشغيل من الآية التي تحت الإصبع
  $('#rBody').addEventListener('click', (e) => {
    if (moved) { moved = false; return; }
    const w = e.target.closest('.lnw[data-i]'); if (!w) return;
    const rc = w.getBoundingClientRect(), hit = ayahAtPoint(+w.dataset.i, ((e.clientX - rc.left) / rc.width) * 1120);
    if (hit) readerPlayFrom(hit.s, hit.a);
  });
}

/* ======================= ملخص الإنجاز الأسبوعي ======================= */
function weekSummary() {
  const t = T(), ws = weekStart(t);
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i)).filter((d) => d <= t);
  const inW = (d) => d >= ws && d <= t;
  const mem = st.segments.filter((s) => inW(s.date));
  const rv = new Map();
  st.ratings.filter((r) => inW(r.date) && r.kind !== 'new' && r.s).forEach((r) => rv.set(r.date + ':' + r.s + ':' + r.a0, r));
  days.forEach((d) => Object.values(st.log[d]?.tr || {}).forEach((x) => rv.set(d + ':' + x.s + ':' + x.a0, x)));
  const rvl = [...rv.values()];
  const names = (arr) => [...new Set(arr.map((x) => x.s))].sort((a, b) => a - b).map(sName);
  return {
    ws, t,
    memAyat: mem.reduce((a, s) => a + (s.a1 - s.a0 + 1), 0), memSur: names(mem),
    rvAyat: rvl.reduce((a, x) => a + (x.a1 - x.a0 + 1), 0), rvSur: names(rvl),
    reps: days.reduce((a, d) => a + (st.repsDay[d] || 0), 0),
    sec: days.reduce((a, d) => a + (st.time[d] || 0), 0),
    done: days.filter((d) => st.log[d]?.done).length, streak: streak(),
  };
}
function weekCardHTML() {
  const w = weekSummary(), list = (a) => (a.length ? a.join('، ') : '—');
  return `<div class="card surface wide wk" id="weekCard">
    <div class="card-title"><h2>🗓 ملخص الإنجاز الأسبوعي</h2><span class="meta">${fmtS.format(parse(w.ws))} – ${fmtS.format(parse(w.t))}</span></div>
    <div class="wk-grid">
      <div class="wk-i"><b>${w.memAyat}</b><small>آية محفوظة</small><em>${list(w.memSur)}</em></div>
      <div class="wk-i"><b>${w.rvAyat}</b><small>آية مراجَعة</small><em>${list(w.rvSur)}</em></div>
      <div class="wk-i"><b>${w.reps}</b><small>تكراراً</small></div>
      <div class="wk-i"><b>${dur(w.sec)}</b><small>وقت الحفظ المتراكم</small></div>
      <div class="wk-i"><b>${w.streak}</b><small>أيام الاستمرار</small></div>
      <div class="wk-i"><b>${w.done}/7</b><small>أيام الإنجاز</small></div>
    </div>
    <div class="tools noprint"><button class="btn" id="wkImg">🖼 حفظ كصورة</button><button class="btn" id="wkPrint">🖨 طباعة</button></div>
  </div>`;
}
/** صورة PNG نظيفة للبطاقة (Canvas — بلا مكتبات) */
async function weekImage() {
  const w = weekSummary(), W = 1080, H = 1350, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  try { await document.fonts.load('700 40px "IBM Plex Sans Arabic"'); await document.fonts.load('600 30px "IBM Plex Sans Arabic"'); } catch (e) { /* خط النظام */ }
  const dark = theme() === 'dark';
  const C = dark ? { bg: '#121212', card: '#1c1c1c', box: '#242424', ink: '#f2f2f2', mut: '#a3a3a3', acc: '#f2582f' }
    : { bg: '#f6f6f6', card: '#ffffff', box: '#f3f3f3', ink: '#212121', mut: '#666666', acc: '#f2582f' };
  const rr = (X, Y, w2, h2, r, fill) => { x.beginPath(); x.roundRect(X, Y, w2, h2, r); x.fillStyle = fill; x.fill(); };
  const F = (wt, sz) => `${wt} ${sz}px "IBM Plex Sans Arabic", "Segoe UI", sans-serif`;
  x.fillStyle = C.bg; x.fillRect(0, 0, W, H);
  rr(60, 60, W - 120, H - 120, 48, C.card);
  x.direction = 'rtl'; x.textAlign = 'right';
  x.fillStyle = C.acc; x.font = F(800, 34); x.fillText('وِرْدي', W - 120, 150);
  x.fillStyle = C.ink; x.font = F(800, 62); x.fillText('ملخص الإنجاز الأسبوعي', W - 120, 245);
  x.fillStyle = C.mut; x.font = F(600, 32); x.fillText(`${fmtS.format(parse(w.ws))} – ${fmtS.format(parse(w.t))}`, W - 120, 300);
  const cells = [
    [w.memAyat, 'آية محفوظة', w.memSur.join('، ')], [w.rvAyat, 'آية مراجَعة', w.rvSur.join('، ')],
    [w.reps, 'تكراراً', ''], [dur(w.sec), 'وقت الحفظ', ''],
    [w.streak, 'أيام الاستمرار', ''], [`${w.done}/7`, 'أيام الإنجاز', ''],
  ];
  const cw = (W - 240 - 30) / 2, ch = 230;
  cells.forEach(([v, k, sub], j) => {
    const col = j % 2, row = Math.floor(j / 2);
    const X = W - 120 - cw - col * (cw + 30), Y = 360 + row * (ch + 30);
    rr(X, Y, cw, ch, 32, C.box);
    x.fillStyle = C.ink; x.font = F(800, 72); x.fillText(String(v), X + cw - 36, Y + 105);
    x.fillStyle = C.mut; x.font = F(700, 32); x.fillText(k, X + cw - 36, Y + 155);
    if (sub) { x.fillStyle = C.acc; x.font = F(600, 26); let s2 = sub; while (x.measureText(s2).width > cw - 60 && s2.length > 4) s2 = s2.slice(0, -2); x.fillText(s2 === sub ? sub : s2 + '…', X + cw - 36, Y + 198); }
  });
  x.fillStyle = C.mut; x.font = F(600, 26); x.textAlign = 'center';
  x.fillText('مصحف الأوقاف الليبية — رواية قالون عن نافع', W / 2, H - 110);
  c.toBlob((b) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `wirdi-week-${w.ws}.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }, 'image/png');
}
function weekPrint() {
  document.body.classList.add('print-week');
  const off = () => { document.body.classList.remove('print-week'); removeEventListener('afterprint', off); };
  addEventListener('afterprint', off);
  window.print();
}

/* ======================= الإقلاع ======================= */
async function boot() {
  try { await M.loadMushaf(); }
  catch (e) { $('#wirdCard').innerHTML = `<div class="done-box"><div class="big">⚠️</div><h3>تعذّر تحميل بيانات المصحف</h3><p>شغّل التطبيق عبر خادم (لا تفتح الملف مباشرة).</p></div>`; return; }
  st = load() || defaults();
  if (typeof st.cursor === 'number') { st.cursor = M.ayahAtLine(st.cursor); persist(); }   // ترحيل قديم

  player = new Player($('#player'), $('#pmini'), {
    getAB: (k) => (k ? st.ab[k] : null),
    setAB: (k, v) => { if (!k) return; if (v) st.ab[k] = v; else delete st.ab[k]; persist(); },
    onSpeed: (v) => { st.settings.speed = v; persist(); },
    onReader: (id) => { st.settings.reader = id; persist(); },
    onEcho: (e) => { st.settings.echo = e; persist(); },
    onMini: (v) => { st.settings.playerMini = v; persist(); },
    lengths: (s) => M.ayahLengths(s),
    ayatCount: (s) => M.surah(s).ayat,
    onAyah,
    onPlay: () => { abPlayDraw(); if (F.open) fPlayDraw(); if (R.on) renderRoad(); if (RD.open) rPlayDraw(); },
    onLoop: () => F.open && fPlayDraw(),
    toast,
  });
  player.setSpeed(st.settings.speed);
  player.setReader(st.settings.reader);
  player.basmala = st.settings.basmala !== false;
  if (st.settings.echo) player.setEcho(st.settings.echo.on, st.settings.echo.amt);   // يُبنى الصدى فعلياً مع أول تشغيل
  player.setMini(!!st.settings.playerMini);

  // الوضع المحفوظ (أو تفضيل النظام) يُطبَّق قبل أول رسم؛ ورق المصحف يتبعه
  if (st.settings.paper !== (theme() === 'dark' ? 'night' : 'beige') && localStorage.getItem('wirdi.theme')) setTheme(theme(), true);
  $('#themeBtn').onclick = () => setTheme(theme() === 'dark' ? 'light' : 'dark');
  $('#hStats').onclick = () => switchTab('stats');
  $$('#bnav [data-bn]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.bn;
    if (k !== 'mushaf') return switchTab(k);
    switchTab('road');
    $$('#bnav [data-bn]').forEach((x) => x.classList.toggle('on', x === b));
    setTimeout(() => $('#sGrid')?.closest('.card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }));
  $('#menuBtn').onclick = openDrawer;
  initMut();
  matchMedia('(max-width:999px)').addEventListener('change', placeSide);
  $('#abPlay').onclick = () => player.toggle();
  $('#abGood').onclick = () => $('#wirdCard [data-rate=good], #drTask [data-rate=good]')?.click();   // v40: على الجوال تُنقل البطاقة إلى #drTask
  $('#abWeak').onclick = () => $('#wirdCard [data-rate=weak], #drTask [data-rate=weak]')?.click();
  applyFz();
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-fz]'); if (b) { e.stopPropagation(); stepFz(+b.dataset.fz); } }, true);
  $('#drClose').onclick = closeDrawer;
  $('#drawer').onclick = (e) => { if (e.target.id === 'drawer') closeDrawer(); };
  $$('#drawer [data-go], #homeStats [data-go]').forEach((b) => (b.onclick = () => {
    const g = b.dataset.go;
    if (g === 'theme') { setTheme(theme() === 'dark' ? 'light' : 'dark'); return; }
    switchTab(g);
  }));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });
  $$('[data-open=plan]').forEach((b) => (b.onclick = () => switchTab('plan')));
  $$('[data-back]').forEach((b) => (b.onclick = () => switchTab('wird')));
  initPlan();
  initPlanGroups();
  if (EMBED === 'plan') switchTab('plan');
  initFocus();
  initRoad();
  rollover();
  renderAll();
  if (EMBED !== 'plan' && !st.setupDone) openWizard();

  // اختصارات لوحة المفاتيح
  document.addEventListener('keydown', (e) => {
    if (e.target.closest?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (RD.open) {
      if (k === 'escape') closeReader();
      else if (k === ' ') { e.preventDefault(); readerToggle(); }
      else if (k === 'arrowleft' || k === 'pagedown') { e.preventDefault(); readerPage(1); }
      else if (k === 'arrowright' || k === 'pageup') { e.preventDefault(); readerPage(-1); }
      return;
    }
    if (F.open) {
      if (k === ' ' || k === 'enter' || k === '+' || k === '=') { e.preventDefault(); tapAdd(); }
      else if (k === 'escape') closeFocus();
      else if (k === 'p' || k === 'ح') { e.preventDefault(); player.toggle(); }
      else if (k === 'a' || k === 'ش') { e.preventDefault(); setAud(!F.aud); }
      else if (k === 'arrowleft' || k === 'pagedown') { e.preventDefault(); fPage(1); }
      else if (k === 'arrowright' || k === 'pageup') { e.preventDefault(); fPage(-1); }
      return;
    }
    if (wz) return;
    if (k === 'f' || k === 'ب') { e.preventDefault(); openFocus(); }
    else if (k === ' ' && !e.target.closest?.('button')) { e.preventDefault(); player.toggle(); }
  });

  // يوم جديد أثناء فتح التطبيق + ساعة التركيز تتوقف عند الإخفاء وتُكمل عند العودة
  let lastDay = T();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { clockFlush(); clockStop(); return; }
    if (F.open) clockStart();
    if (T() !== lastDay) { lastDay = T(); ahead = false; curTab = null; rollover(); renderAll(); }
  });
  window.addEventListener('pagehide', () => { clockFlush(); });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
boot();
