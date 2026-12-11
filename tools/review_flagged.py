# مراجعة الكلمات المشكوك فيها في خريطة الكلمات بلوحات مصغّرة (توفيراً للتوكنز).
#  sheets: لكل كلمة مشكوكة مقطع صغير = الكلمة وجارتاها في السطر، وعليه مواضع القطع المحتملة مرقّمة
#          (الأحمر = القطع الحالي). يكتب لوحات PNG (24 مقطعاً) + فهرس JSON.
#  apply:  يقرأ قرارات {"id": [رقم_القطع_الأيمن, رقم_القطع_الأيسر] أو "ok"} ويعدّل حدود الكلمة وجارتيها.
# python tools/review_flagged.py sheets OUTDIR [--from 0 --n 24]
# python tools/review_flagged.py apply DECISIONS.json
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, str(Path(__file__).parent))
import build_wordmap as B

ROOT = B.ROOT
WMF = ROOT / 'public/_local/wordmap.json'
IDX = ROOT / 'tools/out/review_index.json'


def flagged():
    bad = json.load(open(ROOT / 'tools/out/wordmap_report.json', encoding='utf-8'))
    out = []
    for s, a, msg in bad:
        if msg.startswith('odd words'):
            for j in json.loads(msg.split('words ')[1]): out.append((s, a, j))
    return out


def line_boxes(W):
    by = {}
    for k, ws in W.items():
        for j, (i, x0, x1) in enumerate(ws): by.setdefault(i, []).append([x0, x1, k, j])
    for v in by.values(): v.sort(key=lambda b: -b[1])            # ترتيب القراءة: من اليمين
    return by


def sheets(outdir, start, n, dense=False):
    W = json.load(open(WMF, encoding='utf-8'))['words']
    by = line_boxes(W)
    F = flagged()
    items, done = [], set()
    for s, a, j in F:
        i, x0, x1 = W[f'{s}:{a}'][j - 1]
        row = by[i]; pos = next(t for t, b in enumerate(row) if b[2] == f'{s}:{a}' and b[3] == j - 1)
        L = row[min(pos + 1, len(row) - 1)][0]; R = row[max(pos - 1, 0)][1]
        key = (i, L, R)
        if key in done: continue
        done.add(key)
        _, g = B.gaps(i, max(0, L - 2), min(B.W, R + 2))
        cand = sorted({int((g0 + g1) / 2) for (_, g0, g1) in g if L + 4 < (g0 + g1) / 2 < R - 4}, reverse=True)
        cur = sorted({b[0] for b in row[max(pos - 1, 0):pos + 2] if L < b[0] < R} | {b[1] for b in row[max(pos - 1, 0):pos + 2] if L < b[1] < R}, reverse=True)
        items.append({'id': len(items), 'line': i, 'L': L, 'R': R, 'word': f'{s}:{a}:{j}', 'cand': cand, 'cur': cur})
    json.dump(items, open(IDX, 'w', encoding='utf-8'))
    sel = items[start:start + n]
    outdir.mkdir(parents=True, exist_ok=True)
    try: fnt = ImageFont.truetype('arialbd.ttf', 22)
    except Exception: fnt = ImageFont.load_default()
    CW, CH, COLS = (345, 82, 4) if dense else (460, 120, 3)
    sheet = Image.new('RGB', (CW * COLS, CH * ((len(sel) + COLS - 1) // COLS)), 'white'); dr = ImageDraw.Draw(sheet)
    for t, it in enumerate(sel):
        i = it['line']; p, l = i // B.LPP + 1, i % B.LPP + 1
        im = Image.open(ROOT / f'public/lines/{p:03d}/{l:02d}.webp').convert('RGBA')
        bg = Image.new('RGBA', im.size, 'white'); bg.alpha_composite(im)
        crop = bg.crop((max(0, it['L'] - 6), 10, min(B.W, it['R'] + 6), 140)).convert('RGB')
        sc = min((CW - 10) / crop.width, (CH - 30) / crop.height, 1.6)
        crop = crop.resize((max(1, int(crop.width * sc)), int(crop.height * sc)))
        ox, oy = t % COLS * CW + (CW - crop.width) // 2, t // COLS * CH + 26
        sheet.paste(crop, (ox, oy))
        X = lambda x: ox + (x - max(0, it['L'] - 6)) * sc
        for x in it['cur']: dr.line([(X(x), oy), (X(x), oy + crop.height)], fill=(230, 30, 30), width=2)
        for k, x in enumerate([] if dense else it['cand']):
            dr.line([(X(x), oy + crop.height - 14), (X(x), oy + crop.height)], fill=(20, 90, 220), width=3)
            dr.text((X(x) - 6, oy + crop.height - 34), str(k + 1), fill=(20, 90, 220), font=fnt)
        dr.text((t % COLS * CW + 6, t // COLS * CH + 2), f"#{it['id']}", fill=(0, 0, 0), font=fnt)
        dr.rectangle([t % COLS * CW, t // COLS * CH, (t % COLS + 1) * CW - 1, (t // COLS + 1) * CH - 1], outline=(200, 200, 200))
    f = outdir / f'sheet_{start:04d}.png'; sheet.save(f)
    print('items', len(items), 'sheet', f)
    # نص الكلمات للمقاطع (للقارئ)
    for it in ([] if dense else sel):
        s, a, j = map(int, it['word'].split(':'))
        ws = B.words_of(s)[a]
        print(f"#{it['id']} {s}:{a} w{j}: " + ' | '.join(ws[max(0, j - 2):j + 1]) + f"  cand={len(it['cand'])}")


def apply(dec_file):
    D = json.load(open(dec_file, encoding='utf-8'))
    items = {str(it['id']): it for it in json.load(open(IDX, encoding='utf-8'))}
    M = json.load(open(WMF, encoding='utf-8')); W = M['words']
    by = line_boxes(W); n = 0
    for k, v in D.items():
        if v == 'ok': continue
        it = items[k]; row = by[it['line']]
        inside = [b for b in row if b[0] >= it['L'] - 1 and b[1] <= it['R'] + 1]   # الكلمات داخل المقطع (من اليمين)
        cuts = [it['cand'][c - 1] for c in v]                                     # حدود جديدة من اليمين لليسار
        if len(cuts) != len(inside) - 1: print('skip', k, 'need', len(inside) - 1, 'cuts'); continue
        edges = [it['R']] + cuts + [it['L']]
        for t, b in enumerate(inside):
            W[b[2]][b[3]] = [it['line'], int(edges[t + 1]) + 1, int(edges[t]) - 1] if 0 < t < len(inside) - 1 else \
                [it['line'], (int(edges[t + 1]) + 1 if t == 0 else b[0]), (int(edges[t]) - 1 if t == len(inside) - 1 else b[1])]
        n += 1
    json.dump(M, open(WMF, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('applied', n)


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == 'sheets': sheets(Path(a[1]), int(a[a.index('--from') + 1]) if '--from' in a else 0, int(a[a.index('--n') + 1]) if '--n' in a else 24)
    elif a[0] == 'dense': sheets(Path(a[1]), int(a[2]), int(a[3]), True)
    else: apply(a[1])
