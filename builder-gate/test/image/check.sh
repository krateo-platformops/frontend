#!/usr/bin/env bash
# The built builder-gate image carries no package manager and no cross-spawn, and still runs.
# Usage: check.sh <image>. Run by the `image` job in .github/workflows/builder-gate.yaml.
#
# The runtime stage needs only `node`. The base image's bundled npm shipped cross-spawn 7.0.6
# (CVE-2026-137199) even when the app's lockfile was clean; this keeps npm from coming back.
set -euo pipefail
img="${1:?usage: check.sh <image>}"

echo "--- cross-spawn anywhere in the image (must be empty)"
found="$(docker run --rm --entrypoint sh "$img" -c "find / -xdev -path '*node_modules/cross-spawn*' 2>/dev/null || true")"
echo "${found:-<none>}"
test -z "$found" || { echo "::error::cross-spawn is present in the image"; exit 1; }

echo "--- package-manager binaries (must all be absent)"
for b in npm npx corepack yarn yarnpkg; do
  if docker run --rm --entrypoint sh "$img" -c "command -v $b" >/dev/null 2>&1; then
    echo "::error::$b is present in the image"; exit 1
  fi
done
docker run --rm --entrypoint sh "$img" -c 'test ! -e /usr/local/lib/node_modules/npm && test ! -e /usr/local/lib/node_modules/corepack && ! ls -d /opt/yarn-* >/dev/null 2>&1 && test ! -L /usr/local/bin/yarn && test ! -L /usr/local/bin/yarnpkg'

echo "--- the CLI still runs"
# --help is not a flag the CLI knows: it prints its usage and exits 2, which is what is asserted.
out="$(docker run --rm --entrypoint node "$img" /app/cli.cjs --help 2>&1 || true)"
echo "$out"
grep -q "^usage: cli " <<<"$out" || { echo "::error::cli.cjs did not print its usage"; exit 1; }

echo "--- the server still starts and /healthz answers 200"
cid="$(docker run -d "$img")"
trap 'docker logs "$cid" 2>&1 | tail -20; docker rm -f "$cid" >/dev/null' EXIT
for _ in $(seq 1 30); do
  code="$(docker exec "$cid" wget -q -O /dev/null -S http://127.0.0.1:8080/healthz 2>&1 | awk '/HTTP\//{print $2; exit}' || true)"
  [ "$code" = 200 ] && { echo "healthz 200"; exit 0; }
  sleep 1
done
echo "::error::/healthz never returned 200"; exit 1
