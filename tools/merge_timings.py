"""دمج ملفات التوقيت public/data/timings/SSS.json في ملف موحّد public/data/timings.json يقرؤه المشغّل مرة واحدة.
الاستعمال (من جذر المشروع): python tools/merge_timings.py
"""
import json, os, glob
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "data")
out = {"v": 1, "reader": "qaryou", "surahs": {}}
for f in sorted(glob.glob(os.path.join(ROOT, "timings", "[0-9][0-9][0-9].json"))):
    j = json.load(open(f, encoding="utf-8"))
    s = int(os.path.basename(f)[:3])
    a = j["ayat"]
    if any(e <= b or (i and b < a[i - 1][1] - 0.01) for i, (b, e) in enumerate(a)):
        print(f"تخطٍّ {s:03d}: توقيت غير متصاعد — يُستعمل التقدير بدله"); continue
    out["surahs"][str(s)] = {k: j[k] for k in ("ayat", "duration", "check", "source") if k in j}
json.dump(out, open(os.path.join(ROOT, "timings.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
miss = [s for s in range(1, 115) if str(s) not in out["surahs"]]
print(f"timings.json: {len(out['surahs'])} سورة · ناقص {len(miss)}" + (f": {miss}" if miss else ""))
