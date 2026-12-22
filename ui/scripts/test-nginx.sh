#!/usr/bin/env bash
# What ui/nginx.conf ANSWERS, asked of the real server: the image the Dockerfile ships on, with this
# config, its boot hook and a stand-in app. Reading the config cannot say which location wins.
#   ui/scripts/test-nginx.sh [image]      Exit code = wrong answers.
set -euo pipefail
cd "$(dirname "$0")/.."
IMAGE=${1:-$(awk '/^FROM .*nginx-unprivileged/{print $NF; exit}' Dockerfile)}
W=$(mktemp -d); mkdir -p "$W/app/assets" "$W/app/config" "$W/app/.git"
echo '<!doctype html>SHELL' > "$W/app/index.html"; echo 'js' > "$W/app/assets/index-abc.js"
echo '{}' > "$W/app/config/config.json"
for f in a.css f.woff2 i.svg p.png m.wasm w.mjs; do echo x > "$W/app/assets/$f"; done; echo x > "$W/app/favicon.ico"
cp krateo-security-headers.inc "$W/headers.inc"
# Present on disk on purpose: a hidden file must not be served even if one ever lands in the image.
echo 'SECRET' > "$W/app/.env"; echo 'SECRET' > "$W/app/.git/config"
cp nginx.conf "$W/default.conf"; cp docker-entrypoint.sh "$W/hook.sh"; chmod -R a+rwX "$W"; chmod a+rx "$W/hook.sh"
# Copied in, not mounted: the boot hook rewrites the config in place (port, resolver), as in the image.
# The agents' upstream is a stand-in on the same network, under the name the config proxies to.
NET=nginx-test-$$; docker network create "$NET" >/dev/null
# The stand-in sets one of the security headers itself, as an upstream may: the portal must keep it and add no second one.
printf 'server { listen 8080; add_header Referrer-Policy "no-referrer" always; location / { return 200 "AGENT $request_method $request_uri"; } }\n' > "$W/agent.conf"; chmod a+r "$W/agent.conf"
A=$(docker create --network "$NET" --network-alias kagent-ui.krateo-system.svc.cluster.local "$IMAGE")
C=$(docker create --network "$NET" -p 127.0.0.1::8080 "$IMAGE")
trap 'docker rm -f "$C" "$A" >/dev/null 2>&1; docker network rm "$NET" >/dev/null 2>&1; rm -rf "$W"' EXIT
docker cp -q "$W/agent.conf" "$A:/etc/nginx/conf.d/default.conf"; docker start "$A" >/dev/null
docker cp -q "$W/app" "$C:/app"
docker cp -q "$W/default.conf" "$C:/etc/nginx/conf.d/default.conf"
docker cp -q "$W/headers.inc" "$C:/etc/nginx/conf.d/krateo-security-headers.inc"
docker cp -q "$W/hook.sh" "$C:/docker-entrypoint.d/40-krateo-resolver.sh"
docker start "$C" >/dev/null
sleep 1; [ "$(docker inspect -f '{{.State.Running}}' "$C")" = true ] || { docker logs "$C" 2>&1 | tail -5; echo "nginx did not start"; exit 1; }
for _ in $(seq 1 40); do [ -n "$(docker port "$C" 8080/tcp 2>/dev/null)" ] && break; sleep 0.25; done
BASE="http://$(docker port "$C" 8080/tcp | head -1)"
for _ in $(seq 1 60); do curl -s -o /dev/null "$BASE/" && break; sleep 0.5; done
bad=0
# want = status, "shell" (200 and the app), or "AGENT <method> <uri>" (what the agents' upstream received).
ask() {
  local want=$1 path=$2 body code got
  body=$(curl -s --max-time 30 --path-as-is -w '\n%{http_code}' "$BASE$path"); code=${body##*$'\n'}; got=$code
  if [ "$code" = 200 ] && [[ $body == *SHELL* ]]; then got=shell; fi
  if [[ $body == AGENT* ]]; then got=${body%$'\n'*}; fi
  if [[ $body == *SECRET* ]]; then got="LEAK($code)"; fi
  if [ "$got" = "$want" ]; then echo "[PASS] $path -> $got"; else echo "[FAIL] $path -> $got, want $want"; bad=$((bad + 1)); fi
}
for p in /.env /.env.production /.git/config /app/.env /.well-known/security.txt /config/..data/config.json /%2eenv /%2Egit/config \
  '/@fs/var/run/secrets/kubernetes.io/serviceaccount/token?raw??' /@vite/client; do ask 404 "$p"; done
for p in / /login /compositions/team-a/web.v1 /compositions/team-a/shop /public/a.b /auth?code=x; do ask shell "$p"; done
# Dots that are not a hidden file, and what a file extension cannot rule out (docs/configuration.md).
for p in /secrets.env /proc/self/environ; do ask shell "$p"; done
ask 200 /assets/index-abc.js; ask 200 /config/config.json; ask 404 /assets/missing.js; ask 400 /../../etc/passwd
# Whether a browser may reuse an answer without asking: never the shell or the config (a roll changes them
# under the same address), always a hashed asset, and nothing said for what the agents answer.
cached() {
  local want=$1 path=$2 got
  got=$(curl -s --max-time 30 -o /dev/null -D - "$BASE$path" | tr -d '\r' | awk -F': ' 'tolower($1)=="cache-control"{print $2}')
  if [ "$got" = "$want" ]; then echo "[PASS] $path cache-control -> ${got:-none}"; else echo "[FAIL] $path cache-control -> ${got:-none}, want ${want:-none}"; bad=$((bad + 1)); fi
}
for p in / /index.html /login /compositions/team-a/shop /config/config.json; do cached no-cache "$p"; done
cached 'public, max-age=31536000, immutable' /assets/index-abc.js; cached '' /assets/missing.js; cached '' /agentiko/; cached '' /.env
etag=$(curl -s -o /dev/null -D - "$BASE/compositions/team-a/shop" | tr -d '\r' | awk -F': ' 'tolower($1)=="etag"{print $2}')
again=$(curl -s -o /dev/null -w '%{http_code}' -H "If-None-Match: $etag" "$BASE/compositions/team-a/shop")
if [ -n "$etag" ] && [ "$again" = 304 ]; then echo "[PASS] an unchanged shell -> 304"; else echo "[FAIL] an unchanged shell -> $again (etag ${etag:-none})"; bad=$((bad + 1)); fi
for a in agentiko autopilot; do
  ask "AGENT GET /api/a2a/krateo-system/$a/" "/$a/"
  ask "AGENT GET /api/a2a/krateo-system/$a/.well-known/agent-card.json" "/$a/.well-known/agent-card.json"
  ask "AGENT GET /api/sessions/x" "/$a/sessions/x"
done
# THE SECURITY HEADERS (frontend#1463): each exactly once, with its value, on every kind of answer: the shell, an
# asset (whose location sets a header of its own), a missing asset (a 404 must not carry the immutable cache
# header), a hidden path, the configuration file, a client route, and what the agents' upstream answered.
DENY="frame-ancestors 'none'"
header_once() {
  local base=$1 path=$2 name=$3 want=$4 got n
  got=$(curl -s --max-time 30 -o /dev/null -D - "$base$path" | tr -d '\r' | awk -v n="$name" 'BEGIN{FS=": "} tolower($1)==tolower(n){print substr($0, length($1)+3)}')
  n=$(printf '%s\n' "$got" | grep -c . || true)
  if [ "$n" = 1 ] && [ "$got" = "$want" ]; then echo "[PASS] $path $name -> $got"; else echo "[FAIL] $path $name -> '$got' x$n, want '$want' x1"; bad=$((bad + 1)); fi
}
security() {
  local base=$1 path=$2 csp=$3 xfo=$4 referrer=${5:-strict-origin-when-cross-origin}
  header_once "$base" "$path" X-Content-Type-Options nosniff
  header_once "$base" "$path" Content-Security-Policy "$csp"
  if [ -n "$xfo" ]; then header_once "$base" "$path" X-Frame-Options "$xfo"; else
    if curl -s --max-time 30 -o /dev/null -D - "$base$path" | grep -qi '^x-frame-options:'; then echo "[FAIL] $path sends X-Frame-Options with origins listed"; bad=$((bad + 1)); else echo "[PASS] $path sends no X-Frame-Options with origins listed"; fi
  fi
  header_once "$base" "$path" Referrer-Policy "$referrer"
  header_once "$base" "$path" Permissions-Policy 'camera=(), geolocation=(), microphone=(self)'
}
for p in / /login /assets/index-abc.js /assets/missing.js /.env /@vite/client /config/config.json; do security "$BASE" "$p" "$DENY" DENY; done
# An upstream's own header is kept, and no second one is added.
security "$BASE" /agentiko/ "$DENY" DENY no-referrer
# The version is not told, in the header or on an error page.
if curl -s --max-time 30 -D - "$BASE/assets/missing.js" | grep -qiE 'nginx/[0-9]'; then echo "[FAIL] the nginx version is named"; bad=$((bad + 1)); else echo "[PASS] the nginx version is not named"; fi
# A 404 is not cacheable for a year (already above), and the immutable header stays on the asset: unchanged by the include.
# nosniff makes a browser REFUSE a script or a style served with another type, so every kind of file the
# portal serves is asked for its type: scripts and styles exactly, the rest present.
ctype() {
  local path=$1 want=$2 got
  got=$(curl -s --max-time 30 -o /dev/null -D - "$BASE$path" | tr -d '\r' | awk -F': ' 'tolower($1)=="content-type"{print $2}')
  if [[ $got =~ $want ]]; then echo "[PASS] $path content-type -> $got"; else echo "[FAIL] $path content-type -> '${got:-none}', want $want"; bad=$((bad + 1)); fi
}
ctype /assets/index-abc.js '^(text|application)/javascript'; ctype /assets/a.css '^text/css'
# A module script (.mjs, not in nginx's own list) gets the very type .js gets.
js=$(curl -s --max-time 30 -o /dev/null -w '%{content_type}' "$BASE/assets/index-abc.js"); ctype /assets/w.mjs "^${js%%;*}"
ctype /config/config.json '^application/json'; ctype / '^text/html'; ctype /login '^text/html'
for p in /assets/f.woff2 /assets/i.svg /assets/p.png /assets/m.wasm /favicon.ico; do ctype "$p" '^[a-z]+/[a-z0-9.+-]+'; done
# The origins that may frame the portal: listed in FRONTEND_FRAME_ANCESTORS, checked at start.
portal() {  # name, then the value of FRONTEND_FRAME_ANCESTORS (may be empty or odd); prints the container id
  local c; c=$(docker create --network "$NET" -p 127.0.0.1::8080 -e "FRONTEND_FRAME_ANCESTORS=$1" "$IMAGE")
  docker cp -q "$W/app" "$c:/app"; docker cp -q "$W/default.conf" "$c:/etc/nginx/conf.d/default.conf"
  docker cp -q "$W/headers.inc" "$c:/etc/nginx/conf.d/krateo-security-headers.inc"; docker cp -q "$W/hook.sh" "$c:/docker-entrypoint.d/40-krateo-resolver.sh"
  echo "$c"
}
F=$(portal 'https://portal.example.com, https://*.partner.example:8443'); EXTRA="$F"
trap 'docker rm -f "$C" "$A" $EXTRA >/dev/null 2>&1; docker network rm "$NET" >/dev/null 2>&1; rm -rf "$W"' EXIT
docker start "$F" >/dev/null
for _ in $(seq 1 40); do [ -n "$(docker port "$F" 8080/tcp 2>/dev/null)" ] && break; sleep 0.25; done
FB="http://$(docker port "$F" 8080/tcp | head -1)"
for _ in $(seq 1 60); do curl -s -o /dev/null "$FB/" && break; sleep 0.5; done
for p in / /assets/index-abc.js /assets/missing.js; do security "$FB" "$p" 'frame-ancestors https://portal.example.com https://*.partner.example:8443' ''; done
# An origin that could end the header value or add a directive stops the start, with the reason, and reaches no header.
for odd in "https://a.example; script-src *" 'https://a.example"' "https://a.example/path" "javascript:alert(1)" "https://a.example
https://b.example" "*"; do
  X=$(portal "$odd"); EXTRA="$EXTRA $X"
  docker start -a "$X" >"$W/start.log" 2>&1 || true
  if [ "$(docker inspect -f '{{.State.Running}}' "$X")" = false ] && grep -q "FRONTEND_FRAME_ANCESTORS" "$W/start.log"; then echo "[PASS] '$(printf %s "$odd" | head -1)' stops the start with a message"; else echo "[FAIL] '$(printf %s "$odd" | head -1)' did not stop the start"; bad=$((bad + 1)); fi
done
echo "$bad wrong answer(s) from $IMAGE"; exit "$bad"
