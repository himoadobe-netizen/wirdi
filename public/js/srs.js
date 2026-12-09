// محرك المراجعة المتباعدة (Spaced Repetition) — محلي وحتمي
// متقن  ← تتباعد المراجعة (1 → 3 → 3×السهولة …)
// يحتاج تثبيت ← تعود المراجعة غداً وتنخفض «السهولة»
import { addDays, diffDays } from './store.js';

export function newSegment(st, w, date, q) {
  const seg = {
    id: st.seq++, s: w.s, from: w.from, to: w.to, a0: w.a0, a1: w.a1,
    n: w.lines.length, date,
    ease: q === 'weak' ? 2.3 : 2.5, interval: 1,
    due: addDays(date, 1), reps: 0, lapses: 0, last: date, lastQ: q || null,
  };
  st.segments.push(seg);
  return seg;
}

export function rate(seg, q, date) {
  seg.reps++;
  if (q === 'good') {
    seg.interval = seg.interval <= 1 ? 3 : Math.min(120, Math.round(seg.interval * seg.ease));
    seg.ease = Math.min(3, seg.ease + 0.05);
  } else {
    seg.interval = 1;
    seg.ease = Math.max(1.3, seg.ease - 0.2);
    seg.lapses++;
  }
  seg.due = addDays(date, seg.interval);
  seg.last = date;
  seg.lastQ = q;
}

/** مراجعة اليوم: قريبة (آخر ما حُفظ) + بعيدة تراكمية (الأكثر استحقاقاً ضمن الميزانية) */
export function pickReviews(st, date) {
  const past = st.segments.filter((s) => s.date < date);
  if (!past.length) return { near: [], far: [], queue: 0 };
  const lastDate = past.reduce((m, s) => (s.date > m ? s.date : m), '');
  const near = st.settings.nearReview ? past.filter((s) => s.date === lastDate) : [];
  const nearIds = new Set(near.map((s) => s.id));
  let due = past
    .filter((s) => !nearIds.has(s.id) && s.due <= date)
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.ease - b.ease));
  let periodic = false;
  if (!due.length) { // لا شيء مستحق: مراجعة دورية لأقدم مقطع
    due = past.filter((s) => !nearIds.has(s.id)).sort((a, b) => (a.last < b.last ? -1 : 1)).slice(0, 1);
    periodic = due.length > 0;
  }
  const far = [];
  let budget = st.settings.reviewLines;
  for (const s of due) {
    if (far.length && budget - s.n < 0) break;
    far.push(s);
    budget -= s.n;
  }
  return { near, far, queue: due.length - far.length, periodic };
}

export function overdueDays(seg, date) { return Math.max(0, diffDays(date, seg.due)); }
