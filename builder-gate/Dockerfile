# The builder gate image. Built from the REPOSITORY ROOT (context "."), because the gate imports
# the portal's own lint and widget schemas from ui/src rather than copying them — so the image of a
# frontend tag carries exactly that tag's lint. Multi-arch in CI (component-image-build.yaml);
# never pushed from a workstation.
#
# Both build stages run on the BUILD platform and cross-compile, so the arm64 leg never runs npm or
# Go under emulation: the bundle is plain JavaScript and jqcheck is a static Go binary.

FROM --platform=$BUILDPLATFORM mirror.gcr.io/library/golang:1.26-alpine@sha256:d34389256c71ba781b9caf896befc399bc5327885fe91de8d3edf449a6c04b2c AS jqcheck
ARG TARGETOS
ARG TARGETARCH
WORKDIR /src
COPY builder-gate/jqcheck/ ./
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -trimpath -ldflags="-s -w" -o /out/jqcheck .

FROM --platform=$BUILDPLATFORM mirror.gcr.io/library/node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS bundle
# The release tag (component-image-build passes VERSION to every module), stamped into the envelope.
ARG VERSION=dev
WORKDIR /repo/builder-gate
COPY builder-gate/package.json builder-gate/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY ui/src /repo/ui/src
COPY builder-gate/ ./
RUN GATE_VERSION=$VERSION node build.mjs

FROM mirror.gcr.io/library/node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400
WORKDIR /app
COPY --from=bundle /repo/builder-gate/dist/server.cjs /repo/builder-gate/dist/cli.cjs ./
COPY --from=jqcheck /out/jqcheck /usr/local/bin/jqcheck
# The runtime runs `node` and nothing else: no package manager. The base image's bundled npm (and
# corepack) carries its own node_modules, and cross-spawn 7.0.6 in it (CVE-2026-137199, command
# injection on Windows, fixed in 7.1.0) shipped in every image even once the app's lockfile was
# clean. Removing them drops that whole dependency tree (least surface) instead of chasing the
# base image's npm version. Yarn classic (/opt/yarn-*) goes for the same reason: nothing here
# installs packages at runtime. The `image` job in .github/workflows/builder-gate.yaml asserts it.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
    /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg
ENV NODE_ENV=production JQCHECK_BIN=/usr/local/bin/jqcheck PORT=8080
USER 10001
EXPOSE 8080
# Kubernetes probes /healthz itself (the chart); this serves a plain `docker run`.
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "/app/server.cjs"]
