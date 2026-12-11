# خريطة الكلمات: موضع كل كلمة على صور أسطر مصحف الأوقاف (public/lines/PPP/LL.webp، 1120×150).
# بلا ذكاء اصطناعي: معالجة صور فقط.
#  - حدود الآيات من mushaf.json (أيّ آيات في السطر، وموضع علامة نهاية كل آية x = حافتها اليسرى، عرضها ~MW).
#  - عدد كلمات كل آية من نص الأوقاف (mushaf.wqaf.ly، حقل verse، مخزّن في tools/.cache_wqaf).
#  - السطر لا ينكسر داخل كلمة، فكل جزء من الآية على سطر = كلمات كاملة.
#  - نبحث عن الأعمدة البيضاء في «حزام» السطر (دون الحركات العالية/السفلية)، ونختار أعرض الفراغات بعدد (كلمات الآية − عدد أجزائها).
# الناتج: public/data/wordmap.json = {"s:a": [[lineIndex, x0, x1], ...] لكل كلمة بالترتيب}
#        + تقرير tools/out/wordmap_report.json (الآيات المشكوك فيها)
# python tools/build_wordmap.py [--from 18 --to 114] [--render 293,294 ...]
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
W, MW = 1120, 46                     # عرض السطر، عرض علامة الآية
BAND = (28, 128)                     # صفوف الحزام (تتجنّب الحركات المتدلية بين الكلمات)
INK = 60                             # عتبة الشفافية للحبر
D = json.load(open(ROOT / 'public/data/mushaf.json', encoding='utf-8'))
L, LPP = D['lines'], D['lpp']
TH = {tuple(x) for x in json.load(open(ROOT / 'public/data/athman.json', encoding='utf-8'))['athman']} if (ROOT / 'public/data/athman.json').exists() else set()


API = 'https://mushaf.wqaf.ly'
CF = ROOT / 'tools/.cache_fonts'; CP = ROOT / 'tools/.cache_wqaf/pages'


def _get(url, f):
    import urllib.request, time
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        for k in range(4):
            try: f.write_bytes(urllib.request.urlopen(url, timeout=90).read()); break
            except Exception:
                if k == 3: raise
                time.sleep(2)
    return f


SJ = set()                       # آيات السجدة: رمز ۩ زخرفي بعد آخر كلمة


def glyph_widths(pages):
    """من API الأوقاف: لكل صفحة خطّها الخاص، وكل كلمة رمز واحد بعرضها المطبوع.
    يعيد {(s,a): [عرض كل كلمة]} (بلا نجمة الثمن ولا علامة نهاية الآية)."""
    from PIL import ImageFont
    from concurrent.futures import ThreadPoolExecutor
    def one(pg):
        d = json.loads(_get(f'{API}/api/v2/pages/{pg}/content.json', CP / f'{pg}.json').read_text(encoding='utf-8'))
        font = d['pages'][0]['font']
        F = ImageFont.truetype(str(_get(f'{API}/fonts/{font}.ttf', CF / f'{font}.ttf')), 100)
        return pg, [(x['sura'], x['ayah'], bool(x.get('star')), bool(x.get('sajda')), [F.getlength(t) for t in x['text'].split()]) for x in d['segments'] if x['type'] == 'ayah']
    out, ends = {}, {}
    with ThreadPoolExecutor(6) as ex:
        for pg, segs in sorted(ex.map(one, pages)):
            for s, a, star, sj, w in segs:
                if sj: SJ.add((s, a))
                cur = out.setdefault((s, a), [])
                if star and not cur: w = w[1:]                 # ۞ أول الثمن
                cur += w
    # آخر رمز في كل آية = علامة نهايتها
    return {k: v[:-1] for k, v in out.items()}


def words_of(s):
    d = json.load(open(ROOT / f'tools/.cache_wqaf/{s}.json', encoding='utf-8'))
    for x in d['ayahs']:
        if '۩' in x['verse']: SJ.add((s, x['ayah']))
    return {a['ayah']: [w for w in a['verse'].split() if any('ء' <= c <= 'ي' or c == 'ٱ' for c in w)] for a in d['ayahs']}


