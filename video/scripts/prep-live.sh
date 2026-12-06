#!/bin/bash
# Convert raw live recordings (video/live-raw/NN-name.*) into public/live/NN-name.mp4:
# H.264, no audio, max 1080 px on the long... short side, 30 fps. Re-run after adding clips.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p public/live
shopt -s nullglob nocaseglob
for f in live-raw/*.{mov,mp4,m4v}; do
  base=$(basename "$f"); name="${base%.*}"
  out="public/live/${name}.mp4"
  [ -f "$out" ] && [ "$out" -nt "$f" ] && { echo "skip $name"; continue; }
  ffmpeg -v error -y -i "$f" -an -vf "scale='if(gt(iw,ih),-2,1080)':'if(gt(iw,ih),1080,-2)',fps=30,format=yuv420p" \
    -c:v libx264 -preset veryfast -crf 20 -movflags +faststart "$out"
  echo "ok   $name ($(ffprobe -v error -show_entries format=duration -of csv=p=0 "$out")s)"
done
