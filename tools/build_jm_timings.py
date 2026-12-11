# توقيت آيات قرّاء من تطبيق «مصحف الجماهيرية» (com.firstelite.jamahiriyaquran v2.0.6) — ملفات JSON مفتوحة داخل الـAPK
# (assets/flutter_assets/assets/data/quran_audio/<slug>/ayahs.json، عدّ قالون 6214 آية). قراءة فقط، لا فكّ تشفير.
# الصوت على خادمهم: https://quran-audio.abdeljawad.com/audio/<slug>/SSS.mp3
# يُقبل توقيت السورة فقط إن طابق ترقيم آياتها mushaf.json تماماً (1..N).
# python tools/build_jm_timings.py <apk> slug1 slug2 …  ← public/data/timings_jm/<slug>.json = {"surahs":{"s":[[ث,ث],…]}}
import json, sys, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
M = json.load(open(ROOT / 'public/data/mushaf.json', encoding='utf-8'))
N = [s['ayat'] for s in M['surahs']]
z = zipfile.ZipFile(sys.argv[1])
OUT = ROOT / 'public/data/timings_jm'
OUT.mkdir(exist_ok=True)
P = 'assets/flutter_assets/assets/data/quran_audio/'
for slug in sys.argv[2:]:
    S = json.loads(z.read(f'{P}{slug}/ayahs.json'))['surahs']
    sur, skip = {}, []
    for s in range(1, 115):
        v = S.get(str(s))
        if not v or [x[0] for x in v] != list(range(1, N[s - 1] + 1)):
            skip.append(s); continue
        sur[str(s)] = [[round(a / 1000, 3), round(b / 1000, 3)] for _, a, b in v]
    json.dump({'v': 1, 'slug': slug, 'src': 'مصحف الجماهيرية v2.0.6 data/quran_audio/' + slug + '/ayahs.json', 'surahs': sur, 'skip': skip},
              open(OUT / f'{slug}.json', 'w', encoding='utf-8'), separators=(',', ':'))
    print(slug, 'surahs', len(sur), 'skip', skip)
