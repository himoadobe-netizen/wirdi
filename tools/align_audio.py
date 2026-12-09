"""مطابقة صوت سورة كاملة مع آياتها (دون قاعدة التوقيتات المشفّرة).
1) ffmpeg silencedetect → كل وقفات القارئ.
2) طول كل آية «بالبكسل» من خريطة المصحف (مواضع علامات الآيات في صور الأسطر) ≈ مدة تلاوتها.
3) برمجة ديناميكية تختار من بين الوقفات N حدّاً تجعل مدد الآيات أقرب ما تكون لأطوالها، مع تفضيل الوقفات الأطول.
الاستعمال: python align_audio.py <mp3> <surah> <mushaf.json> <out.json>
"""
import sys, os, json, math, re, subprocess
import numpy as np

mp3, S, MAP, OUT = sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4]
R_EDGE, L_EDGE, MARK = 1085, 35, 60

# ---------- أطوال الآيات من الخريطة ----------
D = json.load(open(MAP, encoding="utf-8"))
N = D["surahs"][S - 1]["ayat"]
length = [0.0] * (N + 1)
for r in D["lines"]:
    if r[0] != 3 or r[1] != S:
        continue
    a0, xs = r[2], r[5]
    x = R_EDGE
    for j, mx in enumerate(xs):          # كل علامة تُنهي الآية a0+j
        length[a0 + j] += max(x - mx, 10)
        x = mx
    if not (r[4] == 1 and xs):            # بقية السطر تتبع الآية الجارية
        length[a0 + len(xs)] += max(x - L_EDGE, 0)
lens = np.array(length[1:], float)
# الحروف المقطّعة (آية أولى قصيرة جداً بالبكسل مثل «الم») تُتلى بمدود لازمة طويلة
if lens[0] < 220 and N > 3:
    lens[0] = 900
assert (lens > 0).all(), "آية بطول صفر"

# ملفات القريو تبدأ مباشرة بالآية 1 — لا استعاذة ولا بسملة قبلها
# (تحقّق 2026-12-06 بتفريغ أول ثوانٍ من السور 30–37: الروم «ألف لام ميم» عند 0ث، يس «يا سين» عند 0ث…)
# الافتراض القديم (مقطعان وهميان قبل الآية 1) كان يزيح بداية كل سورة بآية أو أكثر.
P = 0
NA = N
lens = np.concatenate([np.full(P, 800.0), lens])
N = NA + P

# ---------- الوقفات ----------
dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp3],
                           capture_output=True, text=True).stdout)
log = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", mp3, "-af", "silencedetect=noise=-%sdB:d=%s" % (os.environ.get("ALIGN_DB", "28"), os.environ.get("ALIGN_D", "0.20")), "-f", "null", "-"],
                     capture_output=True, text=True).stderr
st = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", log)]
en = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
sil = [(a, b) for a, b in zip(st, en) if b > a]
if len(st) > len(en):                     # صمت حتى النهاية
    sil.append((st[-1], dur))
# نهاية التلاوة = بداية آخر صمت طويل قرب النهاية، وإلا نهاية الملف
speech_end = sil[-1][0] if sil and sil[-1][1] >= dur - 0.5 else dur
# عقدة بداية ثابتة: من 0 إلى نهاية الصمت الأول إن بدأ الملف بصمت (بداية الآية 1)
lead = sil[0][1] if sil and sil[0][0] <= 0.05 else 0.0
cand = [(0.0, lead)] + [(a, b) for a, b in sil if a > 0.05 and b < speech_end - 0.2]
mid = np.array([(a + b) / 2 for a, b in cand])
w = np.array([b - a for a, b in cand])
m = len(cand)
print(f"duration {dur:.1f}s  speech_end {speech_end:.1f}  pauses {m}  ayat {N}")

# ---------- منحنى تقدّم القراءة (اختياري): tools/asr/SSS.json من asr_words.py ----------
# يعطي عدد الحروف المقروءة حتى كل لحظة. الحدود نفسها تبقى من الخريطة: الآية k تنتهي حيث
# نسبة المقروء = نسبة موضع علامتها على الأسطر (طول تراكمي بالبكسل). النموذج لا يحدّد الحدود.
import os, unicodedata
ASR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "asr", f"{S:03d}.json")
Fn = None
if os.path.exists(ASR) and os.environ.get("ALIGN_ASR", "1") == "1":
    W = json.load(open(ASR, encoding="utf-8"))["words"]
    def nch(t):   # حروف عربية أساسية فقط (بلا تشكيل)
        return sum(1 for c in t if "ء" <= c <= "ي")
    ts, cs, c = [0.0], [0.0], 0.0
    for a, b, t in W:
        if a < ts[-1]: a = ts[-1]
        b = max(b, a)
        ts += [a, b]; cs += [c, c + nch(t)]; c += nch(t)
    Ctot = c
    Tn = np.append(mid, speech_end)
    Fn = np.interp(Tn, ts, cs)                       # الحروف المقروءة عند كل عقدة
    Pk = np.cumsum(lens) / lens.sum() * Ctot          # الحروف المتوقعة عند نهاية كل آية (من الخريطة)
    Sk = np.maximum(6.0, 0.2 * lens / lens.sum() * Ctot)
    print(f"asr: {len(W)} words, {Ctot:.0f} letters")