_img = {}
def ink(i):
    if i not in _img:
        p, l = i // LPP + 1, i % LPP + 1
        a = np.array(Image.open(ROOT / f'public/lines/{p:03d}/{l:02d}.webp'))[:, :, 3]
        _img[i] = (a[BAND[0]:BAND[1]] > INK).sum(0), (a > INK).sum(0)
        if len(_img) > 64: _img.pop(next(iter(_img)))
    return _img[i]


def regions():
    """لكل آية: قائمة (سطر، يسار، يمين) بترتيب القراءة (من اليمين)."""
    R = {}
    for i, r in enumerate(L):
        if not r or r[0] != 3: continue
        s, a0, a1, E = r[1], r[2], r[3], r[5]
        right = W
        for j, a in enumerate(range(a0, a1 + 1)):
            if j < len(E): left, nxt = E[j] + MW, E[j]
            else: left, nxt = 0, 0
            R.setdefault((s, a), []).append([i, left, right])
            right = nxt
    return R


def gaps(i, x0, x1, relax=0):
    band, full = ink(i)
    cols = np.where(full[x0:x1] > 0)[0]
    if not len(cols): return None, []
    a, b = x0 + cols[0], x0 + cols[-1] + 1            # امتداد الحبر الفعلي
    z = band[a:b] <= relax
    out, k = [], 0
    while k < len(z):
        if z[k]:
            m = k
            while m < len(z) and z[m]: m += 1
            out.append((m - k, a + k, a + m))           # (عرض، بداية، نهاية)
            k = m
        else: k += 1
    # مواضع رقيقة الحبر (كلمتان متلاصقتان بلا عمود أبيض): مرشّحة بلا مكافأة، تُختار فقط إن فرضها عرض الكلمات
    if relax == 0:
        seg = band[a:b]; k = 0
        while k < len(seg):
            if 0 < seg[k] <= SOFT:
                m = k
                while m < len(seg) and 0 < seg[m] <= SOFT: m += 1
                out.append((0, a + k, a + m)); k = m
            else: k += 1
    return (a, b), out


SOFT = 4
LET = set('ءآأؤإئابةتثجحخدذرزسشصضطظعغفقكلمنهوىيٱ')


def weight(w):
    """الطول المتوقع للكلمة: عدد حروفها الأساسية (الألف وما يشبهها أنحف)."""
    t = 0.0
    for c in w:
        if c in LET: t += 0.55 if c in 'اأإآٱدذرزو' else 1.0
    return max(t, 1.0)


def segment(regs_ext, weights, beta, per_region=None):
    """برمجة ديناميكية: تقسيم أجزاء الآية (بترتيب القراءة) إلى len(weights) كلمة.
    regs_ext: [(ri, line, (a,b), gaps)]؛ القطع فقط عند فراغ أبيض أو حدّ جزء.
    التكلفة = Σ ((عرض الكلمة − المتوقع)/المتوقع)² − beta·Σ عرض الفراغ المختار."""
    N = len(weights)
    tot_w = sum(b - a for _, _, (a, b), _ in regs_ext)
    B = []          # نقاط الحدود: (region#, pos_in_reading, gap_width or None for region edges)
    for r, (_, _, (a, b), g) in enumerate(regs_ext):
        pts = [(r, 0.0, None)] + sorted([(r, b - (g0 + g1) / 2, w) for (w, g0, g1) in g], key=lambda x: x[1]) + [(r, float(b - a), None)]
        B.append(pts)
    INF = float('inf')
    # f[(r, k, w)] = أقل تكلفة لوضع w كلمة وانتهاء آخرها عند النقطة k من الجزء r
    best = {(0, 0, 0): (0.0, None)}
    for r, pts in enumerate(B):
        if r > 0:   # بداية الجزء r = نهاية الجزء السابق
            for w in range(N + 1):
                v = best.get((r - 1, len(B[r - 1]) - 1, w))
                if v: best[(r, 0, w)] = (v[0], ('jump', r - 1, len(B[r - 1]) - 1, w))
        scale = (per_region[r] if per_region else tot_w / sum(weights))
        for k in range(1, len(pts)):
            for i in range(0, k):
                width = pts[k][1] - pts[i][1]
                for w in range(N):
                    v = best.get((r, i, w))
                    if not v: continue
                    e = weights[w] * scale
                    c = v[0] + ((width - e) / e) ** 2 - (beta * min(pts[k][2], 14) if pts[k][2] else 0)
                    key = (r, k, w + 1)
                    if c < best.get(key, (INF,))[0]: best[key] = (c, ('word', r, i, w))
    end = (len(B) - 1, len(B[-1]) - 1, N)
    if end not in best: return None
    # تتبّع
    out, key = [], end
    while key != (0, 0, 0):
        c, bk = best[key]
        if bk[0] == 'jump': key = (bk[1], bk[2], bk[3]); continue
        _, r, i, w = bk
        out.append((r, B[r][i][1], B[r][key[1]][1]))
        key = (r, i, w)
    return out[::-1]


