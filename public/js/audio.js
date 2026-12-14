// المشغّل الصوتي المدمج — يشغّل آيات المقطع فقط (من أول آية إلى آخر آية) ويكرّرها، ولا يبدأ من أول السورة.
// الصوت: ملف واحد لكل سورة على سيرفر الأوقاف (<audio> يعمل مباشرة ويدعم Range).
// التوقيت: data/timings.json (ملف موحّد لكل السور، يُبنى بـ tools/merge_timings.py) ثم data/timings/SSS.json إن وُجد (مستخرج من وقفات القارئ، أو مصحَّح يدوياً في sync-test)،
// وإلا تقدير تقريبي من أطوال الآيات على الأسطر ومدة الملف (يُعلَّم «≈»). ويمكن ضبط البداية/النهاية يدوياً لكل مقطع.

// القرّاء: القريو (الأوقاف) بتوقيت مستخرج محلياً، وثلاثة من سيرفر «المصحف الجامع» بتوقيت آيات جاهز (مللي ثانية).
// استخدام شخصي فقط. حدود الآيات تبقى من الخريطة: يُرفض أي ملف توقيت لا يطابق عدد آيات السورة في mushaf.json.
const JM = 'https://quran-audio.abdeljawad.com/audio/';
const MQ = 'https://audio.mushaf-qaloon.com/', MQT = 'https://quran-content.mushaf-qaloon.com/timings/';
export const READERS = [
  { id: 'qaryou', name: 'عبد الحميد القريو (الأوقاف)', audio: (s) => `https://mushaf.awqaf.gov.ly/quran-audio/abdulhamid-alqaryou/m/${p3(s)}/${p3(s)}.mp3` },
  { id: 'rajab', name: 'أحمد صالح رجب', audio: (s) => `${MQ}rajab/${p3(s)}.mp3`, remote: `${MQT}rajab/` },
  { id: 'alqryw', name: 'عبد الحميد القريو (تسجيل آخر)', audio: (s) => `${MQ}alqryw/${p3(s)}.mp3`, remote: `${MQT}alqryw/` },
  { id: 'naihi', name: 'وليد النائحي', audio: (s) => `${MQ}naihi_timed/${p3(s)}.mp3`, remote: `${MQT}naihi_timed/` },
  // v27: قرّاء قالون من mp3quran بتوقيت آيات جاهز — الصوت من cdn.mp3quran.net (يسمح بـ CORS)، والتوقيت محفوظ محلياً
  // في data/timings_mq/<read>.json (يبنيه tools/build_mp3q_timings.py ويقبل فقط السور المطابقة لعدد آيات mushaf.json)
  { id: 'hudhaifi', name: 'علي الحذيفي', audio: (s) => `https://cdn.mp3quran.net/audio/ali-hudhaifi/r2/${p3(s)}.mp3`, mq3: 75 },
  { id: 'dokali', name: 'الدوكالي محمد العالم', audio: (s) => `https://cdn.mp3quran.net/audio/dokali-alim/r1/${p3(s)}.mp3`, mq3: 208 },
  { id: 'husary', name: 'محمود خليل الحصري', audio: (s) => `https://cdn.mp3quran.net/audio/mahmoud-husary/r5/${p3(s)}.mp3`, mq3: 270 },
  // v28: قرّاء ليبيون — الصوت من خادم تطبيق «مصحف الجماهيرية» (quran-audio.abdeljawad.com، يسمح بـ CORS)،
  // والتوقيت من ملفاته المفتوحة على عدّ قالون (data/timings_jm/<slug>.json، يبنيه tools/build_jm_timings.py)
  { id: 'meslati', name: 'نور الدين المسلاتي', audio: (s) => `${JM}nooreddine_almeslati_v2/${p3(s)}.mp3`, tfile: 'data/timings_jm/nooreddine_almeslati_v2.json' },
  { id: 'benhamed', name: 'معاذ بن حامد', audio: (s) => `${JM}moaad_benhamed/${p3(s)}.mp3`, tfile: 'data/timings_jm/moaad_benhamed.json' },
  { id: 'younsi', name: 'علي اليونسي', audio: (s) => `${JM}ali_alyounse/${p3(s)}.mp3`, tfile: 'data/timings_jm/ali_alyounse.json' },
  { id: 'local', name: 'ملف من جهازي' },
];
const MQ3 = new Map();
async function fetchMq3(r, s, nAyat) {
  const f = r.tfile || `data/timings_mq/${r.mq3}.json`;
  if (!MQ3.has(f)) MQ3.set(f, fetch(f).then((x) => (x.ok ? x.json() : null)).catch(() => null));
  const j = await MQ3.get(f);
  const ay = j?.surahs?.[s];
  if (!ay || (nAyat && ay.length !== nAyat)) return null;
  return { ayat: ay, source: r.id };
}
/** سيرفرات الصوت بلا CORS ← لا يمكن معالجة الصوت (الصدى) مباشرة؛ نمرّره عبر نفس الموقع:
 *  Netlify (`_redirects`) أو tools/serve.py محلياً، فقط عند تفعيل الصدى. */
