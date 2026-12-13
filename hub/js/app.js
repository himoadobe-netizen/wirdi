/* رحلتي — تطبيق أقسام: الرئيسية · الفيديوهات (سلاسل يوتيوب) · المهم · التمارين (قريباً) · وِرْدي (رابط).
   التقدّم محفوظ على الجهاز (localStorage). لا يُرفع أي فيديو: التطبيق يفتح يوتيوب مباشرة. */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const KEY = 'hub.v1';
const WIRD_URL = 'https://wirdi-himo.netlify.app';

/* ---------- أيقونات ---------- */
const P = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  play: '<rect x="3" y="5" width="18" height="14" rx="3.5"/><path d="M10.2 9.4v5.2l4.4-2.6z"/>',
  list: '<path d="M9.5 6H20M9.5 12H20M9.5 18H20"/><path d="M3.5 6l1.3 1.3L7 5M3.5 12l1.3 1.3L7 11M3.5 18l1.3 1.3L7 17"/>',
  dumb: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
  book: '<path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z"/><path d="M12 6.5v13"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  back: '<path d="M9 5l7 7-7 7"/>',
  moon: '<path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
};
const ico = (k, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[k] || ''}</svg>`;
const PLAYTRI = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- الحالة ---------- */
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let S = (() => { try { return Object.assign({ done: {}, manual: {} }, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return { done: {}, manual: {} }; } })();
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
let DATA = { series: [] };
const series = (id) => DATA.series.find((s) => s.id === id);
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

/* ---------- المهام (قابلة للتوسّع: كل قسم يضيف مهامه هنا) ---------- */
function tasks() {
  const out = [];
  for (const s of DATA.series) {
    const st = stats(s);
    out.push({ id: 'v-' + s.id, sec: 'الفيديوهات', ico: s.icon === 'heart' ? 'heart' : 'bolt', title: s.title, sub: st.next ? st.next.t : 'اكتملت السلسلة 🎉', done: st.doneToday > 0 || !st.next, sid: s.id, eid: st.next && st.next.id, kind: 'video' });
  }
  out.push({ id: 'wird', sec: 'وِرْدي', ico: 'book', title: 'ورد اليوم', sub: 'افتح وِرْدي وأتمّ وردك', done: !!S.manual[today() + ':wird'], kind: 'wird' });
  return out;
}
const pendingCount = () => tasks().filter((t) => !t.done).length;

/* ---------- مكوّنات ---------- */
const thumb = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
const ytUrl = (s, id) => `https://www.youtube.com/watch?v=${id}&list=${s.playlist}`;
function ring(done, total) {
  const C = 2 * Math.PI * 22, f = total ? done / total : 0;
  return `<div class="ring"><svg viewBox="0 0 54 54"><circle class="tr" cx="27" cy="27" r="22"/><circle class="fg" cx="27" cy="27" r="22" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - f)).toFixed(1)}"/></svg><b>${done}/${total}</b></div>`;
}
function secIcons(active) {
  const p = pendingCount();
  const it = [
    { k: 'wird', l: 'وِردي', i: 'book', ext: true },
    { k: 'videos', l: 'الفيديوهات', i: 'play', href: '#/videos' },
    { k: 'muhim', l: 'المهم', i: 'list', href: '#/muhim', bd: p },
    { k: 'tamreen', l: 'التمارين', i: 'dumb', href: '#/tamreen', soon: true },
  ];
  return `<div class="sec-icons">${it.map((x) => `<button class="si ${active === x.k ? 'on' : ''} ${x.soon ? 'dim' : ''}" data-act="${x.ext ? 'wird' : 'go'}" data-href="${x.href || ''}">
    <span class="c">${ico(x.i)}</span><span class="l">${x.l}</span>${x.bd ? `<span class="bd">${x.bd}</span>` : ''}${x.soon ? '<span class="soon">قريباً</span>' : ''}</button>`).join('')}</div>`;
}
function seriesCard(s, tag = 'button') {
  const st = stats(s);
  return `<${tag} class="${tag === 'button' ? 'scard' : 'sl'}" data-act="go" data-href="#/s/${s.id}">
    <div class="sc-h"><span class="sc-i">${ico(s.icon)}</span><span class="sc-n"><b>${esc(s.title)}</b><small>${esc(s.channel)}</small></span>
      ${st.doneToday ? '<span class="chip ok">✓ اليوم</span>' : ''}</div>
    <div class="bar"><i style="width:${st.pct}%"></i></div>
    <div class="sc-f"><span><b>${st.n}</b> من ${st.total}</span><span>${st.pct}%</span></div>
    ${st.next ? `<div class="sc-next"><small>${st.doneToday ? 'التالي' : 'فيديو اليوم'}</small>${esc(st.next.t)}</div>` : '<div class="sc-next"><small>🎉</small>أنهيت السلسلة كاملة</div>'}
  </${tag}>`;
}
function promoCard() {
  const cand = DATA.series.map((s) => ({ s, st: stats(s) })).filter((x) => x.st.next);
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
function topBar(title, meta, back) {
  return `<header class="top">${back ? `<button class="icon-btn" data-act="go" data-href="${back}" aria-label="رجوع">${ico('back')}</button>` : ''}
    <h1>${esc(title)}</h1>${meta ? `<span class="meta">${esc(meta)}</span>` : ''}${themeBtn()}</header>`;
}
const themeBtn = () => `<button class="icon-btn" data-act="theme" aria-label="الوضع النهاري/الليلي">${ico(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')}</button>`;

/* ---------- الصفحات ---------- */
function viewHome() {
  const t = tasks(), pend = t.filter((x) => !x.done).length, dn = t.length - pend;
  const h = new Date().getHours();
  const greet = h < 12 ? 'صباح الخير' : h < 18 ? 'نهارك سعيد' : 'مساء الخير';
  const date = new Intl.DateTimeFormat('ar-LY-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  return `<header class="hero">
      <div class="hero-top"><span class="logo">${ico('book')}</span>
        <div class="hello"><b>${greet} 👋</b><span>${date}</span></div>${themeBtn()}</div>
      <div class="hero-sum">${ring(dn, t.length)}
        <div class="hs-t"><b>${pend ? `باقي ${pend} ${pend === 1 ? 'مهمة' : 'مهام'} اليوم` : 'أنجزت مهام اليوم كلها ✨'}</b><small>${dn} من ${t.length} منجزة</small></div>
        <button class="hs-go" data-act="go" data-href="#/muhim">المهم</button></div>
    </header>
    ${secIcons('')}
    ${promoCard()}
    <div class="sh"><h2>سلاسلك</h2><button class="more" data-act="go" data-href="#/videos">عرض الكل</button></div>
    <div class="hscroll">${DATA.series.map((s) => seriesCard(s)).join('')}</div>`;
}
function viewVideos() {
  const total = DATA.series.reduce((a, s) => a + s.eps.length, 0), done = DATA.series.reduce((a, s) => a + stats(s).n, 0);
  return `${topBar('الفيديوهات', `${done} / ${total}`)}
    <div class="vlist">${DATA.series.map((s) => seriesCard(s, 'a')).join('')}</div>`;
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
      <button class="ck" data-act="toggle" data-s="${s.id}" data-e="${e.id}" aria-label="${d ? 'إلغاء التمام' : 'تمّ'}">${ico('check')}</button></div>`;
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
function viewMuhim() {
  const t = tasks(), pend = t.filter((x) => !x.done), dn = t.filter((x) => x.done);
  const row = (x) => `<div class="tk ${x.done ? 'done' : ''}"><span class="ti">${ico(x.ico)}</span>
    <span class="tt"><small>${x.sec}</small><b>${esc(x.title)}</b><span>${esc(x.sub)}</span></span>
    <span class="ta">${!x.done ? (x.kind === 'video' && x.eid ? `<button class="go" data-act="open" data-s="${x.sid}" data-e="${x.eid}">شاهد</button>` : x.kind === 'wird' ? '<button class="go" data-act="wird">افتح</button>' : '') : ''}
      ${x.kind === 'wird' ? `<button class="ck" data-act="manual" data-k="wird" aria-label="تمّ">${ico('check')}</button>` : x.kind === 'video' && x.eid && !x.done ? `<button class="ck" data-act="toggle" data-s="${x.sid}" data-e="${x.eid}" aria-label="تمّ">${ico('check')}</button>` : `<span class="ck">${ico('check')}</span>`}</span></div>`;
  return `${topBar('المهم', 'مهام اليوم من كل الأقسام')}
    <div class="m-sum">${ring(dn.length, t.length)}<div class="hs-t"><b style="color:var(--text)">${pend.length ? `باقي ${pend.length} ${pend.length === 1 ? 'مهمة' : 'مهام'}` : 'أنجزت كل شيء اليوم ✨'}</b><small style="color:var(--muted)">يجمع ما عليك من الفيديوهات ووردك</small></div></div>
    <div class="sh"><h2>المطلوب اليوم</h2></div>
    ${pend.length ? pend.map(row).join('') : `<div class="empty"><div class="ei">${ico('check')}</div><b>لا شيء متبقٍ</b>بارك الله فيك</div>`}
    ${dn.length ? `<div class="sh"><h2>أنجزته اليوم</h2></div>${dn.map(row).join('')}` : ''}`;
}
function viewTamreen() {
  return `${topBar('التمارين')}<div class="empty" style="margin-top:28px"><div class="ei">${ico('dumb')}</div><b>قريباً</b>نشتغل على قسم التمارين لاحقاً — يُضاف هنا بنفس الأسلوب.</div>`;
}

/* ---------- التوجيه ---------- */
function route() {
  const [, a, b] = (location.hash || '#/home').split('/');
  const app = $('#app');
  const y = window.scrollY, same = app.dataset.r === (a || 'home') + '/' + (b || '');
  let html, nav = 'home';
  if (a === 'videos') { html = viewVideos(); nav = 'videos'; }
  else if (a === 's') { html = viewSeries(b); nav = 'videos'; }
  else if (a === 'muhim') { html = viewMuhim(); nav = 'muhim'; }
  else if (a === 'tamreen') { html = viewTamreen(); nav = 'tamreen'; }
  else html = viewHome();
  app.innerHTML = html; app.dataset.r = (a || 'home') + '/' + (b || '');
  drawNav(nav);
  if (same) window.scrollTo(0, y);
  else if (a === 's') setTimeout(() => $('#today-ep')?.scrollIntoView({ block: 'center' }), 60);
  else window.scrollTo(0, 0);
}
function drawNav(active) {
  const p = pendingCount();
  const it = [['home', 'الرئيسية', 'home', '#/home'], ['videos', 'الفيديوهات', 'play', '#/videos'], ['muhim', 'المهم', 'list', '#/muhim'], ['tamreen', 'التمارين', 'dumb', '#/tamreen']];
  $('#bnav').innerHTML = it.map(([k, l, i, h]) => `<button class="${active === k ? 'on' : ''}" data-act="go" data-href="${h}">${ico(i)}<span>${l}</span>${k === 'muhim' && p ? `<span class="bd">${p}</span>` : ''}</button>`).join('');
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
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') showConfirm(); });
$('#cfYes').onclick = () => { const p = JSON.parse(sessionStorage.getItem('hub.pending') || 'null'); if (p && !isDone(p.sid, p.eid)) { toggle(p.sid, p.eid); toast('✓ سُجّل — بارك الله فيك'); } sessionStorage.removeItem('hub.pending'); $('#confirm').classList.add('hidden'); route(); };
$('#cfNo').onclick = () => { sessionStorage.removeItem('hub.pending'); $('#confirm').classList.add('hidden'); };

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act;
  if (a === 'go') { const h = el.dataset.href; if (h) location.hash = h; }
  else if (a === 'open') openEp(el.dataset.s, el.dataset.e);
  else if (a === 'toggle') { const was = isDone(el.dataset.s, el.dataset.e); toggle(el.dataset.s, el.dataset.e); toast(was ? 'أُلغي' : '✓ تمّ'); route(); }
  else if (a === 'filter') { FILTER = el.dataset.f; route(); }
  else if (a === 'manual') { const k = today() + ':' + el.dataset.k; S.manual[k] = !S.manual[k]; save(); toast(S.manual[k] ? '✓ تمّ' : 'أُلغي'); route(); }
  else if (a === 'wird') location.href = WIRD_URL;
  else if (a === 'theme') { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; localStorage.setItem('hub.theme', t); route(); }
});
window.addEventListener('hashchange', route);

/* ---------- الإقلاع ---------- */
fetch('data/series.json').then((r) => r.json()).then((d) => { DATA = d; route(); showConfirm(); })
  .catch(() => { $('#app').innerHTML = '<div class="empty" style="margin-top:80px"><b>تعذّر تحميل البيانات</b>أعد فتح الصفحة.</div>'; });