def refine(out, wv, G, passes=4):
    """تحسين محلي: كل حدّ بين كلمتين متجاورتين في السطر يُنقل إلى الفراغ (أو الموضع الرقيق) الذي يجعل عرض
    الكلمتين أقرب لعرضهما في خط المصحف (مقياس السطر). يعالج «إ|لّا» و«قا|ل» حين يكون الفراغ داخل الكلمة أعرض."""
    import math
    out = [list(x) for x in out]
    for _ in range(passes):
        byl = {}
        for x, w in zip(out, wv): byl.setdefault(x[0], [0, 0]); byl[x[0]][0] += x[2] - x[1]; byl[x[0]][1] += w
        moved = 0
        for k in range(len(out) - 1):
            A, Bw = out[k], out[k + 1]
            if A[0] != Bw[0]: continue
            sc = byl[A[0]][0] / byl[A[0]][1]
            band = ink(A[0])[0]
            cands = [(g0 + g1) / 2 for (gw, g0, g1) in G.get(A[0], []) if Bw[1] + 3 < (g0 + g1) / 2 < A[2] - 3]
            # مواضع أرقّ حبراً (حروف متداخلة بلا عمود أبيض): أدنى محلي في عمود الحبر
            lo, hi = int(Bw[1]) + 4, int(A[2]) - 4
            for x in range(lo + 1, hi - 1):
                if band[x] <= 12 and band[x] <= band[x - 1] and band[x] <= band[x + 1]: cands.append(float(x))
            def cost(c):
                ra = (A[2] - c) / (wv[k] * sc); rb = (c - Bw[1]) / (wv[k + 1] * sc)
                return math.log(max(ra, 1e-3)) ** 2 + math.log(max(rb, 1e-3)) ** 2 + 0.01 * band[int(c)]
            cur = A[1]; best = min(cands + [cur], key=cost)
            if cost(best) < cost(cur) * 0.7 and abs(best - cur) > 2:
                A[1] = int(round(best)); Bw[2] = int(round(best)); moved += 1
        if not moved: break
    return out


