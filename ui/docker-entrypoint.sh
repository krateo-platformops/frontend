#!/bin/sh
# Installed into the official nginx image at /docker-entrypoint.d/40-krateo-resolver.sh. The image's
# /docker-entrypoint.sh runs every /docker-entrypoint.d/*.sh (as root, before nginx starts) and then
# execs the default CMD (`nginx -g 'daemon off;'`), so this does NOT start nginx itself.
#
# It performs the boot-time substitutions in conf.d/default.conf that must be resolved from the
# runtime environment:
#   1. __NGINX_PORT__     <- FRONTEND_CONTAINER_PORT (default 8080). Makes the listen port
#      configurable so the installer's per-component exposePort (chart service.port) reaches nginx
#      itself — the container binds whatever the chart declares as containerPort/targetPort/probe,
#      instead of a hardcoded value. Without this the nginx image ignored the chart's port and
#      crashlooped on the probe (port mismatch).
#   2. __NGINX_RESOLVER__ <- the pod's cluster DNS resolver, injected into the /autopilot/ proxy so
#      kagent-ui resolves at REQUEST time (see conf.d/default.conf). A literal upstream forces
#      boot-time resolution and nginx crashes if kagent-ui is absent, taking down the whole portal
#      UI (D6). Deferring to request time makes /autopilot/ degrade to 502 instead.
#   3. __FRAME_ANCESTORS__ / __X_FRAME_OPTIONS__ <- FRONTEND_FRAME_ANCESTORS (the chart's frameAncestors),
#      the origins that may show the portal in a frame. Empty: 'none' and X-Frame-Options DENY. An origin
#      that is not a plain origin STOPS the start with a message, and is never written into the header.
#   4. __AGENT_NAMESPACE__ <- FRONTEND_AGENT_NAMESPACE (the chart's agentNamespace), the namespace of kagent and
#      the assistants behind the /agentiko/ and /autopilot/ proxies. Unset or empty: krateo-system. A value that
#      is not a namespace name STOPS the start with a message, and is never written into the file.
set -e
CONF=/etc/nginx/conf.d/default.conf

# 0. FIRST, the origins that may frame the portal. Each must be an origin (scheme, host, optional port; a leading
# `*.` on the host is allowed): nothing that could end the header value or add a directive, so a quote,
# a semicolon, a path or a line break is refused, not dropped. The list is separated by spaces or commas.
ANCESTORS="${FRONTEND_FRAME_ANCESTORS:-}"
NL='
'
case "$ANCESTORS" in
  *"$NL"*) echo "FRONTEND_FRAME_ANCESTORS must be one line of origins; it holds a line break" >&2; exit 1 ;;
esac
LIST=""
set -f   # an origin such as https://*.example.com is not a pattern to expand
for ORIGIN in $(printf '%s' "$ANCESTORS" | tr ',' ' '); do
  if ! printf '%s' "$ORIGIN" | grep -Eq '^https?://(\*\.)?[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?$'; then
    echo "FRONTEND_FRAME_ANCESTORS: '$ORIGIN' is not an origin (expected https://host or https://host:port, with no path, quote or semicolon)" >&2
    exit 1
  fi
  LIST="${LIST:+$LIST }$ORIGIN"
done
if [ -z "$LIST" ]; then
  sed -i "s|__FRAME_ANCESTORS__|'none'|g; s|__X_FRAME_OPTIONS__|DENY|g" "$CONF"
else
  sed -i "s|__FRAME_ANCESTORS__|${LIST}|g; s|__X_FRAME_OPTIONS__||g" "$CONF"
fi
set +f
# Any refusal above exits before the listen port is substituted, so even where the image's entrypoint went on
# after a failing hook, nginx would find `listen __NGINX_PORT__` and refuse to start: a bad origin never serves.

# The namespace of the assistants (kagent-ui's address and the A2A path): a namespace name, one line, at most 63.
AGENT_NAMESPACE="${FRONTEND_AGENT_NAMESPACE:-krateo-system}"
case "$AGENT_NAMESPACE" in
  *"$NL"*) echo "FRONTEND_AGENT_NAMESPACE must be one namespace name; it holds a line break" >&2; exit 1 ;;
esac
if [ "${#AGENT_NAMESPACE}" -gt 63 ] || ! printf '%s' "$AGENT_NAMESPACE" | grep -Eq '^[a-z0-9]([-a-z0-9]*[a-z0-9])?$'; then
  echo "FRONTEND_AGENT_NAMESPACE: '$AGENT_NAMESPACE' is not a namespace name (lower case letters, digits and '-', at most 63)" >&2
  exit 1
fi
sed -i "s/__AGENT_NAMESPACE__/${AGENT_NAMESPACE}/g" "$CONF"

# The origin of snowplow, from the mounted config.json, for the shell's preconnect header (nginx.conf). Only a plain origin is ever written.
CONFIG_JSON="${FRONTEND_CONFIG_JSON:-/app/config/config.json}"
PRECONNECT=""
if [ -r "$CONFIG_JSON" ]; then
  ORIGIN="$(tr -d '\r\n' < "$CONFIG_JSON" | sed -n 's/.*"SNOWPLOW_API_BASE_URL"[[:space:]]*:[[:space:]]*"\(https\{0,1\}:\/\/[^/"]*\).*/\1/p')"
  if printf '%s' "$ORIGIN" | grep -Eq '^https?://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?$'; then PRECONNECT="<${ORIGIN}>; rel=preconnect; crossorigin"; fi
fi
sed -i "s|__PRECONNECT_LINK__|${PRECONNECT}|g" "$CONF"

# The files the program's first lines ask for, for the shell's preload header (nginx.conf).
PRELOAD="</config/config.json>; rel=preload; as=fetch; crossorigin, </config/brand.json>; rel=preload; as=fetch; crossorigin"
for CHUNK in /app/assets/tracing-*.js; do
  if [ -f "$CHUNK" ]; then PRELOAD="$PRELOAD, </assets/${CHUNK##*/}>; rel=modulepreload"; fi
done
sed -i "s|__PRELOAD_LINK__|${PRELOAD}|g" "$CONF"

# 1. Listen port from the environment (chart service.port -> FRONTEND_CONTAINER_PORT).
PORT="${FRONTEND_CONTAINER_PORT:-8080}"
sed -i "s/__NGINX_PORT__/${PORT}/g" "$CONF"

# 2. Cluster DNS resolver for the request-time /autopilot/ upstream.
RESOLVER="$(awk '/^nameserver/ {print $2; exit}' /etc/resolv.conf 2>/dev/null || true)"
: "${RESOLVER:=169.254.20.10}"   # NodeLocal DNSCache fallback if resolv.conf is unreadable
sed -i "s/__NGINX_RESOLVER__/${RESOLVER}/g" "$CONF"
