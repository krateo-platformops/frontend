#!/usr/bin/env bash
# What ui/nginx.conf ANSWERS, asked of the real server: the image the Dockerfile ships on, with this
# config, its boot hook and a stand-in app. Reading the config cannot say which location wins.
#   ui/scripts/test-nginx.sh [image]      Exit code = wrong answers.
set -euo pipefail
cd "$(dirname "$0")/.."
IMAGE=${1:-$(awk '/^FROM .*nginx-unprivileged/{print $NF; exit}' Dockerfile)}
W=$(mktemp -d); mkdir -p "$W/app/assets" "$W/app/config" "$W/app/.git"
# Files above gzip_min_length (1 KiB), as the real ones are (the bundle is megabytes); the compressed copies are made by
# the script the image build runs (scripts/compress-static.sh), and config.json is a MOUNTED file: no copy beside it.
filler() { awk -v s="$1" -v n="$2" 'BEGIN { while (c < n) { print s; c += length(s) + 1 } }'; }
{ echo '<!doctype html>SHELL'; filler '<!-- the shell of the portal -->' 3000; } > "$W/app/index.html"
{ echo 'js'; filler 'const portal = "krateo";' 20000; } > "$W/app/assets/index-abc.js"
{ echo '.a { color: red; }'; filler '.b { margin: 0; }' 4000; } > "$W/app/assets/a.css"
for f in f.woff2 i.svg p.png m.wasm w.mjs; do echo x > "$W/app/assets/$f"; done; echo x > "$W/app/favicon.ico"
sh scripts/compress-static.sh "$W/app"
{ echo '{ "api": { "SNOWPLOW_API_BASE_URL": "https://api.example.com:8443/snowplow",'; filler '"k": "a mounted value",' 1500; echo '"z": 1 } }'; } > "$W/app/config/config.json"
echo 'js' > "$W/app/assets/tracing-abc123.js"   # the hashed module the shell's preload header names
cp krateo-security-headers.inc "$W/headers.inc"
# Present on disk on purpose: a hidden file must not be served even if one ever lands in the image.
echo 'SECRET' > "$W/app/.env"; echo 'SECRET' > "$W/app/.git/config"
cp nginx.conf "$W/default.conf"; cp docker-entrypoint.sh "$W/hook.sh"; chmod -R a+rwX "$W"; chmod a+rx "$W/hook.sh"
# Copied in, not mounted: the boot hook rewrites the config in place (port, resolver), as in the image.
# The agents' upstream is a stand-in on the same network, under the name the config proxies to.
NET=nginx-test-$$; docker network create "$NET" >/dev/null
# The stand-in sets one of the security headers itself, as an upstream may: the portal must keep it and add no second one.
BIG=$(head -c 3000 /dev/zero | tr '\0' 'a')   # an answer far above gzip_min_length, of the kinds the agents send
printf 'server { listen 8080; add_header Referrer-Policy "no-referrer" always; location ~ /big-stream$ { default_type text/event-stream; return 200 "%s"; } location ~ /big-json$ { default_type application/json; return 200 "%s"; } location / { return 200 "AGENT $request_method $request_uri"; } }\n' "$BIG" "$BIG" > "$W/agent.conf"; chmod a+r "$W/agent.conf"
A=$(docker create --network "$NET" --network-alias kagent-ui.krateo-system.svc.cluster.local --network-alias kagent-ui.krateo-assistants.svc.cluster.local "$IMAGE")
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
AEH=()   # extra request headers of the checks that ask with Accept-Encoding below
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
  got=$(curl -s --max-time 30 -o /dev/null -D - ${AEH[@]+"${AEH[@]}"} "$BASE$path" | tr -d '\r' | awk -F': ' 'tolower($1)=="cache-control"{print $2}')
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
  got=$(curl -s --max-time 30 -o /dev/null -D - ${AEH[@]+"${AEH[@]}"} "$base$path" | tr -d '\r' | awk -v n="$name" 'BEGIN{FS=": "} tolower($1)==tolower(n){print substr($0, length($1)+3)}')
  n=$(printf '%s\n' "$got" | grep -c . || true)
  if [ "$n" = 1 ] && [ "$got" = "$want" ]; then echo "[PASS] $path $name -> $got"; else echo "[FAIL] $path $name -> '$got' x$n, want '$want' x1"; bad=$((bad + 1)); fi
}
security() {
  local base=$1 path=$2 csp=$3 xfo=$4 referrer=${5:-strict-origin}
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
# WHAT THE SHELL TELLS THE BROWSER TO START ON (nginx.conf, the two maps): the second address to connect to, from the mounted
# config.json, and the files the program asks for first. On every answer that is the shell, on no other answer.
links() {  # base, path: the Link values, one per line
  curl -s --max-time 30 -o /dev/null -D - "$1$2" | tr -d '\r' | awk 'BEGIN{FS=": "} tolower($1)=="link"{print substr($0, length($1)+3)}'
}
linked() {  # base, path, wanted value (all the Link headers, in order, one per line)
  local got; got=$(links "$1" "$2")
  if [ "$got" = "$3" ]; then echo "[PASS] $2 link -> $(printf %s "${got:-none}" | tr '\n' ' ')"; else echo "[FAIL] $2 link -> '${got:-none}', want '${3:-none}'"; bad=$((bad + 1)); fi
}
CONNECT='<https://api.example.com:8443>; rel=preconnect; crossorigin'
FIRST='</config/config.json>; rel=preload; as=fetch; crossorigin, </config/brand.json>; rel=preload; as=fetch; crossorigin, </assets/tracing-abc123.js>; rel=modulepreload'
for p in / /index.html /login /compositions/team-a/shop; do linked "$BASE" "$p" "$CONNECT
$FIRST"; done
for p in /config/config.json /assets/index-abc.js /assets/missing.js /.env /agentiko/; do linked "$BASE" "$p" ''; done
# an address that is not a plain origin is never written into the header: no preconnect, the rest stays
for odd in 'https://a.example;x' '/snowplow' 'https://a b.example' 'https://a.example>; rel=preload'; do
  X=$(portal ''); EXTRA="$EXTRA $X"
  printf '{ "api": { "SNOWPLOW_API_BASE_URL": "%s" } }\n' "$odd" > "$W/odd.json"; chmod a+r "$W/odd.json"; docker cp -q "$W/odd.json" "$X:/app/config/config.json"
  docker start "$X" >/dev/null
  for _ in $(seq 1 40); do [ -n "$(docker port "$X" 8080/tcp 2>/dev/null)" ] && break; sleep 0.25; done
  XB="http://$(docker port "$X" 8080/tcp | head -1)"
  for _ in $(seq 1 60); do curl -s -o /dev/null "$XB/" && break; sleep 0.5; done
  linked "$XB" /login "$FIRST"
done
# An origin that could end the header value or add a directive stops the start, with the reason, and reaches no header.
for odd in "https://a.example; script-src *" 'https://a.example"' "https://a.example/path" "javascript:alert(1)" "https://a.example
https://b.example" "*"; do
  X=$(portal "$odd"); EXTRA="$EXTRA $X"
  docker start -a "$X" >"$W/start.log" 2>&1 || true
  if [ "$(docker inspect -f '{{.State.Running}}' "$X")" = false ] && grep -q "FRONTEND_FRAME_ANCESTORS" "$W/start.log"; then echo "[PASS] '$(printf %s "$odd" | head -1)' stops the start with a message"; else echo "[FAIL] '$(printf %s "$odd" | head -1)' did not stop the start"; bad=$((bad + 1)); fi
done
# THE ASSISTANTS' NAMESPACE (FRONTEND_AGENT_NAMESPACE, the chart's agentNamespace). Unset: the running file names
# krateo-system, as the file did before the variable existed. Set: no `set` or `rewrite` line does, and the requests
# reach the other namespace's address. Not a namespace name: the container does not start.
conf() { docker exec "$1" nginx -T 2>/dev/null; }
agent_lines() { conf "$1" | grep -E '^[[:space:]]*(set|rewrite)[[:space:]].*(kagent-ui\.|/api/a2a/)'; }
n=$(agent_lines "$C" | grep -c 'krateo-system' || true)
if [ "$n" = 6 ] && ! conf "$C" | grep -q '__AGENT_NAMESPACE__'; then echo "[PASS] unset: the six lines name krateo-system"; else echo "[FAIL] unset: $n lines name krateo-system (want 6), or the placeholder is left"; bad=$((bad + 1)); fi
namespaced() {  # the value of FRONTEND_AGENT_NAMESPACE; prints the container id
  local c; c=$(docker create --network "$NET" -p 127.0.0.1::8080 -e "FRONTEND_AGENT_NAMESPACE=$1" "$IMAGE")
  docker cp -q "$W/app" "$c:/app"; docker cp -q "$W/default.conf" "$c:/etc/nginx/conf.d/default.conf"
  docker cp -q "$W/headers.inc" "$c:/etc/nginx/conf.d/krateo-security-headers.inc"; docker cp -q "$W/hook.sh" "$c:/docker-entrypoint.d/40-krateo-resolver.sh"
  echo "$c"
}
M=$(namespaced krateo-assistants); EXTRA="$EXTRA $M"
docker start "$M" >/dev/null
for _ in $(seq 1 40); do [ -n "$(docker port "$M" 8080/tcp 2>/dev/null)" ] && break; sleep 0.25; done
MB="http://$(docker port "$M" 8080/tcp | head -1)"
for _ in $(seq 1 60); do curl -s -o /dev/null "$MB/" && break; sleep 0.5; done
total=$(agent_lines "$M" | grep -c . || true); old=$(agent_lines "$M" | grep -c 'krateo-system' || true); new=$(agent_lines "$M" | grep -c 'krateo-assistants' || true)
if [ "$total" = 6 ] && [ "$old" = 0 ] && [ "$new" = 6 ] && docker exec "$M" nginx -t >/dev/null 2>&1; then echo "[PASS] set: six lines name krateo-assistants, none krateo-system, nginx -t succeeds"; else echo "[FAIL] set: $total lines, $new name krateo-assistants, $old krateo-system"; bad=$((bad + 1)); fi
saved=$BASE; BASE=$MB
for a in agentiko autopilot; do ask "AGENT GET /api/a2a/krateo-assistants/$a/" "/$a/"; ask "AGENT GET /api/sessions/x" "/$a/sessions/x"; done
BASE=$saved
for odd in 'a;b' 'Krateo' '-a' 'a-' 'a.b' 'a b' 'a|b' "$(printf 'a%.0s' $(seq 1 64))" 'krateo-assistants
other'; do
  X=$(namespaced "$odd"); EXTRA="$EXTRA $X"
  timeout 30 docker start -a "$X" >"$W/start.log" 2>&1 || true
  if [ "$(docker inspect -f '{{.State.Running}}' "$X")" = false ] && grep -q "FRONTEND_AGENT_NAMESPACE" "$W/start.log"; then echo "[PASS] namespace '$(printf %s "$odd" | head -1)' stops the start with a message"; else echo "[FAIL] namespace '$(printf %s "$odd" | head -1)' did not stop the start"; bad=$((bad + 1)); fi
done
# COMPRESSION: the portal's own files go out gzipped to a browser that asks for it, a proxied answer never does, and nothing else
# about an answer changes (headers, validators, 404s). Each check below is RED on a config without compression.
if docker exec "$C" nginx -V 2>&1 | grep -q http_gzip_static_module; then echo "[PASS] the image's nginx has the gzip_static module"; else echo "[FAIL] the image's nginx has no gzip_static module"; bad=$((bad + 1)); fi
encoding() { curl -s --max-time 30 -o /dev/null -D - ${3:+-H "Accept-Encoding: $3"} "$BASE$1" | tr -d '\r' | awk -F': ' 'tolower($1)=="content-encoding"{print tolower($2)}'; }
expect_encoding() {  # path, Accept-Encoding ("" = none sent), wanted Content-Encoding ("" = none)
  local got; got=$(encoding "$1" "" "$2")
  if [ "$got" = "$3" ]; then echo "[PASS] $1 asked with '${2:-nothing}' -> content-encoding '${got:-none}'"; else echo "[FAIL] $1 asked with '${2:-nothing}' -> content-encoding '${got:-none}', want '${3:-none}'"; bad=$((bad + 1)); fi
}
for p in /assets/index-abc.js /assets/a.css / /login /config/config.json; do
  expect_encoding "$p" 'gzip, deflate, br' gzip; expect_encoding "$p" '' ''; expect_encoding "$p" 'identity' ''
done
# small and already-compressed files are not touched
for p in /assets/f.woff2 /assets/p.png /assets/i.svg /favicon.ico; do expect_encoding "$p" gzip ''; done
for p in /agentiko/big-stream /autopilot/big-json /agentiko/sessions/big-json /autopilot/sessions/big-json; do
  expect_encoding "$p" 'gzip, deflate, br' ''
  n=$(curl -s --max-time 30 -H 'Accept-Encoding: gzip' "$BASE$p" | wc -c | tr -d ' ')
  if [ "$n" = 3000 ]; then echo "[PASS] $p (proxied) comes through byte for byte: $n bytes"; else echo "[FAIL] $p (proxied) is $n bytes, want 3000"; bad=$((bad + 1)); fi
done
# what a browser gets, once decompressed, is the file; and a cache is told the answer depends on the request
for p in /assets/index-abc.js /assets/a.css; do
  if curl -s --max-time 30 --compressed "$BASE$p" | cmp -s - "$W/app$p"; then echo "[PASS] $p decompressed is the file"; else echo "[FAIL] $p decompressed is not the file"; bad=$((bad + 1)); fi
  v=$(curl -s --max-time 30 -o /dev/null -D - -H 'Accept-Encoding: gzip' "$BASE$p" | tr -d '\r' | awk -F': ' 'tolower($1)=="vary"{print tolower($2)}')
  if [[ $v == *accept-encoding* ]]; then echo "[PASS] $p says Vary: $v"; else echo "[FAIL] $p has no Vary: Accept-Encoding (got '${v:-none}')"; bad=$((bad + 1)); fi
done
ask 404 /assets/missing.js; AEH=(-H 'Accept-Encoding: gzip'); ask_ae() { local code; code=$(curl -s --max-time 30 -o /dev/null -w '%{http_code}' -H 'Accept-Encoding: gzip' "$BASE$1"); if [ "$code" = "$2" ]; then echo "[PASS] $1 asked with gzip -> $code"; else echo "[FAIL] $1 asked with gzip -> $code, want $2"; bad=$((bad + 1)); fi; }
ask_ae /assets/missing.js 404; ask_ae /.env 404; ask_ae /assets/index-abc.js 200
# the same headers on a compressed answer: security headers once each, Cache-Control as before
for p in / /assets/index-abc.js /assets/missing.js /config/config.json; do security "$BASE" "$p" "$DENY" DENY; done
for p in / /index.html /login /config/config.json; do cached no-cache "$p"; done
cached 'public, max-age=31536000, immutable' /assets/index-abc.js; cached '' /assets/missing.js
# the validators: a copy answers 304 for itself, compressed or not (the shell, the mounted config, a hashed asset)
conditional() {  # path, Accept-Encoding the request is made with ("" = none)
  local etag again
  etag=$(curl -s -o /dev/null -D - ${2:+-H "Accept-Encoding: $2"} "$BASE$1" | tr -d '\r' | awk -F': ' 'tolower($1)=="etag"{print $2}')
  again=$(curl -s -o /dev/null -w '%{http_code}' ${2:+-H "Accept-Encoding: $2"} -H "If-None-Match: $etag" "$BASE$1")
  if [ -n "$etag" ] && [ "$again" = 304 ]; then echo "[PASS] $1 unchanged, asked with '${2:-nothing}' -> 304"; else echo "[FAIL] $1 unchanged, asked with '${2:-nothing}' -> $again (etag ${etag:-none}), want 304"; bad=$((bad + 1)); fi
}
for p in /login /index.html /config/config.json /assets/index-abc.js; do conditional "$p" gzip; conditional "$p" ''; done
AEH=()
# THE ACCESS LINE: one JSON line per request with seven fields, whatever the request carries. Each kind of location is asked with made-up
# values in the places a request can carry them; none of them may be in anything the server writes (standard output and standard error
# together), each request is exactly one line, and every line is valid JSON with exactly the seven fields. The path is the request's own
# without its query (a page's $uri would read /index.html for every route). RED on a config with no log_format of its own.
L=$(portal ''); EXTRA="$EXTRA $L"
trap 'docker rm -f "$C" "$A" $EXTRA >/dev/null 2>&1; docker network rm "$NET" >/dev/null 2>&1; rm -rf "$W"' EXIT
docker start "$L" >/dev/null
for _ in $(seq 1 40); do [ -n "$(docker port "$L" 8080/tcp 2>/dev/null)" ] && break; sleep 0.25; done
LB="http://$(docker port "$L" 8080/tcp | head -1)"; LH=${LB#http://}
for _ in $(seq 1 60); do curl -s -o /dev/null "$LB/" && break; sleep 0.5; done
B0=$(docker logs "$L" 2>/dev/null | grep -c '^{' || true)   # lines of the readiness probing above: not part of the count
MARK_NS=nsx9-marker; MARK_NAME=namey7-marker; MARK_USERNAME=anna4k-marker
MARK_XFF=203.0.113.77; MARK_REF=ref-marker-7c1; MARK_Q=query-marker-9f2; MARK_UA=agent-marker-4d8; MARK_USER=user-marker-b35
WANT=()   # the path each request must be logged with, in the order asked ("" = none can be told)
lreq() {  # expected path, curl arguments (the URL last): a request carrying all the made-up values
  WANT+=("$1"); shift
  curl -s -o /dev/null --max-time 30 --path-as-is -H "X-Forwarded-For: $MARK_XFF" -H "Referer: https://$MARK_REF.invalid/r" -A "$MARK_UA" -u "$MARK_USER:pw" "$@" || true
}
raw() {  # expected path, the bytes of a request as sent (no HTTP client in the way)
  WANT+=("$1"); exec 3<>"/dev/tcp/${LH%:*}/${LH#*:}"; printf "%b" "$2" >&3; timeout 10 cat <&3 >/dev/null || true; exec 3<&-
}
while read -r want p; do lreq "$want" "$LB$p?token=$MARK_Q&a=b"; done <<LIST
/ /
/login /login
/compositions /compositions/$MARK_NS/$MARK_NAME
/assets/index-abc.js /assets/index-abc.js
/assets/missing.js /assets/missing.js
/config/config.json /config/config.json
/config/brand.json /config/brand.json
/.env /.env
/@vite /@vite/client
/favicon.ico /favicon.ico
/agentiko/ /agentiko/x
/autopilot/ /autopilot/x
/agentiko/ /agentiko/sessions/$MARK_NAME
/autopilot/ /autopilot/sessions/$MARK_NAME
LIST
lreq / -H 'User-Agent: Wget' "$LB/?$MARK_Q"                                       # the health probe's own request
lreq "/a" "$LB/a%3Fb?$MARK_Q"                                                       # an encoded "?" does not add a part
lreq "/login" "$LB/login?$MARK_Q?$MARK_Q"                                          # a second "?" belongs to the query
lreq "/settings" "$LB/settings%2Fusers%2F$MARK_USERNAME"                           # encoded slashes give no name through
lreq "/settings" "$LB/settings%2fusers%2f$MARK_USERNAME?x=1"
lreq "/" "$LB//settings//$MARK_USERNAME"                                           # doubled slashes: the first part is empty
lreq "/compositions" "$LB/compositions/$MARK_NS/$MARK_NAME?x=1"
lreq "/assets" "$LB/assets/../compositions/$MARK_NS/$MARK_NAME"                    # a way out of the files' directory is a page
lreq "/assets" "$LB/assets/%2e%2e/compositions/$MARK_NS/$MARK_NAME"
lreq "/config" "$LB/config/./../compositions/$MARK_NS/$MARK_NAME"
lreq "/assets" "$LB/assets/a%2Fb/$MARK_NAME"
lreq "/agentiko/" "$LB/agentiko/sessions/$MARK_USERNAME/tasks"
lreq "/assets/missing-file-xq3.js" "$LB/assets/missing-file-xq3.js"      # a file that is not there keeps its name: no page leads there, and it is how a missing one is found
head -c 2000000 /dev/zero > "$W/big"; lreq /login --data-binary "@$W/big" "$LB/login?$MARK_Q"   # a body above the limit
lreq "" "$LB/assets/$(head -c 20000 /dev/zero | tr '\0' a)?$MARK_Q"                # a request line far too long
raw "" "GET ?x=$MARK_Q HTTP/1.1\r\nHost: a\r\nReferer: https://$MARK_REF.invalid/\r\nX-Forwarded-For: $MARK_XFF\r\nConnection: close\r\n\r\n"
raw "" "GET /settings\001\002%01/$MARK_USERNAME HTTP/1.1\r\nHost: a\r\nConnection: close\r\n\r\n"   # control characters: nginx refuses the line, and it still reads as one JSON line with no path
raw "" "GET /settings/$MARK_USERNAME\001 HTTP/1.1\r\nHost: a\r\nConnection: close\r\n\r\n"
raw "" "NOT-HTTP $MARK_Q\r\nReferer: https://$MARK_REF.invalid/\r\n\r\n"           # a request line that is not HTTP
# The agents' upstream gone: a name that no longer resolves, then one that resolves and refuses the connection.
docker stop "$A" >/dev/null
for p in /agentiko/x /autopilot/sessions/x; do lreq "${p%%/[sx]*}/" "$LB$p?token=$MARK_Q"; done
RF=$(docker create --network "$NET" --network-alias kagent-ui.krateo-system.svc.cluster.local --entrypoint sleep "$IMAGE" 600); EXTRA="$EXTRA $RF"; docker start "$RF" >/dev/null
for p in /agentiko/x /autopilot/sessions/x; do lreq "${p%%/[sx]*}/" "$LB$p?token=$MARK_Q"; done
sleep 1
docker logs "$L" > "$W/log.out" 2> "$W/log.err" || true
# The boot script's own lines come first; the access lines are everything after "ready for start up", less those of the readiness probing.
awk 'f{print} /Configuration complete; ready for start up/{f=1}' "$W/log.out" | tail -n +$((B0 + 1)) > "$W/access.lines"
n=$(grep -c . "$W/access.lines" || true)
if [ "$n" = "${#WANT[@]}" ]; then echo "[PASS] ${#WANT[@]} requests, $n lines: exactly one line each"; else echo "[FAIL] ${#WANT[@]} requests but $n lines"; bad=$((bad + 1)); fi
cat "$W/log.out" "$W/log.err" > "$W/log.all"
leak=""
for m in "$MARK_XFF" "$MARK_REF" "$MARK_Q" "$MARK_UA" "$MARK_USER" "$MARK_NS" "$MARK_NAME" "$MARK_USERNAME"; do grep -q -- "$m" "$W/log.all" && leak="$leak $m"; done
grep -qE '[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}' "$W/log.all" && leak="$leak <a dotted number>"
if [ -z "$leak" ]; then echo "[PASS] none of the made-up values is anywhere in the server's output"; else echo "[FAIL] in the server's output:$leak"; bad=$((bad + 1)); fi
if grep -qE 'client:|request: |referrer:|\[(error|warn)\]' "$W/log.err"; then echo "[FAIL] the error log carries a request"; bad=$((bad + 1)); else echo "[PASS] the error log carries no request"; fi
printf '%s\n' "${WANT[@]}" > "$W/want.paths"
if out=$(python3 - "$W/access.lines" "$W/want.paths" <<'PY'
import json, re, sys
lines = [l for l in open(sys.argv[1]).read().split('\n') if l]
want = open(sys.argv[2]).read().split('\n')[:-1]
keys = {'time', 'method', 'path', 'status', 'bytes', 'duration', 'upstream_status'}
bad = []
for i, l in enumerate(lines):
    try:
        o = json.loads(l)
    except ValueError:
        bad.append(f'line {i + 1} is not JSON: {l[:80]}'); continue
    if not isinstance(o, dict) or set(o) != keys:
        bad.append(f'line {i + 1} has the fields {sorted(o) if isinstance(o, dict) else o}'); continue
    if not re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d', o['time']): bad.append(f'line {i + 1}: time {o["time"]!r} is not ISO 8601')
    if not isinstance(o['status'], int) or not isinstance(o['bytes'], int) or isinstance(o['duration'], bool) or not isinstance(o['duration'], (int, float)):
        bad.append(f'line {i + 1}: status, bytes and duration must be numbers')
    if not isinstance(o['path'], str) or '?' in o['path']: bad.append(f'line {i + 1}: path {o["path"]!r} holds a query')
    if i < len(want) and o['path'] != want[i]: bad.append(f'line {i + 1}: path {o["path"]!r}, want {want[i]!r}')
    if not isinstance(o['upstream_status'], str) or not isinstance(o['method'], str): bad.append(f'line {i + 1}: method and upstream_status must be strings')
print('\n'.join(bad)); sys.exit(1 if bad else 0)
PY
); then echo "[PASS] every line is JSON with the seven fields, the path cut to its fixed part"; else printf '%s\n' "$out" | sed 's/^/[FAIL] /'; bad=$((bad + 1)); fi
# What a failing proxy leaves in the line: the status, and what the proxied server answered where one did.
statuses=$(python3 -c "
import json,sys
for l in open(sys.argv[1]):
    o=json.loads(l) if l.startswith('{') else None
    if o and o['path'].startswith(('/agentiko','/autopilot')): print(o['status'], repr(o['upstream_status']))" "$W/access.lines" 2>/dev/null | tail -8 | tr '\n' ';')
if [[ $statuses == *"200 '200'"* && $statuses == *"502 '502'"* ]]; then echo "[PASS] a proxied answer says what the proxied server answered; a refused connection is a 502 with upstream_status 502"; else echo "[FAIL] the proxied requests read: $statuses"; bad=$((bad + 1)); fi
echo "$bad wrong answer(s) from $IMAGE"; exit "$bad"
