// عرض صفحات المصحف وآياته بخطوط الفيكتور من API المفتوح mushaf.wqaf.ly
// يطابق مصحف الأوقاف الليبية (612 صفحة × 15 سطراً، 6214 آية، رواية قالون).

export const WQAF_BASE = 'https://mushaf.wqaf.ly';
const loadedFonts = new Set();
const rangeCache = new Map();
const pageCache = new Map();
let baseStyled = false;
let libPromise = null;

function ensureStyleEl(id) {
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('style');
    el.id = id;
    document.head.appendChild(el);
  }
  return el;
}

export async function ensureLib() {
  if (window.Mushaf) {
    window.Mushaf.base = WQAF_BASE;
    return window.Mushaf;
  }
  if (!libPromise) {
    libPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = './js/wqaf-lib.js';
      s.onload = () => {
        if (window.Mushaf) {
          window.Mushaf.base = WQAF_BASE;
          resolve(window.Mushaf);
        } else reject(new Error('Mushaf API unavailable'));
      };
      s.onerror = () => { libPromise = null; reject(new Error('تعذّر تحميل مكتبة المصحف')); };
      document.head.appendChild(s);
    });
  }
  return libPromise;
}

export function injectFonts(fonts = []) {
  const el = ensureStyleEl('wqaf-fonts');
  let add = '';
  for (const f of fonts) {
    const family = typeof f === 'string' ? f : f.family;
    const url = typeof f === 'string' ? `${WQAF_BASE}/fonts/${f}.ttf`
      : (f.url.startsWith('http') ? f.url : WQAF_BASE + f.url);
    if (!family || loadedFonts.has(family)) continue;
    loadedFonts.add(family);
    add += `@font-face{font-family:"${family}";src:url("${url}") format("truetype");font-display:swap;}\n`;
  }
  if (add) el.textContent += add;
  if (!baseStyled) {
    baseStyled = true;
    // الأنماط الأساسية للمصحف (بدون إعادة تعريف الخطوط)
    ensureStyleEl('wqaf-base').textContent = `
      .wqaf .surah,.wqaf .thumn,.wqaf .mushaf-page{direction:rtl;text-align:justify;text-align-last:right;text-justify:inter-word;line-height:2.05;word-spacing:.1em}
      .wqaf .page-no{display:none}
      .wqaf .sura-frame-wrap{display:block;width:100%;container-type:inline-size;margin:.3em 0 .2em;text-align:center;text-align-last:center}
      .wqaf .sura-frame{--fh:2.2em;--fh:min(2.2em,12cqw);display:flex;direction:ltr;position:relative;width:100%;height:var(--fh);margin:0 auto;overflow:hidden}
      .wqaf .sura-frame .sf-l,.wqaf .sura-frame .sf-r{display:block;height:100%;width:auto;flex:none}
      .wqaf .sura-frame .sf-m{display:block;height:100%;flex:1 1 0;min-width:0}
      .wqaf .sura-frame .sf-tbox{position:absolute;top:16%;bottom:16%;left:calc(var(--fh)*2.35);right:calc(var(--fh)*2.35);pointer-events:none}
      .wqaf .sura-frame .sf-t{display:block;width:100%;height:100%}
      .wqaf .besm{display:block;text-align:center;text-align-last:center;margin:0 0 .25em}
      .wqaf .star,.wqaf .sajda{color:var(--accent)}
      .wqaf .ayah{border-radius:.22em;padding:.03em .06em;transition:background .18s,filter .2s,opacity .2s}
    `;
  }
}

export async function getRange(s, a0, a1, view = 'pages') {
  const key = `${s}:${a0}-${a1}:${view}`;
  if (rangeCache.has(key)) {
    const c = rangeCache.get(key);
    injectFonts(c.fonts);
    return c;
  }
  const M = await ensureLib();
  const r = await M.range({ from: `${s}:${a0}`, to: `${s}:${a1}`, view, marks: false, breaks: false });
  injectFonts(r.fonts || []);
  const res = { html: r.html, fonts: r.fonts || [], ayahs: r.ayahs || [] };
  rangeCache.set(key, res);
  return res;
}

export async function getPage(p) {
  if (pageCache.has(p)) {
    const c = pageCache.get(p);
    injectFonts(c.fonts);
    return c;
  }
  const r = await fetch(`${WQAF_BASE}/api/v2/pages/${p}/content.json`);
  if (!r.ok) throw new Error(`تعذّر تحميل صفحة ${p}`);
  const j = await r.json();
  injectFonts(j.fonts || []);
  const res = { html: j.html, fonts: j.fonts || [], ayahs: j.ayahs || [] };
  pageCache.set(p, res);
  return res;
}

export function prefetchRange(s, a0, a1) {
  getRange(s, a0, a1, 'pages').catch(() => {});
}
