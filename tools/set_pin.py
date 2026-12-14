"""يولّد ملفي القفل والسحابة (hub/js/gate.js و public/js/gate.js) من tools/gate_template.js + tools/gate_config.json.
الاستعمال:
    python tools/set_pin.py 1234                       يغيّر الرمز (٤ أرقام) — تُخزَّن تجزئته فقط
    python tools/set_pin.py --email name@example.com   يضبط بريد الحساب السحابي (يظهر في الملف العام!) — فارغ = بلا مزامنة سحابية
    python tools/set_pin.py --regen                    يعيد التوليد من الإعداد الحالي
    python tools/set_pin.py --check                    يتحقق أن الملفين مطابقان للإعداد (يستعمله deploy)
ملاحظات: كلمة مرور الحساب تُشتق من الرمز في المتصفح (PBKDF2) ولا تُكتب هنا. تغيير الرمز أو البريد = حساب سحابي جديد (بيانات جديدة)؛
بيانات الحساب القديم تبقى في Supabase ولا تُحذف. الرمز الحرفي لا يُكتب في أي ملف (المستودع عام).
متغيّر البيئة WIRDI_CLOUD_URL يستبدل عنوان Supabase (للاختبار المحلي فقط — لا تنشر بناءً مولَّداً به)."""
import json, os, re, subprocess, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
TEMPLATE = os.path.join(ROOT, "tools", "gate_template.js")
CONFIG = os.path.join(ROOT, "tools", "gate_config.json")
SYNC_JS = os.path.join(ROOT, "public", "js", "sync.js")
OUTS = [os.path.join(ROOT, "hub", "js", "gate.js"), os.path.join(ROOT, "public", "js", "gate.js")]
SALT = "wirdi-gate:"

CYRB = r"""
const s = process.argv[1];
let a = 0xdeadbeef | 0, b = 0x41c6ce57 | 0;
for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
console.log((4294967296 * (2097151 & b) + (a >>> 0)).toString(16));
"""


def cfg_load():
    return json.load(open(CONFIG, encoding="utf-8"))


def cfg_save(c):
    with open(CONFIG, "w", encoding="utf-8", newline="\n") as f:
        json.dump(c, f, ensure_ascii=False, indent=2); f.write("\n")


def supa():
    t = open(SYNC_JS, encoding="utf-8").read()
    url = re.search(r"const SUPA_URL = '([^']+)'", t).group(1)
    anon = re.search(r"const SUPA_ANON = '([^']+)'", t).group(1)
    return os.environ.get("WIRDI_CLOUD_URL", url), anon


def render(c):
    url, anon = supa()
    src = open(TEMPLATE, encoding="utf-8").read()
    for k, v in (("__HASH__", c["hash"]), ("__URL__", url), ("__ANON__", anon), ("__EMAIL__", c.get("email", ""))):
        assert k in src, k
        src = src.replace(k, v)
    return src


def write_all(c):
    out = render(c)
    for p in OUTS:
        with open(p, "w", encoding="utf-8", newline="\n") as f:
            f.write(out)
    return out


def main():
    a = sys.argv[1:]
    c = cfg_load()
    if a == ["--check"]:
        out = render(c)
        bad = [os.path.relpath(p, ROOT) for p in OUTS if not os.path.isfile(p) or open(p, encoding="utf-8").read() != out]
        if bad:
            print("[ERROR] out of sync with tools/gate_config.json + template:", ", ".join(bad), "- run: python tools/set_pin.py --regen"); sys.exit(1)
        print("gate files match config (cloud %s)" % ("ON: " + c.get("email", "") if c.get("email") else "OFF - no email set")); return
    if a == ["--regen"]:
        pass
    elif len(a) == 2 and a[0] == "--email":
        c["email"] = a[1].strip()
        if c["email"] and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", c["email"]):
            sys.exit("بريد غير صالح")
        cfg_save(c)
    elif len(a) == 1 and re.fullmatch(r"\d{4}", a[0]):
        c["hash"] = subprocess.run(["node", "-e", CYRB, SALT + a[0]], capture_output=True, text=True, check=True).stdout.strip()
        cfg_save(c)
    else:
        sys.exit(__doc__)
    write_all(c)
    print("تم. السحابة: %s | الملفان:" % (c.get("email") or "معطّلة (لا بريد)"))
    for p in OUTS:
        print("  ", os.path.relpath(p, ROOT))


if __name__ == "__main__":
    main()
