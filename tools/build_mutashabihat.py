# يبني public/data/mutashabihat.json: متشابهات القرآن (الموسوعة القرآنية quranpedia.net) مرقّمة بعدّ مصحف الأوقاف (قالون، 6214 آية).
# المصدر بعدّ حفص (6236)، فنبني جدول تحويل حفص→قالون بمطابقة الحروف داخل كل سورة:
#   نص قالون: بيانات مصحف الأوقاف المفتوحة mushaf.wqaf.ly/api/v2/surahs/{n}/ayahs.json (حقل plain، 6214 آية)
#   نص حفص:  قاعدة quran_corpus.db (كلمات KFGQPC حفص) من تطبيق «مصحف الجماهيرية» v2.0.6
# المطابقة على الحروف المجرّدة (بلا تشكيل) بـ difflib؛ كل آية حفص ← آيات قالون التي تقع فيها حروفها.
# حدود آيات قالون نفسها تبقى من mushaf.json — نتحقق أن عدد آيات كل سورة في نص الأوقاف = mushaf.json.
# python tools/build_mutashabihat.py <corpus.db> <quranpedia.db>
import difflib, json, re, sqlite3, sys, time, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
M = json.load(open(ROOT / 'public/data/mushaf.json', encoding='utf-8'))
N = [s['ayat'] for s in M['surahs']]
CACHE = ROOT / 'tools/.cache_wqaf'
CACHE.mkdir(exist_ok=True)

AR = re.compile(r'[ء-غف-يٱ]')
NORM = str.maketrans({'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ئ': 'ي', 'ؤ': 'و', 'ة': 'ه', 'ء': ''})


def letters(t):
    return ''.join(AR.findall(t)).translate(NORM)


def qaloun(s):
    f = CACHE / f'{s}.json'
    if not f.exists():
        for k in range(4):
            try:
                d = urllib.request.urlopen(f'https://mushaf.wqaf.ly/api/v2/surahs/{s}/ayahs.json', timeout=60).read(); break
            except Exception:
                if k == 3: raise
                time.sleep(2)
        f.write_bytes(d)
    d = json.loads(f.read_text(encoding='utf-8'))
    assert d['ayahCount'] == N[s - 1], s
    return [letters(a['plain']) for a in d['ayahs']]


corpus = sqlite3.connect(f'file:{sys.argv[1]}?mode=ro', uri=True)
H = {}
for s, a, t in corpus.execute('select surah, ayah, text from words order by surah, ayah, word'):
    H.setdefault(s, {}).setdefault(a, []).append(t)

h2q = {}          # "s:a" حفص → [آيات قالون]
worst = []
for s in range(1, 115):
    Q = qaloun(s)
    hs = [letters(' '.join(H[s][a])) for a in sorted(H[s])]
    if s not in (1, 9) and hs and Q:   # البسملة: حفص يعدّها في الفاتحة فقط
        pass
    qs, qown = ''.join(Q), []
    for i, x in enumerate(Q): qown += [i + 1] * len(x)
    hst, hown = ''.join(hs), []
    for i, x in enumerate(hs): hown += [i + 1] * len(x)
    sm = difflib.SequenceMatcher(None, hst, qs, autojunk=False)
    hmap = [None] * len(hst)
    for blk in sm.get_matching_blocks():
        for k in range(blk.size): hmap[blk.a + k] = blk.b + k
    ratio = sum(b.size for b in sm.get_matching_blocks()) / max(1, len(hst))
    worst.append((round(ratio, 4), s))
    for ha in range(1, len(hs) + 1):
        qa = sorted({qown[hmap[i]] for i in range(len(hst)) if hown[i] == ha and hmap[i] is not None})
        if qa:
            # نأخذ الآيات التي تغطي معظم حروف آية حفص (تجاهل حرف شارد)
            cnt = {}
            for i in range(len(hst)):
                if hown[i] == ha and hmap[i] is not None: cnt[qown[hmap[i]]] = cnt.get(qown[hmap[i]], 0) + 1
            tot = sum(cnt.values())
            qa = sorted(q for q, c in cnt.items() if c >= min(3, tot) and c >= tot * 0.15)
        h2q[f'{s}:{ha}'] = [qa[0], qa[-1]] if qa else None
worst.sort()
print('lowest letter-match ratios:', worst[:6])
miss = [k for k, v in h2q.items() if not v]
print('hafs ayat mapped:', len(h2q) - len(miss), '/', len(h2q), 'unmapped:', miss[:10])
diff = [(k, v) for k, v in h2q.items() if v and (v[0] != int(k.split(':')[1]) or v[1] != v[0])]
print('hafs ayat whose qaloun number differs or spans 2:', len(diff), diff[:12])

# المتشابهات
qp = sqlite3.connect(f'file:{sys.argv[2]}?mode=ro', uri=True)
notes = {i: (t, r) for i, t, r in qp.execute('select id, note_text, ayahs_ref from mutashabihat_notes')}


def conv(ref):
    out = []
    for part in ref.split(','):
        m = re.match(r'\s*(\d+):(\d+)(?:-(\d+))?', part)
        if not m: continue
        s, a0, a1 = int(m[1]), int(m[2]), int(m[3] or m[2])
        q0, q1 = h2q.get(f'{s}:{a0}'), h2q.get(f'{s}:{a1}')
        if not q0 or not q1: return None
        out.append([s, q0[0], q1[1]])
    return out


NOTES, BY, bad = [], {}, 0
for nid, (text, ref) in sorted(notes.items()):
    places = conv(ref)
    if not places:
        bad += 1; continue
    k = len(NOTES)
    NOTES.append({'t': re.sub(r'\s+', ' ', text).strip(), 'p': places})
    for s, a0, a1 in places:
        for a in range(a0, a1 + 1):
            BY.setdefault(f'{s}:{a}', []).append(k)
json.dump({'v': 1, 'src': 'الموسوعة القرآنية quranpedia.net — متشابهات القرآن (ضبط المواضع)، محوَّلة إلى عدّ قالون (مصحف الأوقاف)',
           'notes': NOTES, 'by': BY},
          open(ROOT / 'public/data/mutashabihat.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
json.dump(h2q, open(ROOT / 'tools/hafs_to_qaloun.json', 'w', encoding='utf-8'), separators=(',', ':'))
print('notes', len(NOTES), 'dropped', bad, 'ayat with notes', len(BY))
