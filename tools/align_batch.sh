#!/usr/bin/env bash
# تنزيل صوت سور (القريو) واستخراج توقيت آياتها: public/_local/SSS.mp3 → public/data/timings/SSS.json
# الاستعمال (من جذر المشروع): bash tools/align_batch.sh 31 46      أو      bash tools/align_batch.sh 30 30
# السيرفر بطيء ومتقطع: التنزيل يُستأنف تلقائياً (curl -C -)، والسورة الموجود توقيتها تُتخطّى.
set -u
cd "$(dirname "$0")/.."
from=${1:-1}; to=${2:-114}
mkdir -p public/_local public/data/timings
for s in $(seq "$from" "$to"); do
  S=$(printf "%03d" "$s")
  out="public/data/timings/$S.json"; mp3="public/_local/$S.mp3"
  [ -s "$out" ] && { echo "$S: موجود — تخطٍّ"; continue; }
  url="https://mushaf.awqaf.gov.ly/quran-audio/abdulhamid-alqaryou/m/$S/$S.mp3"
  for try in 1 2 3 4 5 6 7 8; do
    curl -s -f -C - -o "$mp3" --retry 3 --max-time 900 "$url" && break
    echo "$S: محاولة $try فشلت — استئناف"
  done
  # تأكّد أن الملف كامل (المدة قابلة للقراءة)
  if ! ffprobe -v error -show_entries format=duration -of csv=p=0 "$mp3" >/dev/null 2>&1; then echo "$S: تنزيل غير مكتمل"; continue; fi
  PYTHONIOENCODING=utf-8 python -I tools/align_audio.py "$mp3" "$s" public/data/mushaf.json "$out" | head -2
  echo "$S: تم"
done
