#!/bin/sh
# Record the camera for one announced test game, for calibration only. Live
# scoring does not need it. Raw stream copy into RAW_DIR, 10 min segments; stops
# by itself after MINUTES (default and cap 30). Nothing is ever deleted here: a
# run that would take the folder over RAW_MAX_GIB (default 10) is refused.
# Usage: RAW_DIR=/path/to/recordings deploy/record-test.sh [MINUTES]
set -eu
MIN=${1:-30}
case $MIN in ''|*[!0-9]*) echo "MINUTES must be a number" >&2; exit 2 ;; esac
[ "$MIN" -ge 1 ] && [ "$MIN" -le 30 ] || { echo "MINUTES must be 1..30" >&2; exit 2; }
RAW=${RAW_DIR:?set RAW_DIR to an absolute path outside the repository}
MAX_GIB=${RAW_MAX_GIB:-10}
mkdir -p "$RAW"
# ~2.2 GiB/h at 1080p25 H.264, rounded up to 40 MiB a minute.
used_mib=$(du -sm "$RAW" | cut -f1)
need_mib=$((MIN * 40))
if [ $((used_mib + need_mib)) -gt $((MAX_GIB * 1024)) ]; then
  echo "$RAW holds ${used_mib} MiB; ${MIN} min needs ~${need_mib} MiB more, over the ${MAX_GIB} GiB cap." >&2
  echo "Move older recordings elsewhere first." >&2
  exit 3
fi
# --rm with a tmpfs over the image's /config volume: no anonymous volume is left.
exec docker run -d --rm --log-driver none --name foosball-rec \
  --network foosball-live_internal \
  --mount type=tmpfs,destination=/config \
  -v "$RAW:/raw" \
  --entrypoint ffmpeg alexxit/go2rtc:1.9.14 \
  -hide_banner -loglevel error -rtsp_transport tcp -i rtsp://foosball-go2rtc:8554/foos \
  -t $((MIN * 60)) -c copy -map 0:v -f segment -segment_time 600 -reset_timestamps 1 \
  -strftime 1 /raw/foos-%Y%m%d-%H%M%S.ts
