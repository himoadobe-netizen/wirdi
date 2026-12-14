"""يجمع الموقع الموحّد في dist/ (هذا ما يُنشر على Netlify):
    hub/      ← الجذر /           («رحلتي»: الرئيسية، الفيديوهات، المهم، التمارين، الإعدادات)
    public/   ← /wird/            (وِرْدي كاملاً، بنفس بنيته)
ويدمج _headers و_redirects (مسارات وِرْدي تُسبَق بـ /wird) ويضع robots.txt في الجذر.
الاستعمال: python tools/build_site.py          ثم يُنشر مجلد dist
اختبار محلي بلا بناء: python tools/serve.py 4700 --site   (نفس التركيبة من المجلدين مباشرة)
"""
import os, re, shutil, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
HUB, PUB, DIST = (os.path.join(ROOT, d) for d in ("hub", "public", "dist"))
SKIP_PUB = {"_headers", "_redirects", ".netlifyignore", "robots.txt", "_local"}   # _local: ملفات صوت محلية ضخمة (مستبعدة من git أصلاً)


def link_or_copy(src, dst):
    try:
        os.link(src, dst)            # رابط صلب: بلا نسخ فعلي (أسرع بكثير)
    except OSError:
        shutil.copy2(src, dst)


def tree(src, dst, skip=()):
    for name in os.listdir(src):
        if name in skip or name.endswith(".pdf") or name.endswith(".bat"):
            continue
        s, d = os.path.join(src, name), os.path.join(dst, name)
        if os.path.isdir(s):
            os.makedirs(d, exist_ok=True)
            tree(s, d)
        else:
            link_or_copy(s, d)


def merged_headers():
    out = ["# مولَّد من tools/build_site.py — لا يُعدَّل يدوياً"]
    src = open(os.path.join(PUB, "_headers"), encoding="utf-8").read().splitlines()
    for line in src:
        if line.startswith("/"):                     # نمط مسار ← نسبقه بـ /wird (وِرْدي صار تحت /wird/)
            line = "/wird" + line
        out.append(line)
    out += ["", "# «رحلتي» على الجذر", "/sw.js", "  Cache-Control: no-cache", "/icons/*", "  Cache-Control: public, max-age=604800", ""]
    return "\n".join(out)


def main():
    if os.path.basename(DIST) != "dist" or os.path.dirname(DIST) != ROOT:
        sys.exit("مسار dist غير متوقّع")
    if os.path.isdir(DIST):
        shutil.rmtree(DIST)                         # dist ناتج بناء فقط (مستبعد من git)
    os.makedirs(os.path.join(DIST, "wird"))
    tree(HUB, DIST)                                 # hub ← /
    tree(PUB, os.path.join(DIST, "wird"), skip=SKIP_PUB)   # public ← /wird/
    open(os.path.join(DIST, "_headers"), "w", encoding="utf-8").write(merged_headers())
    shutil.copy2(os.path.join(PUB, "_redirects"), os.path.join(DIST, "_redirects"))   # /aud/* مسارات مطلقة، تبقى كما هي
    robots = os.path.join(PUB, "robots.txt")
    if os.path.isfile(robots):
        shutil.copy2(robots, os.path.join(DIST, "robots.txt"))
    n = sum(len(f) for _, _, f in os.walk(DIST))
    print(f"dist جاهز: {n} ملفاً (hub في الجذر، وِرْدي في /wird/)")


if __name__ == "__main__":
    main()
