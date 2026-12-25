#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
frames=(96 120 120 96 96)
for i in {1..5}; do
  id=$(printf "%02d" "$i")
  n=${frames[$((i-1))]}
  inkscape "motion-source/scene-$id.svg" --export-type=png --export-filename="$work/frame-$id.png" >/dev/null
  ffmpeg -hide_banner -loglevel error -y -i "$work/frame-$id.png" \
    -vf "scale=2160:3840,zoompan=z='1+0.02*on/($n-1)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=$n:s=1080x1920:fps=24" \
    -frames:v "$n" -c:v libx264 -preset fast -crf 18 -pix_fmt yuv420p -threads 2 -an "$work/clip-$id.mp4"
  printf "file '%s'\n" "$work/clip-$id.mp4" >> "$work/concat.txt"
done
ffmpeg -hide_banner -loglevel error -y -f concat -safe 0 -i "$work/concat.txt" -c copy -movflags +faststart -an codub-studio-motion-1080x1920-22s.mp4
