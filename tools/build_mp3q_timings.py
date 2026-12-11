# يجلب توقيت الآيات من mp3quran لقرّاء قالون (الحذيفي 75، الدوكالي 208، الحصري 270)
# ويحفظ أوقات البداية/النهاية فقط (لا نستعمل مضلّعات صفحات مصحف المدينة إطلاقاً).
# يُقبل توقيت السورة فقط إن طابق عدد آياتها في mushaf.json (6214 آية)، وإلا لا توقيت لها (يعمل التقدير التقريبي).
# الناتج: public/data/timings_mq/<read>.json = {"v":1,"read":N,"surahs":{"s":[[ث,ث],…]}, "skip":[…]}
import json, sys, time, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
M = json.load(open(ROOT / 'public/data/mushaf.json', encoding='utf-8'))
OUT = ROOT / 'public/data/timings_mq'
OUT.mkdir(exist_ok=True)
READS = [int(x) for x in sys.argv[1:]] or [75, 208, 270]


def get(u):
    for k in range(4):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'wirdi-personal'}), timeout=60))
        except Exception:
            if k == 3:
                raise
            time.sleep(2)


for rd in READS:
    sur, skip = {}, []
    for s in range(1, 115):
        n = M['surahs'][s - 1]['ayat']
        d = get(f'https://www.mp3quran.net/api/v3/ayat_timing?surah={s}&read={rd}')
        ay = sorted((x for x in d if int(x['ayah']) >= 1), key=lambda x: int(x['ayah']))
        nums = [int(x['ayah']) for x in ay]
        if nums != list(range(1, n + 1)):
            skip.append([s, n, len(nums)])
            continue
        sur[str(s)] = [[round(x['start_time'] / 1000, 3), round(x['end_time'] / 1000, 3)] for x in ay]
    json.dump({'v': 1, 'read': rd, 'src': f'mp3quran.net api/v3/ayat_timing read={rd} (start/end only)', 'surahs': sur, 'skip': skip},
              open(OUT / f'{rd}.json', 'w', encoding='utf-8'), separators=(',', ':'))
    print(rd, 'ok', len(sur), 'skip', len(skip), skip[:12], flush=True)
