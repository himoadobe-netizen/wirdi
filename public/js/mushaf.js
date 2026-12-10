// بيانات المصحف — مستخرجة من صور الأسطر ومطابقة لأعداد «آياتها» المطبوعة في عناوين السور
// (6214 آية — عدّ المدني الأول، رواية قالون). كل علامة آية معروف سطرها وموضعها الأفقي.
// lines[i] = [0]                          سطر فارغ
//          = [1, سورة]                    عنوان سورة
//          = [2, سورة]                    بسملة
//          = [3, سورة, a0, a1, e, xs]      سطر آيات: a0 الآية الجارية أول السطر، a1 آخر آية فيه،
//                                          e=1 إن انتهى بنهاية آية، xs مواضع علامات الآيات (px من 1120، بترتيب القراءة)
// علامة رقم j في السطر تُنهي الآية a0+j.

export const LPP = 15;
export const IMG_W = 1120;
let D = null;
const END = new Map();     // "s:a" → { i: سطر العلامة, x: موضعها, clean: هل هي آخر ما في السطر }

export async function loadMushaf() {
  if (D) return D;
  const r = await fetch('data/mushaf.json');
  if (!r.ok) throw new Error('تعذّر تحميل بيانات المصحف');
  D = await r.json();
  D.lines.forEach((r, i) => {
    if (r[0] !== 3) return;
    r[5].forEach((x, j) => END.set(`${r[1]}:${r[2] + j}`, { i, x, clean: r[4] === 1 && j === r[5].length - 1 }));
  });
  return D;
}

export const idx = (p, l) => (p - 1) * LPP + (l - 1);
export const pos = (i) => ({ p: Math.floor(i / LPP) + 1, l: (i % LPP) + 1 });
export const line = (i) => D.lines[i];
export const isText = (i) => !!D.lines[i] && D.lines[i][0] === 3;
export const surah = (n) => D.surahs[n - 1];
export const surahs = () => D.surahs;
export const totalAyat = () => D.surahs.reduce((s, x) => s + x.ayat, 0);

const p3 = (n) => String(n).padStart(3, '0');
const p2 = (n) => String(n).padStart(2, '0');

export function lineImg(i, night = false) {
  const { p, l } = pos(i);
  // WebP بلا فقد (نفس بكسلات PNG الأصلية، نصف الحجم) — tools/lines_to_webp.py
  if (night && D.lines[i][0] === 1) return `lines_dark/${p3(p)}/${p2(l)}.webp`;
  return `lines/${p3(p)}/${p2(l)}.webp`;
}
/** روابط صور أسطر الصفحة p كاملة (للتحميل المسبق) */
export function pageImgs(p, night = false) {
  const out = [];
  for (let i = (p - 1) * LPP; i < p * LPP && i < D.lines.length; i++) if (D.lines[i][0]) out.push(lineImg(i, night));
  return out;
}

export function nextText(i) {
  while (i < D.lines.length && !isText(i)) i++;
  return i < D.lines.length ? i : -1;
}
export function range(a, b) { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; }
const textBetween = (a, b) => range(a, b).filter(isText);

/** موضع بداية الآية: السطر، وموضع القطع (إن بدأت وسط السطر بعد علامة الآية السابقة) */
export function ayahStart(s, a) {
  if (a <= 1) {
    const st = surah(s);
    return { i: nextText(idx(st.p, st.l)), cut: null };
  }
  const prev = END.get(`${s}:${a - 1}`);
  if (prev.clean) return { i: nextText(prev.i + 1), cut: null };
  return { i: prev.i, cut: prev.x };
}
export const ayahEnd = (s, a) => END.get(`${s}:${a}`);
export const lineOfAyah = (s, a) => ayahStart(s, a).i;

/** أول آية تبدأ في سطر معيّن (لتحويل «صفحة/سطر» إلى آية) */
export function ayahAtLine(i) {
  const t = nextText(i);
  if (t < 0) return null;
  const r = D.lines[t];
  const s = r[1];
  const st = ayahStart(s, r[2]);
  if (st.i === t && st.cut == null) return { s, a: r[2] };            // السطر يبدأ ببداية آية
  return r[5].length && r[2] + 1 <= surah(s).ayat ? { s, a: r[2] + 1 } : { s, a: r[2] };
}

/** مقطع بين آيتين: الأسطر + مواضع التعتيم في أول سطر وآخر سطر */
export function buildRange(s, a0, a1) {
  const st = ayahStart(s, a0), en = ayahEnd(s, a1);
  return {
    s, a0, a1,
    from: st.i, to: en.i,
    lines: textBetween(st.i, en.i),
    cutStart: st.cut,                    // يُعتَّم ما على يمين هذا الموضع (تتمة الآية السابقة)
    cutEnd: en.clean ? null : en.x,      // يُعتَّم ما على يسار علامة آخر آية (ما بعد الوقف)
  };
}

/**
 * ورد الحفظ مع «الوقف الذكي»:
 * يختار نهاية الآية الأقرب لعدد الأسطر المستهدف — يُفضّل إكمال السطر حتى نهاية آية (حتى سطرين إضافيين)،
 * وإلا توقّف عند نهاية آية وسط السطر، ولا يقطع آية أبداً. لا يتجاوز نهاية السورة.
 */
