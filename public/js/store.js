// التخزين المحلي (LocalStorage) — كل البيانات تبقى على جهازك
const KEY = 'wirdi.v1';

export function fmt(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function parse(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
export const today = () => fmt(new Date());
export function addDays(s, n) { const d = parse(s); d.setDate(d.getDate() + n); return fmt(d); }
export function diffDays(a, b) { return Math.round((parse(a) - parse(b)) / 86400000); } // a - b

export function defaults() {
  return {
    v: 1,
    demo: false,
    setupDone: false,      // معالج الإعداد الأول (مرة واحدة)
    seq: 1,
    cursor: { s: 18, a: 48 },   // نقطة البداية الافتراضية: منتصف سورة الكهف (منتصف أسطرها: ص299 س5)
    since: null,           // تاريخ بدء الخطة (لحساب الأيام الفائتة)
    carry: {},             // الترحيل المرن: أسطر إضافية لكل يوم { 'YYYY-MM-DD': { new, asc, desc } }
    graced: {},            // أيام فائتة رُحّل وردها (لا تكسر سلسلة الاستمرار)
    settings: {
      linesPerDay: 3,      // أسطر الحفظ الجديد (3–6) — الجزئية اليومية
      blockDays: 4,        // التأكيد التراكمي: يُغلق البلوك بعد 4 وحدات (أيام) أو 60 سطراً (4 صفحات)
      far: { lines: 15 },  // المراجعة البعيدة: أسطر اليوم (تُؤخذ مقاطع كاملة من بداية الجزء)
      reviewLines: 8,      // ميزانية أسطر المراجعة البعيدة
      nearReview: true,    // مراجعة ما حُفظ أمس
      reverse: false,      // الحفظ من الناس نحو الفاتحة
      paper: 'beige',      // beige | night
      speed: 1,
      reader: 'qaryou',
      geminiKey: '',
      playerMini: false,   // شريط الصوت مطويّ إلى زر عائم
      focusTarget: 10,     // هدف التكرار في وضع التركيز
      roadReps: 3,         // رفيق الطريق: تكرار كل مقطع في قائمة التشغيل
      // مسارا المراجعة: من سورة إلى سورة، يتقدّم المسار عند تقييم «متقن» ويعود لأوله بعد آخره
      tracks: {
        asc: { on: true, from: 40, to: 31, lines: 8 },    // صاعدة: من غافر نحو موضع الحفظ
        desc: { on: true, from: 41, to: 46, lines: 8 },   // نازلة: الاتجاه المعاكس
      },
      tracksByThumn: false, // بناء الصاعدة والنازلة على حدود الأثمان مثل الحفظ الجديد
    },
    tpos: { asc: null, desc: null, far: null },   // موضع كل مسار مراجعة {s, a, cycle} — والبعيدة {id, cycle}
    thist: { asc: [], desc: [] },      // سجل وحدات المسارين (لبلوكات التأكيد التراكمي) [{s,a0,a1,n}]
    time: {},              // وقت الحفظ (ثوانٍ) لكل يوم — يجمعه وضع التركيز بصمت
    reps: {},              // عدد التكرارات لكل مقطع: { 's:a0-a1': n }
    repsDay: {},           // عدد التكرارات لكل يوم
    segments: [],          // المقاطع المحفوظة + جدولة المراجعة
    log: {},               // سجل الأيام: { 'YYYY-MM-DD': { done, seg, rated:{segId:q}, q } }
    ratings: [],           // تاريخ التقييمات (لتغذية المخطط الذكي لاحقاً)
    ab: {},                // نقاط تكرار المقطع الصوتي A-B لكل ورد
    bestStreak: 0,
  };
}

export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.v === 1) {
      const d = defaults();
      const ss = s.settings || {};
      const tracks = { asc: { ...d.settings.tracks.asc, ...(ss.tracks?.asc || {}) }, desc: { ...d.settings.tracks.desc, ...(ss.tracks?.desc || {}) } };
      const out = { ...d, ...s, settings: { ...d.settings, ...ss, tracks }, tpos: { ...d.tpos, ...(s.tpos || {}) } };
      if (s.setupDone === undefined) out.setupDone = !!(s.demo || s.cursor || (s.segments && s.segments.length)); // ترحيل
      return out;
    }
  } catch (e) { /* بيانات تالفة */ }
  return null;
}
export function save(st) { localStorage.setItem(KEY, JSON.stringify(st)); }
export function clear() { localStorage.removeItem(KEY); }
