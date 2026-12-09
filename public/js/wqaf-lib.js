/* Quran Mushaf – browser composer for the static build.
 *
 * The static files cover surahs, ayah files, juz, hizb, athman and pages. Arbitrary spans
 * (from one sura:ayah to another) are composed here, in the browser, from the per-surah atoms.
 *
 *   <script src="/mushaf.js"></script>
 *   const r = await Mushaf.range({ from: '2:284', to: '3:3', view: 'pages' });
 *   styleEl.textContent = r.css;  divEl.innerHTML = r.html;
 *
 * Also: Mushaf.surah(2, { from: 2, to: 20 }), Mushaf.load('api/v2/juz/30/content.json').
 * Set Mushaf.base to the URL where the static files live (default: same origin root).
 */
(function (global) {
  const M = { base: '', ornamentFont: 'Awqaf_EM', markers: { start: 'ﵧ', end: 'ﵦ' }, _cache: {} };
  const url = (p) => (M.base ? M.base.replace(/\/$/, '') + '/' + p : '/' + p);
  // fetch with one retry: simple static servers occasionally drop a connection under parallel load
  async function get(p, as) {
    for (let attempt = 0; ; attempt++) {
      try {
        const r = await fetch(url(p));
        if (!r.ok) throw new Error(`${r.status} ${p}`);
        return as === 'text' ? r.text() : r.json();
      } catch (e) {
        if (attempt >= 3) throw e;
        await new Promise(res => setTimeout(res, 250 * (attempt + 1)));
      }
    }
  }
  function getJson(p) {
    if (!M._cache[p]) M._cache[p] = get(p, 'json').catch(e => { delete M._cache[p]; throw e; });
    return M._cache[p];
  }
  const getText = (p) => get(p, 'text');
  const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ref = (v) => {
    if (typeof v === 'object') return v;
    const m = String(v).match(/^\s*(\d+)\s*[:\-.\/]\s*(\d+)\s*$/);
    if (!m) throw new Error(`"${v}" must look like sura:ayah`);
    return { sura: +m[1], ayah: +m[2] };
  };

  async function compose(list, opts) {
    const view = opts.view === 'pages' ? 'pages' : 'whole';
    const marks = opts.marks !== false, breaks = opts.breaks !== false, headers = opts.headers !== false;
    const [styles, hdrs, meta] = await Promise.all([Promise.resolve(''), getJson('api/v2/headers.json'), getJson('api/v2/meta.json')]);
    const orn = `"${M.ornamentFont}"`, ff = (f) => `"${f}", ${orn}`;
    const fonts = new Set([M.ornamentFont]);
    const segments = [];
    list.forEach((x, i) => {
      if (view === 'whole' && breaks && i > 0 && list[i - 1].p !== x.p) segments.push({ type: 'pageBreak', page: x.p, text: String(x.p) });
      const h = hdrs[x.sura];
      if (headers && x.a === 1 && h) {
        if (h.title) { fonts.add('LQF_JOZA_SURA_QN_Fehrs'); fonts.add('arfonts-sst-arabic-roman'); segments.push({ type: 'title', sura: x.sura, surahName: h.name, ayahCount: h.ayahCount, html: h.title.html, svg: h.title.svg }); }
        if (h.besm) { fonts.add(h.besm.font); segments.push({ type: 'besm', sura: x.sura, page: x.p, font: h.besm.font, fontFamily: h.besm.fontFamily, text: h.besm.text }); }
      }
      if (marks && x.thumnStart) segments.push({ type: 'mark', thumn: x.t, text: M.markers.start, fontFamily: orn });
      fonts.add(x.f);
      segments.push({ type: 'ayah', sura: x.sura, ayah: x.a, page: x.p, thumn: x.t, juz: x.j, hizb: x.h, font: x.f, fontFamily: ff(x.f), text: x.g, verse: x.v, plain: x.n, star: !!x.s, sajda: !!x.d });
    });
    const fontRefs = [...fonts].map(f => ({ family: f, file: `${f}.ttf`, format: 'truetype', url: url(`fonts/${f}.ttf`), available: true }));
    const css = fontRefs.map(f => `@font-face{font-family:"${f.family}";src:url("${f.url}") format("truetype");font-display:block;}`).join('\n') + '\n' + styles;
    const style = (x) => `style="font-family:${x.replace(/"/g, "'")}"`;
    const seg = (s) => {
      if (s.type === 'ayah') { let t = esc(s.text); if (s.star) t = t.replace(/^(\S+)/, '<span class="star">$1</span>'); return `<span class="ayah thumn-page" data-sura="${s.sura}" data-ayah="${s.ayah}" data-page="${s.page}" data-thumn="${s.thumn}" data-verse="${esc(s.verse)}" ${style(s.fontFamily)}>${t}</span>`; }
      if (s.type === 'title') return `<span class="sura-frame-wrap" data-sura="${s.sura}" title="سورة ${esc(s.surahName)}"><span class="sura-frame">${s.html}</span></span>`;
      if (s.type === 'besm') return `<span class="besm" data-sura="${s.sura}" data-text="بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ" ${style(s.fontFamily)}>${esc(s.text)}</span>`;
      if (s.type === 'mark') return `<span class="thumn-mark"${s.thumn ? ` data-thumn="${s.thumn}"` : ''} ${style(s.fontFamily)}>${s.text}</span>`;
      return `<span class="thumn-break" data-page="${s.page}" title="صفحة ${s.page}">${s.page}</span>`;
    };
    let html;
    if (view === 'pages') {
      const blocks = new Map(); let pending = [];
      for (const s of segments) {
        if (s.type === 'mark' && s.text === M.markers.start) { pending.push(s); continue; }
        const page = s.page ?? (list[list.length - 1] || {}).p;
        if (!blocks.has(page)) blocks.set(page, []);
        blocks.get(page).push(...pending, s); pending = [];
      }
      html = `<div class="surah surah-pages v2" dir="rtl" lang="ar" data-kind="range">${[...blocks].map(([p, ss]) => `<div class="mushaf-page" data-page="${p}"><span class="page-no">${p}</span>${ss.map(seg).join(' ')}</div>`).join('')}</div>`;
    } else {
      html = `<div class="surah thumn v2" dir="rtl" lang="ar" data-kind="range">${segments.map(seg).join(' ')}</div>`;
    }
    const first = list[0], last = list[list.length - 1];
    return {
      kind: 'range', view, from: first && { sura: first.sura, ayah: first.a }, to: last && { sura: last.sura, ayah: last.a }, ayahCount: list.length,
      title: first ? (first.sura === last.sura ? `سورة ${hdrs[first.sura].name}` : `من ${hdrs[first.sura].name} ${first.a} إلى ${hdrs[last.sura].name} ${last.a}`) : '',
      surahs: [...new Set(list.map(x => x.sura))].map(n => ({ number: n, name: hdrs[n].name })),
      fonts: fontRefs, css, html, segments,
      ayahs: list.map(x => ({ sura: x.sura, ayah: x.a, page: x.p, thumn: x.t, juz: x.j, hizb: x.h, verse: x.v, plain: x.n })),
      text: list.map(x => x.g).join(' '), verse: list.map(x => x.v).join('\n'), plain: list.map(x => `${x.n} (${x.a})`).join('\n'),
      scriptUrl: url('api/v2/copy.js'), numbering: meta.numbering,
    };
  }

  async function atomsOf(sura) {
    const d = await getJson(`api/v2/surahs/${sura}/atoms.json`);
    return d.atoms.map(x => ({ ...x, sura }));
  }
  async function markThumnStarts(list) {
    const starts = new Set(await getJson('api/v2/thumn-starts.json'));
    for (const x of list) x.thumnStart = starts.has(`${x.sura}:${x.a}`);
    return list;
  }

  /** Any span: Mushaf.range({ from: '2:284', to: '3:3', view, marks, breaks, headers }) */
  M.range = async function (o) {
    const from = ref(o.from), to = ref(o.to || o.from);
    if (to.sura < from.sura || (to.sura === from.sura && to.ayah < from.ayah)) throw new Error('range end comes before start');
    let list = [];
    for (let s = from.sura; s <= to.sura; s++) {
      const atoms = await atomsOf(s);
      list = list.concat(atoms.filter(x => (s > from.sura || x.a >= from.ayah) && (s < to.sura || x.a <= to.ayah)));
    }
    if (!list.length) throw new Error('no ayat in this range (check the ayah numbers; this mushaf uses the Medina count)');
    return compose(await markThumnStarts(list), o);
  };
  /** A surah or an ayah range of it: Mushaf.surah(2, { from: 2, to: 20, view }) */
  M.surah = async function (n, o = {}) {
    const atoms = await atomsOf(n);
    const from = o.from || 1, to = o.to || atoms.length;
    return compose(await markThumnStarts(atoms.filter(x => x.a >= from && x.a <= to)), o);
  };
  /** Any pre-rendered file: Mushaf.load('api/v2/juz/30/content.json') */
  M.load = (p) => getJson(p);
  /** Inject a response into the page: Mushaf.show(r, styleEl, containerEl) */
  M.show = function (r, styleEl, el) { styleEl.textContent = r.css; el.innerHTML = r.html; return r; };
  global.Mushaf = M;
})(window);