export function buildWird(cursor, n) {
  if (!cursor) return null;
  const { s } = cursor, S = surah(s);
  const a = Math.min(cursor.a, S.ayat);
  const st = ayahStart(s, a);
  let best = null;
  for (let b = a; b <= S.ayat; b++) {
    const en = ayahEnd(s, b);
    const touched = textBetween(st.i, en.i).length;
    if (touched > n + 3 && best) break;
    const mid = !en.clean;
    const eff = touched - (mid ? 0.5 : 0) - (st.cut != null ? 0.5 : 0);
    const cost = Math.abs(eff - n) + (mid ? 0.6 : 0) + (eff < n ? 0.15 : 0);
    if (!best || cost < best.cost) best = { b, cost, touched, mid };
    if (touched > n + 3) break;           // آية طويلة: أول نهاية بعد الحد
  }
  const w = buildRange(s, a, best.b);
  const L = w.lines.length;
  return {
    ...w,
    target: n,
    midStart: st.cut != null,
    midStop: best.mid,
    extra: !best.mid && L > n ? L - n : 0,
    longAyah: best.b === a && L > n + 2,
    short: best.b === S.ayat && L < n,
    finishesSurah: best.b === S.ayat,
  };
}

/** أسطر العرض: تضيف عنوان السورة والبسملة إن بدأ المقطع من أول السورة */
export function displayLines(view) {
  const pre = [];
  if (view.a0 === 1 && view.cutStart == null) {
    let j = view.from - 1;
    while (j >= 0 && (D.lines[j][0] === 1 || D.lines[j][0] === 2) && D.lines[j][1] === view.s) {
      pre.unshift(j);
      if (D.lines[j][0] === 1) break;
      j--;
    }
  }
  return { pre, text: view.lines };
}

/** الموضع التالي بعد إتمام ورد: الآية التالية، أو السورة التالية/السابقة حسب الاتجاه */
export function nextCursor(w, reverse) {
  if (w.a1 < surah(w.s).ayat) return { s: w.s, a: w.a1 + 1 };
  if (reverse) return w.s > 1 ? { s: w.s - 1, a: 1 } : null;
  return w.s < 114 ? { s: w.s + 1, a: 1 } : null;
}

export function label(seg) {
  const name = surah(seg.s).name;
  return seg.a0 === seg.a1 ? `${name} · آية ${seg.a0}` : `${name} · الآيات ${seg.a0}–${seg.a1}`;
}

export function describePos(c) {
  if (!c) return 'لم تُحدَّد بعد';
  const st = ayahStart(c.s, c.a), { p, l } = pos(st.i);
  return `${surah(c.s).name} — آية ${c.a} · صفحة ${p} سطر ${l}`;
}

/** طول كل آية بالبكسل على أسطر المصحف (≈ مدة تلاوتها) — len[a] للآية a */
export function ayahLengths(s) {
  const N = surah(s).ayat, len = new Array(N + 1).fill(0);
  for (const r of D.lines) {
    if (r[0] !== 3 || r[1] !== s) continue;
    let x = 1085;
    r[5].forEach((mx, j) => { len[r[2] + j] += Math.max(x - mx, 10); x = mx; });
    if (!(r[4] === 1 && r[5].length)) { const a = r[2] + r[5].length; if (a <= N) len[a] += Math.max(x - 35, 0); }
  }
  return len;
}

/** مقطع اليوم في مسار مراجعة (صاعد/نازل) والموضع التالي له */
export function trackChunk(tr, pos, n, a1x) {
  const p = pos || { s: tr.from, a: 1, cycle: 1 };
  const w = extendTo(buildWird({ s: p.s, a: p.a }, n), a1x);
  const dir = Math.sign(tr.to - tr.from);
  let next;
  if (w.a1 < surah(p.s).ayat) next = { s: p.s, a: w.a1 + 1, cycle: p.cycle };
  else {
    const s2 = p.s + dir;
    const past = dir === 0 || s2 < 1 || s2 > 114 || (dir < 0 ? s2 < tr.to : s2 > tr.to);
    next = past ? { s: tr.from, a: 1, cycle: (p.cycle || 1) + 1 } : { s: s2, a: 1, cycle: p.cycle };
  }
  // نسبة التقدّم داخل المسار بعدد السور
  const span = Math.abs(tr.to - tr.from) + 1, done = Math.abs(p.s - tr.from);
  return { w, next, pos: p, pct: Math.round(((done + (w.a0 - 1) / surah(p.s).ayat) / span) * 100) };
}

/**
 * «زيادة ورد اليوم»: آخر آية بعد إضافة n آية (unit='ayah') أو n سطر (unit='line'؛ الصفحة = 15 سطراً).
 * تنتهي دائماً عند نهاية آية (لا تُقطع آية) ولا تتجاوز آخر السورة.
 */
export function extendEnd(s, a1, unit, n) {
  const N = surah(s).ayat;
  if (a1 >= N) return N;
  if (unit === 'ayah') return Math.min(N, a1 + n);
  const end = ayahEnd(s, a1);
  for (let b = a1 + 1; b <= N; b++) {
    if (textBetween(end.i + 1, ayahEnd(s, b).i).length >= n) return b;
  }
  return N;
}

/** مقطع موسَّع حتى الآية a1x (إن كانت بعد نهايته)، مع حفظ النهاية الأصلية في base */
export function extendTo(w, a1x) {
  if (!w || !a1x || a1x <= w.a1) return w;
  const r = buildRange(w.s, w.a0, Math.min(a1x, surah(w.s).ayat));
  return { ...r, target: w.target, midStart: w.midStart, base: w.a1, baseLines: w.lines.length, finishesSurah: r.a1 === surah(w.s).ayat };
}
