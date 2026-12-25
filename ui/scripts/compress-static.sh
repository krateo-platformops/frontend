#!/bin/sh
# Compressed copies of the built files, made once at image build time, beside the originals (name.gz):
# nginx's gzip_static serves them to a browser that asks for gzip, so no request pays for compressing a
# multi-megabyte bundle. Only the kinds of file that shrink (text, scripts, styles, svg, json, wasm);
# images and fonts are compressed already. A file under 1 KiB is left alone (nginx.conf's gzip_min_length).
# The copy keeps the original's modification time, so a copy never looks newer than its file.
# LOUD: any failure (find, gzip, touch) stops the script with a non-zero status, so the image build stops;
# and a build that ends with no compressed copy at all is an error too (the bundle is megabytes).
#   ui/scripts/compress-static.sh DIR       (POSIX sh: runs in the node alpine build stage and in test-nginx.sh)
set -eu
dir=${1:?usage: compress-static.sh DIR}
list=$(mktemp)
trap 'rm -f "$list"' EXIT
find "$dir" -type f \( -name '*.js' -o -name '*.mjs' -o -name '*.css' -o -name '*.html' -o -name '*.svg' -o -name '*.json' -o -name '*.wasm' -o -name '*.txt' -o -name '*.xml' \) -size +1023c > "$list"
while IFS= read -r f; do
  gzip -9 -n -c "$f" > "$f.gz"
  touch -r "$f" "$f.gz"
done < "$list"
n=$(find "$dir" -type f -name '*.gz' | wc -l)
[ "$n" -gt 0 ] || { echo "compress-static: no compressed copy was made under $dir" >&2; exit 1; }
echo "compress-static: $n compressed copies under $dir"
