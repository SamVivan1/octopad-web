#!/usr/bin/env bash
# Builds the adaptive stream for the page (HLS, 2 s fMP4 segments) and a plain MP4 fallback.
# Usage: scripts/encode-video.sh <source.mp4> <version>   e.g. ... octopad-demo.mp4 tour-v1
# Always use a new version name for a new video: the files are cached for a year.
# Segments end in .mp4 because Cloudflare caches that extension by default.
set -euo pipefail
src=$1 out=public/media/$2
rm -rf "$out"; mkdir -p "$out"
# name height fps average peak buffer (kbit/s). Peaks stay close to the average so slow lines keep up.
ladder=("1080 1080 60 1900 2500" "720 720 60 1000 1350" "480 480 30 480 640" "360 360 30 260 340")
master="#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-INDEPENDENT-SEGMENTS\n"
for r in "${ladder[@]}"; do
  read -r name h fps avg peak <<<"$r"
  mkdir -p "$out/$name"
  ffmpeg -v error -y -hwaccel cuda -i "$src" -vf "scale=-2:$h:flags=lanczos,fps=$fps" \
    -c:v h264_nvenc -preset p7 -tune hq -multipass fullres -rc vbr -b:v "${avg}k" -maxrate "${peak}k" -bufsize "${peak}k" \
    -spatial-aq 1 -temporal-aq 1 -profile:v high -pix_fmt yuv420p -g $((fps * 2)) -strict_gop 1 -no-scenecut 1 -forced-idr 1 \
    -c:a aac -b:a 96k -ac 2 \
    -f hls -hls_time 2 -hls_playlist_type vod -hls_segment_type fmp4 -hls_flags independent_segments \
    -hls_fmp4_init_filename init.mp4 -hls_segment_filename "$out/$name/s%03d.mp4" "$out/$name/index.m3u8"
  master+="#EXT-X-STREAM-INF:BANDWIDTH=$(((peak + 100) * 1000)),AVERAGE-BANDWIDTH=$(((avg + 100) * 1000)),RESOLUTION=$((h * 16 / 9 / 2 * 2))x$h,FRAME-RATE=$fps\n$name/index.m3u8\n"
done
printf '%b' "$master" > "$out/master.m3u8"
ffmpeg -v error -y -hwaccel cuda -i "$src" -vf scale=-2:720:flags=lanczos,fps=30 -c:v h264_nvenc -preset p7 -tune hq -rc vbr \
  -b:v 800k -maxrate 1100k -bufsize 1100k -pix_fmt yuv420p -c:a aac -b:a 96k -movflags +faststart "$out/fallback.mp4"
du -sh "$out"/*
