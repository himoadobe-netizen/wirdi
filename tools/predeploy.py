"""فحوص ما قبل النشر (تُستدعى من deploy.cmd). الاستعمال:
    python tools/predeploy.py check            فحص الملفات الأساسية وصحة JSON وتطابق نسختَي القفل
    python tools/predeploy.py bump [--check]   رفع رقم نسخة الـService Worker إذا تغيّرت ملفات مجلده (--check: يعرض فقط)
    python tools/predeploy.py staged           يفحص الملفات المهيّأة للـcommit (حجم > 90MB أو ملفات أسرار) قبل الرفع
لماذا bump؟ كاش وِرْدي يخدم الملفات القديمة فوراً (stale-while-revalidate): بلا رفع V لا يرى المستخدم التعديل حتى تُفتح الصفحة مرتين."""
import filecmp, glob, json, os, re, subprocess, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
os.chdir(ROOT)
SWS = [("hub", "hub/sw.js"), ("public", "public/sw.js")]
REQUIRED = ["hub/index.html", "hub/js/app.js", "hub/js/gate.js", "hub/sw.js", "hub/manifest.json",
            "public/index.html", "public/js/app.js", "public/js/gate.js", "public/sw.js", "public/manifest.json",
            "tools/build_site.py", ".github/workflows/pages.yml"]
SECRET_PAT = re.compile(r"(^|/)(\.env(\..*)?|id_rsa.*|.*\.pem|.*\.key|.*private[-_]?key.*|credentials.*\.json|.*secret.*\.(json|txt))$", re.I)
MAX_MB = 90


def git(*a):
    return subprocess.run(["git", *a], capture_output=True, text=True, encoding="utf-8", errors="replace").stdout


def check():
    bad = 0
    for f in REQUIRED:
        if not os.path.isfile(f):
            print("[ERROR] missing file:", f); bad += 1
    for pat in ("hub/data/*.json", "public/data/*.json", "hub/manifest.json", "public/manifest.json"):
        for p in glob.glob(pat):
            try:
                json.load(open(p, encoding="utf-8"))
            except Exception as e:
                print("[ERROR] invalid JSON:", p, "-", e); bad += 1
    if os.path.isfile("hub/js/gate.js") and os.path.isfile("public/js/gate.js") and not filecmp.cmp("hub/js/gate.js", "public/js/gate.js", shallow=False):
        print("[ERROR] hub/js/gate.js and public/js/gate.js differ - run: python tools/set_pin.py <4 digits>"); bad += 1
    for h in ("hub/index.html", "public/index.html"):
        if os.path.isfile(h) and 'src="js/gate.js"' not in open(h, encoding="utf-8").read():
            print("[ERROR] %s does not load js/gate.js (the PIN lock would be bypassed)" % h); bad += 1
    r = subprocess.run([sys.executable, "-I", "tools/set_pin.py", "--check"], capture_output=True, text=True, encoding="utf-8", errors="replace")
    print((r.stdout + r.stderr).strip())
    if r.returncode != 0: bad += 1
    print("check:", "FAILED (%d problems)" % bad if bad else "all good")
    return 1 if bad else 0


def changed_in(folder, sw):
    out = set(git("diff", "--name-only", "HEAD", "--", folder).split("\n"))
    out |= set(git("ls-files", "-o", "--exclude-standard", "--", folder).split("\n"))
    out.discard("")
    return out


def bump(check_only):
    for folder, sw in SWS:
        ch = changed_in(folder, sw)
        content = ch - {sw}
        if not content:
            print("%-6s no changes -> %s untouched" % (folder, sw)); continue
        if sw in ch:
            print("%-6s %d changed file(s) and %s was already edited -> leaving its version as is" % (folder, len(content), sw)); continue
        txt = open(sw, encoding="utf-8").read()
        m = re.search(r"(const V = '[^']*?-v)(\d+)(')", txt)
        if not m:
            print("[WARN] could not find 'const V = ...-vN' in", sw); continue
        new = "%s%d%s" % (m.group(1), int(m.group(2)) + 1, m.group(3))
        if check_only:
            print("%-6s %d changed file(s) -> would bump %s to %s" % (folder, len(content), m.group(0), new))
        else:
            open(sw, "w", encoding="utf-8", newline="").write(txt.replace(m.group(0), new, 1))
            print("%-6s %d changed file(s) -> bumped %s to %s" % (folder, len(content), m.group(0), new))
    return 0


def staged():
    names = [n for n in git("diff", "--cached", "--name-only").split("\n") if n]
    bad = 0
    for n in names:
        if SECRET_PAT.search(n):
            print("[ERROR] looks like a secret file, refusing to commit:", n); bad += 1
        elif os.path.isfile(n) and os.path.getsize(n) > MAX_MB * 1024 * 1024:
            print("[ERROR] file larger than %d MB (GitHub limit is 100 MB): %s" % (MAX_MB, n)); bad += 1
    print("staged: %d file(s)%s" % (len(names), " - PROBLEMS FOUND" if bad else " - ok"))
    return 1 if bad else 0


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "check": sys.exit(check())
    if cmd == "bump": sys.exit(bump("--check" in sys.argv))
    if cmd == "staged": sys.exit(staged())
    sys.exit(__doc__)