const PROXY = [['https://mushaf.awqaf.gov.ly/quran-audio/', '/aud/awqaf/'], ['https://audio.mushaf-qaloon.com/', '/aud/mq/']];
/** الصدى يحتاج وكيلاً على الخادم (Netlify `_redirects` أو serve.py). على GitHub Pages لا وكيل ← يُعطَّل كي لا يُقطع الصوت. */
export const CAN_ECHO = !/\.github\.io$/i.test(location.hostname);
const viaProxy = (u) => { for (const [a, b] of PROXY) if (u && u.startsWith(a)) return new URL(b + u.slice(a.length), location.href).href; return u; };
/** نبضة صدى مصطنعة (ضجيج يتلاشى أُسّياً) — تشبه صدى المسجد */
function impulse(ctx, sec = 2.6, decay = 2.4) {
  const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
  return b;
}
export const readerName = (id) => READERS.find((r) => r.id === id)?.name || '';

const p3 = (n) => String(n).padStart(3, '0');
const fmtT = (t) => {
  if (!isFinite(t)) return '--:--';
  t = Math.max(0, Math.floor(t));
  return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
};
const PRE = 0.12, POST = 0.15;          // هامش قبل أول آية وبعد آخر آية (ثوانٍ)
const LOCAL = new URLSearchParams(location.search).has('local');   // نسخة محلية للتجربة دون إنترنت: _local/SSS.mp3

