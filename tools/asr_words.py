"""تفريغ كلمات تلاوة سورة بتوقيتها (faster-whisper large-v3 محلياً) — منحنى «تقدّم القراءة» فقط.
لا يحدّد النموذج حدود الآيات: الحدود تأتي من خريطة المصحف (mushaf.json)، وهذا الملف يعطي
متى قُرئ كم من النص، ليستعمله align_audio.py في اختيار الوقفة الصحيحة لكل علامة آية.
الاستعمال: python tools/asr_words.py public/_local/036.mp3 [...]   ← tools/asr/036.json
"""
import sys, os, json, subprocess, time
import numpy as np
from faster_whisper import WhisperModel

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "asr")
os.makedirs(OUT, exist_ok=True)

def pcm(f):
    b = subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], capture_output=True).stdout
    return np.frombuffer(b, np.int16).astype(np.float32) / 32768

# مكتبات CUDA المثبّتة عبر pip (nvidia-cublas-cu12 / nvidia-cudnn-cu12) — نضيف مجلداتها لمسار DLL في ويندوز
try:
    import nvidia, glob
    for p in nvidia.__path__:
        for d in glob.glob(os.path.join(p, "*", "bin")):
            os.add_dll_directory(d); os.environ["PATH"] = d + os.pathsep + os.environ["PATH"]
except Exception:
    pass

def load(dev):
    return WhisperModel("large-v3", device=dev, compute_type="float16" if dev == "cuda" else "int8", cpu_threads=os.cpu_count() or 8)

dev = os.environ.get("ASR_DEVICE", "auto")
if dev in ("auto", "cuda"):
    try:
        m = load("cuda"); dev = "cuda"
        list(m.transcribe(np.zeros(16000, np.float32), language="ar")[0])   # اختبار فعلي لمكتبات cuDNN
    except Exception as e:
        print("GPU غير متاح، الرجوع للمعالج:", e); m = load("cpu"); dev = "cpu"
else:
    m = load(dev)
print("device:", dev, flush=True)
for f in sys.argv[1:]:
    name = os.path.basename(f)[:3]
    out = os.path.join(OUT, name + ".json")
    if os.path.exists(out):
        print(name, "موجود"); continue
    t0 = time.time()
    a = pcm(f)
    segs, _ = m.transcribe(a, language="ar", word_timestamps=True, condition_on_previous_text=False,
                           beam_size=5, vad_filter=False)
    words = [[round(w.start, 2), round(w.end, 2), w.word.strip()] for s in segs for w in s.words]
    with open(out + ".tmp", "w", encoding="utf-8") as fh:   # كتابة ذرّية: الانقطاع لا يترك ملفاً ناقصاً
        json.dump({"file": os.path.basename(f), "duration": round(len(a) / 16000, 2), "model": "large-v3", "words": words},
                  fh, ensure_ascii=False)
    os.replace(out + ".tmp", out)
    print(name, len(words), "كلمة", f"{time.time() - t0:.0f}s", flush=True)