# ---------- البرمجة الديناميكية ----------
BETA = 0.55          # مكافأة الوقفة الطويلة
def solve(i0, fac=None):
    t0 = mid[i0]
    OVER = 1.2                                   # نَفَس + مدّ الوقف في آخر كل آية (ثوانٍ)
    rate = (speech_end - t0 - OVER * N) / lens.sum()
    INF = 1e18
    T = np.append(mid, speech_end)
    best = np.full(m + 1, INF); best[i0] = 0.0        # المؤشر m = نهاية التلاوة
    bonus = np.append(np.minimum(w, 1.6), 0.0)
    back = np.zeros((N, m + 1), int)
    for k in range(N):
        exp_d = (rate * lens[k] + OVER) * (fac[k] if fac is not None else 1.0)
        d = T[None, :] - T[:, None]                     # من i إلى j
        with np.errstate(divide="ignore", invalid="ignore"):
            c = np.where(d > 0.25, np.log(np.maximum(d, 1e-3) / exp_d) ** 2, INF)
        if Fn is not None:                              # بعد موضع نهاية الآية عن موضع علامتها في النص
            c = 0.5 * c + np.minimum(((Fn - Pk[k]) / Sk[k]) ** 2, 9.0)[None, :]
        tot = best[:, None] + c
        arg = tot.argmin(axis=0)
        nb = tot[arg, np.arange(m + 1)] - BETA * bonus
        if k < N - 1:
            nb[m] = INF                                   # النهاية للآية الأخيرة فقط
        else:
            nb[:m] = INF
        back[k] = arg; best = nb
    path = [m]
    for k in range(N - 1, -1, -1):
        path.append(back[k][path[-1]])
    path.reverse()                                        # [i0, b1, ..., bN=m]
    return best[m], path, rate, OVER

score, path, rate, OVER = solve(0)                 # التلاوة تبدأ من أول الملف
# تمرير ثانٍ: سرعة القارئ ليست ثابتة على طول السورة ← معامل سرعة محلي (وسيط نافذة 9 آيات) ثم إعادة الحل
import os
for _ in range(int(os.environ.get("ALIGN_PASSES", "2")) - 1):
    Tm = np.append(mid, speech_end)
    act = np.array([Tm[path[k + 1]] - Tm[path[k]] for k in range(N)])
    r = act / (rate * lens + OVER)
    H = 4
    fac = np.array([np.median(r[max(0, k - H):k + H + 1]) for k in range(N)])
    fac = np.clip(fac, 0.6, 1.6)
    score, path, rate, OVER = solve(0, fac)

def bounds(i):
    return (cand[i][0], cand[i][1]) if i < m else (speech_end, dur)
ayat = []
for k in range(P, N):
    s = bounds(path[k])[1]                                # بعد انتهاء الوقفة السابقة
    e = bounds(path[k + 1])[0]                            # بداية الوقفة التالية
    ayat.append([round(s, 2), round(e, 2)])
pre_end = lead
ratios = [(e - s) / (rate * lens[k + P] + OVER) for k, (s, e) in enumerate(ayat)]
check = [k + 1 for k, r in enumerate(ratios) if r < 0.65 or r > 1.4]
res = {"surah": S, "check": check, "reader": "qaryou", "source": "pauses+asr-progress" if Fn is not None else "auto-pauses", "duration": round(dur, 2),
       "pre": [0, round(pre_end, 2)], "ayat": ayat}
json.dump(res, open(OUT, "w", encoding="utf-8"), separators=(",", ":"))

# تقرير: نسبة المدة الفعلية للمتوقعة
ratios = [(e - s) / (rate * lens[k + P] + OVER) for k, (s, e) in enumerate(ayat)]
print(f"score {score:.2f}  rate {rate:.4f}s/px  pre 0-{pre_end:.1f}s")
for k, (s, e) in enumerate(ayat):
    print(f"{k+1:3d}  {s:7.2f} - {e:7.2f}  ({e-s:5.1f}s, x{ratios[k]:.2f})")