const TM = new Map();
let ALL = null;                         // الملف الموحّد — يُجلب مرة واحدة
function fetchAll() {
  if (!ALL) ALL = fetch('data/timings.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return ALL;
}
/** توقيت جاهز من سيرفر القارئ: {ayat:{"1":[ms,ms]}} ← [[ث,ث],…] بترتيب الآيات، ويُرفض إن لم يطابق عدد الآيات */
async function fetchRemote(r, s, nAyat) {
  try {
    const res = await fetch(r.remote + p3(s) + '.json');
    if (!res.ok) return null;
    const j = await res.json();
    const ay = [];
    for (let k = 1; j.ayat && j.ayat[k]; k++) ay.push([j.ayat[k][0] / 1000, j.ayat[k][1] / 1000]);
    if (!ay.length || (nAyat && ay.length !== nAyat)) return null;
    return { ayat: ay, duration: j.duration_ms / 1000, source: r.id };
  } catch (e) { return null; }
}
async function fetchTimings(s, reader = 'qaryou', nAyat = 0) {
  const ck = reader + ':' + s;
  if (TM.has(ck)) return TM.get(ck);
  const r = READERS.find((x) => x.id === reader);
  if (r && r.remote) { const j = await fetchRemote(r, s, nAyat); TM.set(ck, j); return j; }
  if (r && (r.mq3 || r.tfile)) { const j = await fetchMq3(r, s, nAyat); TM.set(ck, j); return j; }
  let j = null;
  try {
    const m = JSON.parse(localStorage.getItem('wirdi.timings.' + p3(s)) || 'null');   // تصحيح يدوي
    if (m && Array.isArray(m.ayat)) j = m;
  } catch (e) { /* */ }
  if (!j) {
    const all = await fetchAll();
    const x = all?.surahs?.[s];
    if (x && Array.isArray(x.ayat)) j = x;
  }
  if (!j) {
    try { const r = await fetch(`data/timings/${p3(s)}.json`); if (r.ok) j = await r.json(); } catch (e) { /* لا توقيت */ }
  }
  TM.set(ck, j);
  return j;
}

/** تقدير توقيت الآيات من أطوالها بالبكسل ومدة الملف (نفس نموذج tools/align_audio.py دون الوقفات) */
function estimate(lens, s, dur) {
  const L = lens.slice(1), N = L.length;
  if (L[0] < 220 && N > 3) L[0] = 900;                 // الحروف المقطّعة تُمدّ
  const P = s === 1 || s === 9 ? 1 : 2, OVER = 1.2, PRE_PX = 800;
  const px = L.reduce((a, b) => a + b, 0) + P * PRE_PX;
  const speech = Math.max(dur - 0.8, 1);
  const rate = Math.max((speech - OVER * (N + P)) / px, 0.0005);
  let t = P * (PRE_PX * rate + OVER);
  return L.map((x) => { const a = t; t += x * rate + OVER; return [a, t - OVER * 0.5]; });
}

export class Player {
  /** root: شريط المشغّل، mini: الزر العائم. hooks: { getAB, setAB, onSpeed, onReader, onMini, lengths(s), toast } */
  constructor(root, mini, hooks) {
    this.root = root; this.mini = mini; this.hooks = hooks;
    this.a = new Audio();
    this.a.preload = 'none';
    this.a.preservesPitch = true;
    this.loop = true;
    this.item = null; this.key = null; this.s = null;
    this.tm = null; this.approx = false; this.rng = null;
    this.reader = 'qaryou'; this.localUrl = null; this.basmala = true;
    this.echo = { on: false, amt: 40 }; this.fx = null;   // الصدى: fx = {ctx, wet, dry} يُبنى عند أول تفعيل (يحتاج لمسة المستخدم)
    // قائمة تشغيل («رفيق الطريق» وقارئ المصحف): onEnd() يُستدعى عند نهاية النطاق، فإن أعاد غير false
    // تولّى هو المتابعة (تكرار/مقطع تالٍ/سورة تالية) بدل التكرار الافتراضي. onTrack(d) لأزرار السابق/التالي (السيارة والسماعة)
    this.onEnd = null; this.onTrack = null;
    this.$ = (sel) => root.querySelector(sel);
    this.bind();
  }

  bind() {
    const a = this.a, $ = this.$;
    $('[data-p=play]').onclick = () => this.toggle();
    $('[data-p=echo]').onclick = () => { this.setEcho(!this.echo.on, this.echo.amt, true); this.hooks.toast(this.echo.on ? `🕌 الصدى: مفعّل (${this.echo.amt}%)` : 'الصدى: متوقف'); };
    $('[data-p=echoAmt]').oninput = (e) => this.setEcho(true, +e.target.value, true);
    $('[data-p=loop]').onclick = () => { this.setLoop(!this.loop); this.hooks.toast(this.loop ? 'تكرار المقطع: مفعّل' : 'تكرار المقطع: متوقف'); };
    $('[data-p=speed]').onclick = () => {
      const seq = [1, 1.25, 1.5, 0.75], i = (seq.indexOf(a.playbackRate) + 1) % seq.length;
      this.setSpeed(seq[i]); this.hooks.onSpeed(seq[i]);
    };
    $('[data-p=more]').onclick = () => this.root.classList.toggle('open');
    $('[data-p=min]').onclick = () => this.setMini(true);
    this.mini.onclick = () => this.setMini(false);
    $('[data-p=prev]').onclick = () => this.stepAyah(-1);
    $('[data-p=next]').onclick = () => this.stepAyah(1);
    $('[data-p=setA]').onclick = () => this.mark('a');
    $('[data-p=setB]').onclick = () => this.mark('b');
    $('[data-p=clearAB]').onclick = () => { this.hooks.setAB(this.key, null); this.calc(); this.render(); this.hooks.toast('عاد النطاق إلى حدود الآيات'); };
    const seek = $('[data-p=seek]');
    seek.oninput = async () => {
      if (!this.rng) await this.ensure();
      if (this.rng) a.currentTime = this.rng.rs + (seek.value / 1000) * (this.rng.re - this.rng.rs);
    };
    const sel = $('[data-p=reader]');
    sel.innerHTML = READERS.map((r) => `<option value="${r.id}">${r.name}</option>`).join('');
    sel.onchange = () => {
      if (sel.value === 'local') { $('[data-p=file]').click(); return; }
      this.useReader(sel.value);
    };
    $('[data-p=file]').onchange = (e) => {
      const f = e.target.files[0];
      if (!f) { sel.value = this.reader; return; }
      if (this.localUrl) URL.revokeObjectURL(this.localUrl);
      this.localUrl = URL.createObjectURL(f);
      this.reader = 'local'; this.a.src = this.localUrl; this.tm = null; this.rng = null;
      this.hooks.toast('ملف محلي: ' + f.name + ' (توقيت تقريبي)');
    };

    const step = () => this.step();
    a.addEventListener('timeupdate', step);
    const raf = () => { if (!a.paused) { this.step(); requestAnimationFrame(raf); } };
    a.addEventListener('play', () => { requestAnimationFrame(raf); this.renderPlay(); });
    a.addEventListener('pause', () => { this.renderPlay(); this.renderTime(); });
    // آخر آية في السورة: الملف ينتهي قبل نهاية النطاق ← نفس منطق التكرار
    a.addEventListener('ended', () => {
      if (!this.rng) return this.renderPlay();
      if (this.onEnd && this.onEnd() !== false) return;
      a.currentTime = this.rng.rs;
      if (this.loop) a.play().catch(() => {}); else this.renderPlay();
      this.renderTime();                  // التظليل يعود لأول آية أو يختفي فوراً
    });
    a.addEventListener('waiting', () => this.root.classList.add('loading'));
    a.addEventListener('playing', () => this.root.classList.remove('loading'));
    a.addEventListener('error', () => {
      this.root.classList.remove('loading');
      if (a.src) this.hooks.toast('تعذّر تحميل الصوت — تحقّق من اتصال الإنترنت');
      this.renderPlay();
    });

    if ('mediaSession' in navigator) {
      const ms = navigator.mediaSession;
      ms.setActionHandler('play', () => this.play());
      ms.setActionHandler('pause', () => a.pause());
      try {
        ms.setActionHandler('previoustrack', () => (this.onTrack ? this.onTrack(-1) : this.stepAyah(-1)));
        ms.setActionHandler('nexttrack', () => (this.onTrack ? this.onTrack(1) : this.stepAyah(1)));
      } catch (e) { /* */ }
    }
  }

  src(s) {
    if (this.reader === 'local') return this.localUrl;
    if (LOCAL && this.reader === 'qaryou') return `_local/${p3(s)}.mp3`;
    const r = READERS.find((x) => x.id === this.reader);
    const u = r && r.audio ? r.audio(s) : null;
    return this.fx ? viaProxy(u) : u;            // بعد تفعيل الصدى يمرّ كل الصوت عبر الموقع
  }

  /** تحميل مقطع (سورة + آيات من/إلى). لا يبدأ التشغيل إلا بطلب، ولا يُحمَّل الصوت مسبقاً */
  load(item, title) {
    if (!item) { if (!this.a.paused) this.a.pause(); this.clearAyah(); this.root.classList.add('none'); return; }
    this.root.classList.remove('none');
    const key = `${item.s}:${item.a0}-${item.a1}`;
    if (this.key === key && this.s === item.s) { this.title = title; this.render(); return; }
    // نفس المقطع بعد «زيادة الورد» (نفس السورة ونفس أول آية): يتّسع النطاق دون قطع التشغيل
    if (this.item && this.s === item.s && this.item.a0 === item.a0) {
      this.item = { s: item.s, a0: item.a0, a1: item.a1 }; this.key = key; this.title = title;
      this.calc(); this.render(); return;
    }
    // مقطع آخر: إيقاف + تصفير الموضع إلى أول آية فيه (لا يبقى موضع قديم عالق) + مسح التظليل القديم فوراً
    if (!this.a.paused) this.a.pause();
    this.clearAyah();
    const newSurah = this.s !== item.s;
    this.item = { s: item.s, a0: item.a0, a1: item.a1 }; this.key = key; this.s = item.s; this.title = title;
    this.rng = null; this.fresh = true; this.fade(1);
    if (newSurah) {
      this.tm = null; this.approx = false;
      const u = this.src(item.s);
      if (u && this.a.src !== new URL(u, location.href).href) this.a.src = u;
      const rd = this.reader;
      fetchTimings(item.s, rd, this.nAyat(item.s)).then((j) => { if (this.s === item.s && this.reader === rd && j) { this.tm = j.ayat; this.approx = false; this.calc(); this.render(); } });
    } else {
      this.calc();
      if (this.rng && this.a.readyState >= 1) { try { this.a.currentTime = this.rng.rs; } catch (e) { /* */ } }
    }
    $title(this, title);
    if ('mediaSession' in navigator && title) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: title.main + ' · ' + title.sub, artist: readerName(this.reader), album: 'مصحف الأوقاف — رواية قالون',
        artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }],
      });
    }
    this.render();
  }

  /** يجهّز توقيت الآيات ونطاق التشغيل قبل أول تشغيل */
  async ensure() {
    const a = this.a, s = this.s;
    if (!this.item) return false;
    if (!this.tm) {
      const j = this.reader === 'local' ? null : await fetchTimings(s, this.reader, this.nAyat(s));
      if (j) { this.tm = j.ayat; this.approx = false; }
    }
    if (a.readyState < 1) {               // نحتاج المدة (للتقدير) وقابلية القفز
      a.preload = 'metadata';
      await new Promise((res, rej) => {
        const ok = () => { off(); res(); }, bad = () => { off(); rej(new Error('audio')); };
        const off = () => { a.removeEventListener('loadedmetadata', ok); a.removeEventListener('error', bad); };
        a.addEventListener('loadedmetadata', ok); a.addEventListener('error', bad);
        a.load();
        setTimeout(bad, 25000);
      });
    }
    if (this.s !== s) return false;
    if (!this.tm) { this.tm = estimate(this.hooks.lengths(s), s, a.duration); this.approx = true; }
    this.calc();
    return true;
  }

  calc() {
    if (!this.tm || !this.item) { this.rng = null; return; }
    const { a0, a1 } = this.item, T = this.tm;
    let rs = Math.max(0, T[a0 - 1][0] - PRE), re = T[a1 - 1][1] + POST;
    // البسملة: إن بدأ المقطع بأول آية من سورة (عدا الفاتحة والتوبة) وكان في صوت القارئ فجوة قبلها (بسملة/استعاذة)،
    // فابدأ من أول الملف لتُسمَع البسملة. القريو يبدأ مباشرة بالآية 1 (فجوة ≈0) فلا تتأثر. cap 6ث يقتصّ الصمت الطويل دون قطع البسملة.
    if (this.basmala !== false && a0 === 1 && this.s !== 1 && this.s !== 9 && T[0][0] > 1.5) rs = Math.max(0, T[0][0] - 6);
    const ab = this.manual();
    if (ab) { rs = ab.a; re = ab.b; }
    this.rng = { rs, re };
  }

  /** ضبط يدوي صالح (من v3 فقط؛ نقاط A-B القديمة من v1 تُتجاهل لأنها كانت تُفسد بداية المقطع) */
  manual() { const ab = this.hooks.getAB(this.key); return ab && ab.v === 3 && ab.b > ab.a ? ab : null; }

  /** الصدى: on/off وقوته 0–100. أول تفعيل يبني مسار WebAudio (جاف + صدى) ويحوّل الملف الحالي للمرور عبر الموقع */
  setEcho(on, amt = this.echo.amt, user = false) {
    if (on && !CAN_ECHO) { if (user) this.hooks.toast && this.hooks.toast('الصدى غير متاح على هذا الموقع (يحتاج خادماً)'); on = false; }
    this.echo = { on: !!on, amt: Math.max(0, Math.min(100, Math.round(amt))) };
    if (this.echo.on && !this.fx && user) this.buildFx();
    if (this.fx) {
      const w = this.echo.on ? (this.echo.amt / 100) * 1.1 : 0, t = this.fx.ctx.currentTime;
      this.fx.wet.gain.setTargetAtTime(w, t, 0.05);
      this.fx.dry.gain.setTargetAtTime(this.echo.on ? 1 - this.echo.amt / 400 : 1, t, 0.05);
    }
    const b = this.$('[data-p=echo]'); if (b) b.classList.toggle('on', this.echo.on);
    const r = this.$('[data-p=echoAmt]'); if (r) { r.value = this.echo.amt; r.closest('.echo-amt')?.classList.toggle('hidden', !this.echo.on); }
    const v = this.$('[data-p=echoV]'); if (v) v.textContent = this.echo.amt + '%';
    this.hooks.onEcho && this.hooks.onEcho({ ...this.echo });
  }
  buildFx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.hooks.toast('المتصفح لا يدعم الصدى'); this.echo.on = false; return; }
    const a = this.a, ctx = new AC();
    const t = a.currentTime, playing = !a.paused, cur = a.currentSrc || a.src;
    a.crossOrigin = 'anonymous';
    const src = ctx.createMediaElementSource(a);
    const dry = ctx.createGain(), wet = ctx.createGain(), conv = ctx.createConvolver(), pre = ctx.createDelay(0.2);
    conv.buffer = impulse(ctx); pre.delayTime.value = 0.025; wet.gain.value = 0;
    const out = ctx.createGain();                       // v32: مخرج رئيسي — للخفوت الناعم في الآيفون (حيث volume لا يعمل)
    out.connect(ctx.destination);
    src.connect(dry).connect(out);
    src.connect(pre).connect(conv).connect(wet).connect(out);
    this.fx = { ctx, wet, dry, out };
    // الملف الحالي (إن كان من سيرفر خارجي) يُعاد فتحه عبر الموقع من نفس الموضع
    const nu = viaProxy(cur);
    if (cur && nu !== cur) {
      a.src = nu;
      const go = () => { a.removeEventListener('loadedmetadata', go); try { a.currentTime = t; } catch (e) { /* */ } if (playing) a.play().catch(() => {}); };
      a.addEventListener('loadedmetadata', go); a.load();
    }
  }
  async play() {
    const a = this.a;
    if (this.echo.on && !this.fx) this.buildFx();          // الصدى محفوظ من جلسة سابقة: يُبنى مع أول لمسة تشغيل
    if (this.fx && this.fx.ctx.state === 'suspended') this.fx.ctx.resume().catch(() => {});
    this.root.classList.add('loading');
    try { if (!(await this.ensure())) return; }
    catch (e) { this.root.classList.remove('loading'); this.hooks.toast('تعذّر تحميل الصوت — تحقّق من اتصال الإنترنت'); return; }
    const { rs, re } = this.rng;
    // أول تشغيل لمقطع جديد، أو موضع خارج المقطع ← من أول آية في المقطع (لا من أول السورة أبداً)
    if (this.fresh || a.currentTime < rs - 0.3 || a.currentTime >= re - 0.05) a.currentTime = rs;
    this.fresh = false;
    try { await a.play(); } catch (e) { this.root.classList.remove('loading'); }
  }
  toggle() { if (this.a.paused) this.play(); else this.a.pause(); }
  playFromStart() { this.fresh = true; this.play(); }

  /** متابعة الوقت (rAF + timeupdate): عند نهاية آخر آية يعود فوراً لأول آية ما دام التكرار مفعّلاً، ولا يخرج عن المقطع */
  /** v32: خفوت ناعم — يرتفع الصوت خلال 0.15ث في أول المقطع وينخفض في آخر 0.25ث، فلا يُسمع قطع حادّ
   * عند آية وصلها القارئ بما بعدها. (volume في أغلب المتصفحات؛ مخرج Web Audio إن كان مبنياً للصدى — ومنه الآيفون) */
  fade(f) {
    f = Math.max(0, Math.min(1, f));
    if (Math.abs(f - (this._f ?? 1)) < 0.02) return;
    this._f = f;
    if (this.fx && this.fx.out) this.fx.out.gain.setTargetAtTime(f, this.fx.ctx.currentTime, 0.015);
    else try { this.a.volume = f; } catch (e) { /* */ }
  }
  step() {
    const a = this.a, r = this.rng;
    if (r && !a.paused && !a.seeking) {
      const t = a.currentTime;
      this.fade(Math.min((r.re - t) / 0.25, (t - r.rs + 0.02) / 0.15, 1));
      if (t >= r.re - 0.03) {
        if (this.onEnd && this.onEnd() !== false) return this.renderTime();
        a.currentTime = r.rs;
        if (!this.loop) { a.pause(); this.fade(1); }
      } else if (t < r.rs - 0.6) a.currentTime = r.rs;      // قبل المقطع (موضع عالق) ← أوله
    }
    this.renderTime();
  }

  ayahAt(t) {
    if (!this.tm || !this.item) return null;
    // بداية الآية الفعلية (بالثواني، نفس وحدة currentTime) بهامش 0.05ث فقط — لا تقدّم ملحوظ للتظليل
    for (let k = this.item.a1; k >= this.item.a0; k--) if (this.tm[k - 1] && t >= this.tm[k - 1][0] - 0.05) return k;
    return this.item.a0;
  }
  async stepAyah(d) {
    if (!this.rng && !(await this.ensure().catch(() => false))) return;
    const cur = this.ayahAt(this.a.currentTime) || this.item.a0;
    const k = Math.min(this.item.a1, Math.max(this.item.a0, cur + d));
    this.a.currentTime = Math.max(this.rng.rs, this.tm[k - 1][0] - PRE);
    if (this.a.paused) this.play();
  }

  mark(which) {
    if (!this.key) return;
    const t = this.a.currentTime || 0;
    const ab = { ...(this.manual() || (this.rng ? { a: this.rng.rs, b: this.rng.re } : { a: 0, b: 0 })), v: 3 };
    ab[which] = t;
    if (ab.b && ab.a > ab.b) [ab.a, ab.b] = [ab.b, ab.a];
    this.hooks.setAB(this.key, ab);
    this.calc(); this.render();
    this.hooks.toast(which === 'a' ? `بداية المقطع عند ${fmtT(t)}` : `نهاية المقطع عند ${fmtT(t)}`);
  }

  setMini(v) {
    this.root.classList.toggle('is-mini', v);
    this.mini.classList.toggle('show', v);
    if (v) this.root.classList.remove('open');
    this.hooks.onMini(v);
  }
  setLoop(v) { this.loop = v; this.$('[data-p=loop]').classList.toggle('on', v); this.hooks.onLoop?.(v); }
  setSpeed(v) { this.a.playbackRate = v; const e = this.$('[data-p=speed] span') || this.$('[data-p=speed]'); e.textContent = v + 'x'; }
  /** تبديل القارئ أثناء الاستعمال: يُحفظ الاختيار ويُعاد تحميل المقطع الحالي بصوت القارئ الجديد وتوقيته */
  useReader(id) {
    if (!READERS.some((r) => r.id === id && r.id !== 'local')) return;
    const playing = !this.a.paused;
    this.reader = id; this.$('[data-p=reader]').value = id; this.hooks.onReader(id);
    const it = this.item; this.item = null; this.s = null; this.tm = null;
    if (it) { this.load(it, this.title); if (playing) this.play(); }
    if ('mediaSession' in navigator && navigator.mediaSession.metadata) navigator.mediaSession.metadata.artist = readerName(id);
  }
  setReader(id) { this.reader = READERS.some((r) => r.id === id && r.id !== 'local') ? id : 'qaryou'; this.$('[data-p=reader]').value = this.reader; }
  /** عدد آيات السورة من الخريطة (لرفض أي توقيت لا يطابقها) */
  nAyat(s) { try { return this.hooks.ayatCount ? this.hooks.ayatCount(s) : 0; } catch (e) { return 0; } }

  render() { this.renderTime(); this.renderPlay(); }
  clearAyah() { if (this.curAyah != null) { this.curAyah = null; this.hooks.onAyah?.(null, null); } }
  renderTime() {
    const a = this.a, r = this.rng, it = this.item;
    if (!it) return;
    const cur = r ? Math.min(Math.max(a.currentTime - r.rs, 0), r.re - r.rs) : 0;
    const len = r ? r.re - r.rs : NaN;
    const k = r && !a.paused ? this.ayahAt(a.currentTime) : null;
    // الآية المقروءة الآن ← تظليل متزامن على صور الأسطر (null عند الإيقاف فيختفي التظليل)
    if (k !== this.curAyah) { this.curAyah = k; this.hooks.onAyah?.(k ? it.s : null, k); }
    const ab = this.manual();
    const rangeTxt = it.a0 === it.a1 ? `آية ${it.a0}` : `الآيات ${it.a0}–${it.a1}`;
    this.$('[data-p=sub]').innerHTML = `${rangeTxt}${k ? ` · <b>الآن ${k}</b>` : ''}${ab ? ' · ضبط يدوي' : this.approx ? ' · <span title="توقيت تقريبي من أطوال الآيات">≈ تقريبي</span>' : ''}`;
    this.$('[data-p=time]').textContent = r ? `${fmtT(cur)} / ${fmtT(len)}` : '';
    const f = r && len > 0 ? cur / len : 0;
    this.$('[data-p=seek]').value = Math.round(f * 1000);
    this.$('[data-p=fill]').style.width = (f * 100).toFixed(1) + '%';
    this.mini.style.setProperty('--p', (f * 100).toFixed(1));
    this.$('[data-p=abinfo]').textContent = r ? `${fmtT(r.rs)} ← ${fmtT(r.re)} من ملف السورة` : 'يُحسب النطاق عند أول تشغيل';
  }
  renderPlay() {
    const p = !this.a.paused;
    this.$('[data-p=play]').innerHTML = p ? '❚❚' : '▶';
    this.$('[data-p=play]').setAttribute('aria-label', p ? 'إيقاف' : 'تشغيل آيات المقطع');
    this.root.classList.toggle('playing', p);
    this.mini.classList.toggle('playing', p);
    this.mini.querySelector('b').textContent = p ? '❚❚' : '♪';
    this.hooks.onPlay?.(p);
  }
}

function $title(pl, t) { if (t) pl.$('[data-p=title]').textContent = t.main; }
