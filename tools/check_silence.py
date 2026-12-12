# فحص توقيت قارئ بالوقفات الحقيقية في صوته (ffmpeg silencedetect) — محلي بالكامل، بلا نماذج.
# المبدأ: التوقيت الحالي هو الأساس، والصمت للتدقيق فقط:
#   - وقفة قريبة من حدّ الآية (≤ NEAR ث) ← نقرّب النهاية/البداية إليها (إصلاح القطع)
#   - وقفة داخل الآية بعيدة عن حدّها ← تُتجاهل (وقف داخل الآية)
#   - لا وقفة قرب الحدّ ← «موصولة» (وصل)، يبقى التوقيت كما هو
#   - مدة آية شاذة مقارنة بطول نصها ← تُسجَّل للمراجعة ولا تُعدَّل
# حدود الآيات (أيّ آية) تبقى من mushaf.json وملف التوقيت؛ هذا يحرّك الثواني فقط.
# python tools/check_silence.py public/data/timings_jm/moaad_benhamed.json "https://quran-audio.abdeljawad.com/audio/moaad_benhamed/{s3}.mp3" [--surahs 1,112] [--apply]
import json, os, re, shutil, subprocess, sys, statistics, tempfile, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NOISE, MIND = '-35dB', 0.15        # عتبة الصمت وأقل مدة له
NEAR = 0.8                         # أبعد مسافة بين الحدّ ووقفة لنعدّها «وقفة الحدّ»
TAIL, HEAD = 0.08, 0.05            # ذيل بعد آخر صوت / هامش قبل أول صوت

M = json.load(open(ROOT / 'public/data/mushaf.json', encoding='utf-8'))
NAYAT = [s['ayat'] for s in M['surahs']]
AR = re.compile(r'[ء-يٱ]')
LET = {}
for ln in M['lines']:
    if ln[0] == 3:
        pass
# أطوال الآيات بالحروف من أسطر المصحف (نص نظيف لكل سطر مع مواضع نهايات الآيات غير متاح حرفياً لكل آية)،
# فنستعمل تقريب: حصة كل آية = عدد الأسطر التي تمسّها. كافٍ لاكتشاف الشذوذ الكبير فقط.
for ln in M['lines']:
    if ln[0] != 3: continue
    s, a0, ends = ln[1], ln[2], ln[5]
    a1 = a0 + len(ends)
    for a in range(a0, a1 + 1):
        if a <= NAYAT[s - 1]: LET[(s, a)] = LET.get((s, a), 0) + 1 / (a1 - a0 + 1)


def silences(url):
    """يفكّ الصوت محلياً (mono 8kHz) ويحسب طاقة كل 20ms، ثم عتبة صمت تكيّفية لكل ملف:
    أرضية الضجيج (نسبة 10%) + ثلث المسافة بينها وبين مستوى الكلام (نسبة 70%) — تعمل مع التسجيلات المختلفة."""
    import numpy as np
    tmp = None
    src = url
    if url.startswith('http'):
        fd, tmp = tempfile.mkstemp(suffix='.mp3')
        os.close(fd)
        for att in range(3):
            try:
                req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
                with urllib.request.urlopen(req, timeout=300) as r, open(tmp, 'wb') as out:
                    shutil.copyfileobj(r, out, 65536)
                break
            except Exception:
                if att == 2: raise
                time.sleep(2 * (att + 1))
        src = tmp
    try:
        p = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-loglevel', 'error', '-i', src, '-ac', '1', '-ar', '8000', '-f', 's16le', '-'],
                           capture_output=True, timeout=900)
    finally:
        if tmp and os.path.exists(tmp): os.unlink(tmp)
    x = np.frombuffer(p.stdout, dtype=np.int16).astype(np.float32)
    F = 160                                   # 20ms
    n = len(x) // F
    if n < 10: return [], len(x) / 8000
    e = 10 * np.log10((x[:n * F].reshape(n, F) ** 2).mean(1) + 1e-3)
    lo, hi = np.percentile(e, 10), np.percentile(e, 70)
    th = lo + (hi - lo) / 3
    q = e < th
    out, i = [], 0
    while i < n:
        if q[i]:
            j = i
            while j < n and q[j]: j += 1
            if (j - i) * 0.02 >= MIND: out.append((i * 0.02, j * 0.02))
            i = j
        else: i += 1
    return out, len(x) / 8000


def near_sil(S, t):
    best = None
    for a, b in S:
        d = 0 if a <= t <= b else min(abs(t - a), abs(t - b))
        if d <= NEAR and (best is None or d < best[0]): best = (d, a, b)
    return best


