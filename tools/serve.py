"""خادم محلي لتطبيق وِرْدي يدعم طلبات Range (لازمة للقفز داخل ملفات الصوت).
python -m http.server لا يدعمها، فيتعذّر القفز إلى آية في منتصف السورة.
الاستعمال: python tools/serve.py [المنفذ=4500]          (من جذر المشروع؛ يخدم مجلد public = وِرْدي وحده)
           python tools/serve.py 4700 --site          (الموقع الموحّد كما على الإنترنت: «رحلتي» على / ووِرْدي على /wird/)
"""
import os, re, sys, http.client
from urllib.parse import urlsplit
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public")
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 4500
SITE = "--site" in sys.argv                      # وضع الموقع الموحّد (hub على الجذر + public على /wird/)
HUB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "hub")


# مثل _redirects في Netlify: الصوت عبر نفس الموقع (لازم للصدى لأن السيرفرات الأصلية بلا CORS)
PROXY = {"/aud/awqaf/": "https://mushaf.awqaf.gov.ly/quran-audio/", "/aud/mq/": "https://audio.mushaf-qaloon.com/"}


class RangeHandler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        if SITE:
            p = urlsplit(path).path
            if p == "/wird" or p.startswith("/wird/"):
                self.directory = os.path.abspath(ROOT); path = path[len("/wird"):] or "/"
            else:
                self.directory = os.path.abspath(HUB)
        return super().translate_path(path)

    def do_GET(self):
        for pre, up in PROXY.items():
            if self.path.startswith(pre):
                return self.proxy(up + self.path[len(pre):])
        return super().do_GET()

    def proxy(self, url):
        u = urlsplit(url)
        hdr = {k: v for k, v in (("Range", self.headers.get("Range")), ("User-Agent", self.headers.get("User-Agent"))) if v}
        try:
            c = http.client.HTTPSConnection(u.netloc, timeout=60)
            c.request("GET", u.path, headers=hdr)
            r = c.getresponse()
        except Exception:
            self.send_error(502); return
        self.send_response(r.status)
        for k in ("Content-Type", "Content-Length", "Content-Range", "Accept-Ranges"):
            if r.getheader(k): self.send_header(k, r.getheader(k))
        super().end_headers()
        try:
            while True:
                buf = r.read(65536)
                if not buf: break
                self.wfile.write(buf)
        except (BrokenPipeError, ConnectionResetError):
            pass
        finally:
            c.close()

    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".json": "application/json",
                      ".mp3": "audio/mpeg", ".webmanifest": "application/manifest+json"}

    def send_head(self):
        rng = self.headers.get("Range")
        path = self.translate_path(self.path)
        if not rng or not os.path.isfile(path):
            return super().send_head()
        m = re.match(r"bytes=(\d*)-(\d*)", rng)
        size = os.path.getsize(path)
        if not m:
            return super().send_head()
        a, b = m.group(1), m.group(2)
        start = int(a) if a else max(0, size - int(b))
        end = int(b) if a and b else size - 1
        if start >= size:
            self.send_error(416); return None
        end = min(end, size - 1)
        f = open(path, "rb"); f.seek(start)
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(path))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(end - start + 1))
        self.end_headers()
        self._remaining = end - start + 1
        return f

    def copyfile(self, src, dst):
        n = getattr(self, "_remaining", None)
        if n is None:
            return super().copyfile(src, dst)
        while n > 0:
            buf = src.read(min(65536, n))
            if not buf:
                break
            dst.write(buf); n -= len(buf)

    def end_headers(self):
        self.send_header("Accept-Ranges", "bytes")
        super().end_headers()


if __name__ == "__main__":
    print(f"وِرْدي يعمل على http://localhost:{PORT}")
    ThreadingHTTPServer(("127.0.0.1", PORT), partial(RangeHandler, directory=os.path.abspath(ROOT))).serve_forever()
