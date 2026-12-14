"""ينقل الموقع إلى مشروع Supabase آخر: يبدّل العنوان والمفتاح العام (anon) في وِرْدي ورحلتي ثم يعيد توليد ملفي القفل/السحابة.
الاستعمال:  python tools/set_supabase.py https://XXXX.supabase.co  eyJ...(anon key)
المفتاح العام (anon) مُعدّ للظهور في كود الواجهة؛ **لا تضع هنا مفتاح service_role أبداً**.
بعده: python tools/predeploy.py check ثم deploy."""
import os, re, subprocess, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
FILES = [os.path.join(ROOT, "public", "js", "sync.js"), os.path.join(ROOT, "hub", "js", "app.js")]


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    url, anon = sys.argv[1].strip().rstrip("/"), sys.argv[2].strip()
    if not re.fullmatch(r"https://[a-z0-9]{15,25}\.supabase\.co", url):
        sys.exit("العنوان غير صالح: يجب أن يكون https://<ref>.supabase.co")
    parts = anon.split(".")
    if len(parts) != 3 or not anon.startswith("eyJ"):
        sys.exit("المفتاح ليس JWT صالحاً")
    import base64, json
    pad = lambda s: s + "=" * (-len(s) % 4)
    role = json.loads(base64.urlsafe_b64decode(pad(parts[1]))).get("role")
    if role != "anon":
        sys.exit("المفتاح دوره «%s» وليس anon — ارفضه! (service_role سرّي ولا يوضع في الواجهة)" % role)
    for f in FILES:
        s = open(f, encoding="utf-8").read()
        s2, n1 = re.subn(r"(const SUPA_URL = ')[^']+(')", lambda m: m.group(1) + url + m.group(2), s)
        s2, n2 = re.subn(r"(const SUPA_ANON = ')[^']+(')", lambda m: m.group(1) + anon + m.group(2), s2)
        assert n1 == 1 and n2 == 1, (f, n1, n2)
        open(f, "w", encoding="utf-8", newline="").write(s2)
        print("updated", os.path.relpath(f, ROOT))
    subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "set_pin.py"), "--regen"], check=True)
    print("done -> now run: python tools/predeploy.py check ; deploy")


if __name__ == "__main__":
    main()