def check(s, T, url_tpl):
    """لكل حدّ بين آيتين: الوقفة الفاصلة هي آخر وقفة في المنطقة [نهاية الآية − 0.4، بداية التالية + 0.4]
    (الأقرب لبداية الآية التالية). الوقفات قبل ذلك داخل الآية فتُتجاهل.
    النهاية الصحيحة = بداية تلك الوقفة + ذيل قصير؛ وبداية التالية لا تتأخر عن نهاية الوقفة."""
    url = url_tpl.format(s=s, s3=f'{s:03d}')
    try:
        S, total = silences(url)
    except Exception as ex:
        return s, [list(x) for x in T], {'ok': 0, 'fixEnd': [], 'fixStart': [], 'wasl': [], 'odd': [], 'nsil': -1, 'err': str(ex)}
    T = [list(x) for x in T]
    rep = {'ok': 0, 'fixEnd': [], 'fixStart': [], 'wasl': [], 'odd': [], 'nsil': len(S)}
    if not S or total < 1:
        return s, T, rep
    n = len(T)
    for k in range(n):
        e = T[k][1]
        nxt = T[k + 1][0] if k + 1 < n else min(total, e + 3)
        cand = [(a, b) for a, b in S if b > e - 0.4 and a < nxt + 0.4 and a > T[k][0] + 0.3]
        if not cand:
            if k + 1 < n and nxt - e > 0.05:          # لا وقفة: وصل — لا نترك فجوة مقطوعة بين الآيتين
                rep['fixEnd'].append([k + 1, round(e, 3), round(nxt, 3)]); T[k][1] = round(nxt, 3)
            rep['wasl'].append(k + 1); continue
        if k + 1 < n and nxt - e > 2.5:              # فجوة طويلة (رجوع/تكرار من القارئ استبعده المصدر): أقرب وقفة لنهاية الآية فقط
            cand = [c for c in cand if c[0] <= e + 1.2]
            if not cand: rep['wasl'].append(k + 1); continue
            a, b = cand[0]
        else:
            a, b = cand[-1] if k + 1 < n else cand[0]
        changed = False
        ne = round(min(a + TAIL, (T[k + 1][0] if k + 1 < n else total) - 0.02), 3)
        if abs(ne - e) > 0.04: rep['fixEnd'].append([k + 1, round(e, 3), ne]); T[k][1] = ne; changed = True
        if k + 1 < n:
            st = T[k + 1][0]
            ns = round(max(b - HEAD, T[k][1] + 0.02), 3)
            if st - e > 2.5: ns = st
            if st > ns + 0.04: rep['fixStart'].append([k + 2, round(st, 3), ns]); T[k + 1][0] = ns; changed = True
        if not changed: rep['ok'] += 1
    # مدد شاذة (سرعة القراءة لكل سطر مقارنة بوسيط السورة)
    rates = []
    for k in range(n):
        w = LET.get((s, k + 1))
        if w: rates.append(((T[k][1] - T[k][0]) / w, k + 1))
    if len(rates) >= 5:
        med = statistics.median(r for r, _ in rates)
        rep['odd'] = [a for r, a in rates if r > med * 2.6 or r < med * 0.3]
    return s, T, rep


def main():
    tf, url_tpl = Path(sys.argv[1]), sys.argv[2]
    args = sys.argv[3:]
    only = None
    if '--surahs' in args: only = [int(x) for x in args[args.index('--surahs') + 1].split(',')]
    D = json.load(open(tf, encoding='utf-8'))
    todo = [s for s in range(1, 115) if str(s) in D['surahs'] and (not only or s in only)]
    res = {}
    workers = 1 if url_tpl.startswith('http') else 4
    with ThreadPoolExecutor(workers) as ex:
        for s, T, rep in ex.map(lambda s: check(s, D['surahs'][str(s)], url_tpl), todo):
            res[s] = (T, rep)
            err = f" ERR:{rep['err']}" if 'err' in rep else ''
            print(f"{s:3d}: ok {rep['ok']:3d} fixEnd {len(rep['fixEnd']):3d} fixStart {len(rep['fixStart']):3d} wasl {len(rep['wasl']):3d} odd {rep['odd'][:6]} sil {rep['nsil']}{err}", flush=True)
    tot = {k: sum((len(r[k]) if isinstance(r[k], list) else r[k]) for _, r in res.values()) for k in ('ok', 'fixEnd', 'fixStart', 'wasl', 'odd')}
    print('TOTAL', tot)
    out = ROOT / 'tools/out'; out.mkdir(exist_ok=True)
    json.dump({str(s): r for s, (_, r) in sorted(res.items())}, open(out / f'silence_{tf.stem}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    if '--apply' in args:
        for s, (T, _) in res.items(): D['surahs'][str(s)] = T
        D['silenceFix'] = 'tools/check_silence.py'
        json.dump(D, open(tf, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        print('applied ->', tf)


if __name__ == '__main__':
    main()
