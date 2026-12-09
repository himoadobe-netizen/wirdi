"""فحص ربط الصوت بالآيات آلياً — للمراجعة فقط، لا يغيّر أي توقيت.
لكل حدّ بين آيتين يقيس:
  1) cut  : هل يقطع الحدّ كلمةً منطوقة (من تفريغ Whisper tools/asr/SSS.json)؟
  2) drift: الفرق بين نسبة المقروء فعلاً (حروف التفريغ) ونسبة موضع علامة الآية في المصحف
            (طول تراكمي بالبكسل من mushaf.json)، مقيساً بمتوسط طول الآية. الحدود مرجعها الخريطة دائماً.
  3) dur  : نسبة مدة الآية إلى المتوقع من طولها.
ثم يقترح (suggest) أقرب فجوة بين كلمتين يكون عندها المقروء مطابقاً لموضع العلامة.
الاستعمال: python tools/verify_sync.py [18 114]   ← tools/review/report.json + report.md
"""
import sys, os, json
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(HERE, "..", "public")
OUTD = os.path.join(HERE, "review"); os.makedirs(OUTD, exist_ok=True)
D = json.load(open(os.path.join(PUB, "data", "mushaf.json"), encoding="utf-8"))
T = json.load(open(os.path.join(PUB, "data", "timings.json"), encoding="utf-8"))["surahs"]
a0s, a1s = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (18, 114)
R_EDGE, L_EDGE = 1085, 35

def lengths(S):
    N = D["surahs"][S - 1]["ayat"]; L = [0.0] * (N + 1)
    for r in D["lines"]:
        if not r or r[0] != 3 or r[1] != S: continue
        a0, xs, x = r[2], r[5], R_EDGE
        for j, mx in enumerate(xs):
            L[a0 + j] += max(x - mx, 10); x = mx
        if not (r[4] == 1 and xs): L[a0 + len(xs)] += max(x - L_EDGE, 0)
    return np.array(L[1:], float)

def nch(t): return sum(1 for c in t if "ء" <= c <= "ي")

report = {"v": 1, "surahs": {}}
md = ["# تقرير فحص ربط الصوت بالآيات", "", "| السورة | الآيات | سليمة | مشكوك | خطأ محتمل | الثقة |", "|---|---|---|---|---|---|"]
for S in range(a0s, a1s + 1):
    name = D["surahs"][S - 1]["name"]
    if str(S) not in T: continue
    A = T[str(S)]["ayat"]; N = len(A); lens = lengths(S)
    fa = os.path.join(HERE, "asr", f"{S:03d}.json")
    if not os.path.exists(fa):
        report["surahs"][str(S)] = {"name": name, "asr": False}; continue
    W = [w for w in json.load(open(fa, encoding="utf-8"))["words"] if nch(w[2])]
    # منحنى الحروف المقروءة مع الزمن
    ts, cs, c = [0.0], [0.0], 0.0
    for a, b, t in W:
        a = max(a, ts[-1]); b = max(b, a)
        ts += [a, b]; cs += [c, c + nch(t)]; c += nch(t)
    Ctot = c or 1
    Pk = np.cumsum(lens) / lens.sum() * Ctot            # الحروف المتوقعة عند نهاية كل آية
    avg = Ctot / N
    gaps = [(W[i][1], W[i + 1][0]) for i in range(len(W) - 1)]   # فجوات بين الكلمات
    gmid = np.array([(a + b) / 2 for a, b in gaps]) if gaps else np.array([])
    gF = np.interp(gmid, ts, cs) if len(gmid) else gmid
    rate = (A[-1][1] - A[0][0]) / lens.sum()
    res = []
    for k in range(N):
        s, e = A[k]
        it = {"a": k + 1, "s": s, "e": e, "flags": []}
        dur = (e - s) / (rate * lens[k] + 0.6)
        if dur < 0.45 or dur > 2.2: it["flags"].append("dur")
        if k < N - 1:
            bt = (e + A[k + 1][0]) / 2
            if any(a < bt - 0.08 and b > bt + 0.08 for a, b, _ in W): it["flags"].append("cut")
            drift = (np.interp(bt, ts, cs) - Pk[k]) / avg
            it["drift"] = round(float(drift), 2)
            if abs(drift) > 0.6: it["flags"].append("drift")
            if len(gmid):   # اقتراح: فجوة حروفها أقرب لموضع العلامة، مع تفضيل الأقرب زمناً
                cost = np.abs(gF - Pk[k]) / avg + 0.02 * np.abs(gmid - bt)
                j = int(cost.argmin())
                if abs(gmid[j] - bt) > 0.5: it["suggest"] = [round(gaps[j][0], 2), round(gaps[j][1], 2)]
        it["words"] = " ".join(t for a, b, t in W if a >= s - 0.1 and b <= e + 0.1)
        bad = "cut" in it["flags"] or ("drift" in it["flags"] and abs(it.get("drift", 0)) > 1.0)
        it["level"] = "bad" if bad else ("doubt" if it["flags"] else "ok")
        res.append(it)
    nb = sum(r["level"] == "bad" for r in res); nd = sum(r["level"] == "doubt" for r in res)
    conf = round(100 * (1 - (nb + 0.4 * nd) / N))
    report["surahs"][str(S)] = {"name": name, "asr": True, "conf": conf, "bad": nb, "doubt": nd, "ayat": res}
    md.append(f"| {S} {name} | {N} | {N-nb-nd} | {nd} | {nb} | {conf}% |")
    print(f"{S:3d} {name}: ثقة {conf}%  خطأ {nb}  مشكوك {nd}", flush=True)

json.dump(report, open(os.path.join(OUTD, "report.json"), "w", encoding="utf-8"), ensure_ascii=False)
os.makedirs(os.path.join(PUB, "_local"), exist_ok=True)
json.dump(report, open(os.path.join(PUB, "_local", "report.json"), "w", encoding="utf-8"), ensure_ascii=False)
md += ["", "**cut** = الحدّ يقطع كلمة · **drift** = انزياح عن موضع العلامة (بوحدة الآية) · **dur** = مدة غير متناسبة."]
open(os.path.join(OUTD, "report.md"), "w", encoding="utf-8").write("\n".join(md))
print("report → tools/review/report.md")
