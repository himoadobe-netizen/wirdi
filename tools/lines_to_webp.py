"""تحويل صور الأسطر (lines/ و lines_dark/) إلى WebP بلا فقد (نفس البكسلات تماماً) لتسريع جلب الآيات.
الأصل PNG يبقى كما هو. الاستعمال (من جذر المشروع): python tools/lines_to_webp.py
"""
import os, glob, sys
from multiprocessing import Pool
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public")

def conv(f):
    out = f[:-4] + ".webp"
    if os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(f):
        return 0, 0
    im = Image.open(f)
    im.save(out, "WEBP", lossless=True, method=6, exact=True)
    return os.path.getsize(f), os.path.getsize(out)

if __name__ == "__main__":
    files = sorted(glob.glob(os.path.join(ROOT, "lines", "*", "*.png")) + glob.glob(os.path.join(ROOT, "lines_dark", "*", "*.png")))
    with Pool(os.cpu_count() or 4) as p:
        res = p.map(conv, files, chunksize=64)
    a = sum(r[0] for r in res); b = sum(r[1] for r in res)
    print(f"{len(files)} صورة · PNG {a // 1048576}MB ← WebP {b // 1048576}MB")
    # تحقق: البكسلات متطابقة في عيّنة
    import random
    for f in random.sample(files, 40):
        x, y = Image.open(f).convert("RGBA"), Image.open(f[:-4] + ".webp").convert("RGBA")
        if x.tobytes() != y.tobytes():
            print("اختلاف!", f); sys.exit(1)
    print("تحقق 40 عيّنة: مطابقة 100%")
