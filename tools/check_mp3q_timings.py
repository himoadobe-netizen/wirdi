# فحص حدود الآيات لتوقيتات mp3quran مقابل مصحف الأوقاف (العدّ المدني الأول، 6214 آية):
# تطابق عدد آيات السورة لا يكفي — قد تتساوى الأعداد مع اختلاف مواضع رؤوس الآي (ترقيم mp3quran كوفي لكل القرّاء).
# المرجعان (كلاهما من خريطة مصحف الأوقاف نفسها):
#   (1) توقيت القريو (data/timings.json) إن كان سليماً للسورة (قائمة check قصيرة): نسبة مدة كل آية ÷ نسبتها عنده خارج [0.45, 2.2]
#   (2) أطوال الآيات بالبكسل (mushaf.json): نسبتان شاذتان متجاورتان باتجاهين متعاكسين خارج [0.55, 1.8] = انزياح حدّ آية
# لأن الترقيم واحد لكل القرّاء، تُرفض السورة للجميع إن شُكّ فيها عند أي قارئ. المرفوض يعمل بالتوقيت التقريبي.
# python tools/check_mp3q_timings.py [--apply]
import json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
M = json.load(open(ROOT / 'public/data/mushaf.json', encoding='utf-8'))
Q = json.load(open(ROOT / 'public/data/timings.json', encoding='utf-8'))['surahs']
FILES = sorted((ROOT / 'public/data/timings_mq').glob('*.json'))


def px_lengths(s):
    N = M['surahs'][s - 1]['ayat']
    ln = [0.0] * (N + 1)
    for r in M['lines']:
        if r[0] != 3 or r[1] != s:
            continue
        x = 1085
        for j, mx in enumerate(r[5]):
            ln[r[2] + j] += max(x - mx, 10); x = mx
        if not (r[4] == 1 and r[5]):
            a = r[2] + len(r[5])
            if a <= N:
                ln[a] += max(x - 35, 0)
    return ln[1:]


def ratios(d, ref):
    T, R = sum(d), sum(ref)
    return [(x / T) / (y / R) if y > 0 else 1 for x, y in zip(d, ref)]


def problems(s, ay):
    d = [max(b - a, 0.05) for a, b in ay]
    out = []
    if len(d) < 3:
        return out
    q = Q.get(str(s))
    if q and len(q['ayat']) == len(d) and len(q.get('check') or []) <= 3:
        ref = [max(b - a, 0.05) for a, b in q['ayat']]
        for i, r in enumerate(ratios(d, ref)):
            big = max(d[i] / sum(d), ref[i] / sum(ref)) * len(d) > 0.5
            if big and not (0.45 <= r <= 2.2):
                out.append(('qaryou', i + 1, round(r, 2)))
    r = ratios(d, px_lengths(s))
    for i in range(len(r) - 1):
        a, b = r[i], r[i + 1]
        if (a < 0.55 and b > 1.8) or (a > 1.8 and b < 0.55):
            out.append(('px', i + 1, round(a, 2), round(b, 2)))
    return out


data = {f: json.load(open(f, encoding='utf-8')) for f in FILES}
bad = {}
for f, j in data.items():
    for s, ay in j['surahs'].items():
        p = problems(int(s), ay)
        if p:
            bad.setdefault(int(s), []).append((j['read'], p[:3]))
print('rejected surahs (all readers):', sorted(bad))
for s in sorted(bad):
    print('  ', s, bad[s])
if '--apply' in sys.argv:
    for f, j in data.items():
        for s in bad:
            j['surahs'].pop(str(s), None)
        j['rejected'] = sorted(bad)
        json.dump(j, open(f, 'w', encoding='utf-8'), separators=(',', ':'))
    print('applied:', {j['read']: len(j['surahs']) for j in data.values()})
