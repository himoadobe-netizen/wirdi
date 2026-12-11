# يبني public/data/athman.json: بداية كل ثمن (480) كسورة:آية، من بيانات مصحف الأوقاف المفتوحة (mushaf.wqaf.ly)
# المصدر نفسه يرقّم الآيات بعدّ المصحف (6214 آية)، ونتحقق أن كل بداية صالحة في mushaf.json. لا تخمين ولا ذكاء اصطناعي.
import json, sys, time, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
M = json.load(open(ROOT / 'public/data/mushaf.json', encoding='utf-8'))
starts = {}
for s in range(1, 115):
    for k in range(4):
        try:
            d = json.load(urllib.request.urlopen(f'https://mushaf.wqaf.ly/api/v2/surahs/{s}/ayahs.json', timeout=40))
            break
        except Exception as e:
            if k == 3: raise
            time.sleep(2)
    assert d['ayahCount'] == M['surahs'][s - 1]['ayat'], (s, d['ayahCount'])
    for a in d['ayahs']:
        t = a['thumn']
        if t not in starts or (s, a['ayah']) < tuple(starts[t]):
            starts[t] = [s, a['ayah']]
    print(s, end=' ', flush=True)
keys = sorted(starts)
assert keys == list(range(1, 481)), 'athman count'
out = [starts[k] for k in keys]
assert all(out[i] < out[i + 1] for i in range(479)), 'not ordered'
json.dump({'v': 1, 'src': 'mushaf.wqaf.ly api/v2/surahs/{n}/ayahs.json (thumn of each ayah)', 'athman': out},
          open(ROOT / 'public/data/athman.json', 'w', encoding='utf-8'), separators=(',', ':'))
print('\nOK', len(out), out[:3], out[-1])