def build(s_from, s_to, beta=0.08):
    R = regions()
    pg = sorted({i // LPP + 1 for (s, a), rr in R.items() if s_from <= s <= s_to for i, _, _ in rr})
    GW = glyph_widths(pg)
    WM, bad = {}, []
    for s in range(s_from, s_to + 1):
        Wd = words_of(s)
        for a in range(1, len(Wd) + 1):
            regs = R.get((s, a)); words = Wd[a]
            if not regs: bad.append([s, a, 'no-region']); continue
            gw = GW.get((s, a))
            sjd = bool(gw) and (s, a) in SJ and len(gw) == len(words) + 1   # ۩ يأخذ مكاناً في السطر وليس كلمة
            if gw and len(gw) != len(words) + sjd: bad.append([s, a, f'glyphs {len(gw)} vs words {len(words)}'])
            wts = [x / 100 for x in gw] if gw else [weight(w) for w in words]   # عرض الكلمة الحقيقي من خط المصحف
            if (s, a) in TH: wts = [sum(wts) / len(wts) * 0.45] + wts            # ۞ قطعة زخرفية في أول الآية
            for relax in (0, 2, 4):                     # كلمات متلاصقة بلا عمود أبيض ← نقبل أرقّ المواضع حبراً
                ext = []
                for ri, (i, x0, x1) in enumerate(regs):
                    e, g = gaps(i, x0, x1, relax)
                    if e: ext.append((ri, i, e, g))
                if len(wts) < len(ext): break
                seg = segment(ext, wts, beta)
                if seg: break
            if len(wts) < len(ext): bad.append([s, a, 'more regions than words']); continue
            if relax: bad.append([s, a, f'relaxed {relax}'])
            if seg:   # تمريرة ثانية: مقياس لكل سطر (السطور مضبوطة بالتمطيط بنسب مختلفة)
                cnt = [0] * len(ext); sw = [0.0] * len(ext)
                for (r, _, _), w in zip(seg, wts): cnt[r] += 1; sw[r] += w
                per = [((ext[r][2][1] - ext[r][2][0]) / sw[r]) if sw[r] else 1 for r in range(len(ext))]
                seg2 = segment(ext, wts, beta, per)
                seg = seg2 or seg
            if not seg: bad.append([s, a, 'no-solution']); continue
            out = []
            for (r, t0, t1) in seg:
                _, i, (ea, eb), _ = ext[r]
                out.append([i, int(round(eb - t1)), int(round(eb - t0))])
            if (s, a) in TH: out = out[1:]
            if sjd: out = out[:-1]; wts = wts[:-1]
            out = refine(out, wts[1:] if (s, a) in TH else wts, {e[1]: e[3] for e in ext})
            # فحص ذاتي: عرض كل كلمة ÷ (عرضها في خط المصحف × مقياس سطرها) — خارج [0.6، 1.6] = مشكوك
            wv = wts[1:] if (s, a) in TH else wts
            byl = {}
            for x, w in zip(out, wv): byl.setdefault(x[0], [0, 0]); byl[x[0]][0] += x[2] - x[1]; byl[x[0]][1] += w
            odd = [j + 1 for j, (x, w) in enumerate(zip(out, wv)) if not (0.6 < (x[2] - x[1]) / (w * byl[x[0]][0] / byl[x[0]][1]) < 1.6)]
            if odd: bad.append([s, a, f'odd words {odd}'])
            WM[f'{s}:{a}'] = out
    return WM, bad


def render(WM, pages, outdir):
    outdir.mkdir(parents=True, exist_ok=True)
    by = {}
    for k, ws in WM.items():
        for j, (i, x0, x1) in enumerate(ws): by.setdefault(i, []).append((x0, x1, j, k))
    for p in pages:
        img = Image.new('RGB', (W, 150 * LPP), 'white'); dr = ImageDraw.Draw(img)
        for l in range(LPP):
            i = (p - 1) * LPP + l
            f = ROOT / f'public/lines/{p:03d}/{l + 1:02d}.webp'
            if f.exists():
                im = Image.open(f).convert('RGBA'); bg = Image.new('RGBA', im.size, 'white'); bg.alpha_composite(im)
                img.paste(bg.convert('RGB'), (0, 150 * l))
            for x0, x1, j, k in by.get(i, []):
                c = [(230, 60, 60), (40, 120, 230)][j % 2]
                dr.rectangle([x0, 150 * l + 8, x1, 150 * l + 142], outline=c, width=2)
        img.resize((W // 2, 75 * LPP)).save(outdir / f'p{p}.png')


if __name__ == '__main__':
    args = sys.argv[1:]
    g = lambda k, d: int(args[args.index(k) + 1]) if k in args else d
    WM, bad = build(g('--from', 18), g('--to', 114))
    n = sum(len(v) for v in WM.values())
    print('ayat mapped', len(WM), 'words', n, 'flagged', len(bad))
    print('sample flagged', bad[:12])
    (ROOT / 'tools/out').mkdir(exist_ok=True)
    # مسودة محلية غير منشورة (public/_local مستبعد من git والنشر) حتى تكتمل المراجعة
    json.dump({'v': 1, 'img': 'lines/PPP/LL.webp 1120x150', 'fmt': 's:a -> [[lineIndex,x0,x1] per word in reading order]',
               'flag': {f'{x[0]}:{x[1]}': x[2] for x in bad}, 'words': WM},
              open(ROOT / 'public/_local/wordmap.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    json.dump(bad, open(ROOT / 'tools/out/wordmap_report.json', 'w', encoding='utf-8'), ensure_ascii=False)
    if '--render' in args:
        render(WM, [int(x) for x in args[args.index('--render') + 1].split(',')], Path(args[args.index('--outdir') + 1]) if '--outdir' in args else ROOT / 'tools/out/wordmap')
