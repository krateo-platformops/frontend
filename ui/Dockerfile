# Build the SPA on the BUILD platform (the runner's native arch), NOT the target arch. The `dist/`
# output is static web assets — architecture-neutral — so there is no reason to run the JS toolchain
# under QEMU emulation for linux/arm64. Doing so is what caused the intermittent multi-platform build
# crash `qemu: uncaught target signal 4 (Illegal instruction) - core dumped` during `npm run build`
# (esbuild/rollup native code illegal-instructions under QEMU). Pinning react-build to $BUILDPLATFORM
# runs the build natively for every target platform — no emulation, and much faster. The final nginx
# stage below stays per-TARGETPLATFORM (it pulls the correct-arch nginx and just copies the neutral dist).
FROM --platform=$BUILDPLATFORM mirror.gcr.io/library/node:24.2.0-alpine3.22@sha256:7aaba6b13a55a1d78411a1162c1994428ed039c6bbef7b1d9859c25ada1d7cc5 as react-build
LABEL maintainer "Krateo <contact@krateo.io>"

ARG VERSION
# release commit sha for the footer's build stamp — the image has no .git for vite's fallback
ARG APP_BUILD
ENV APP_BUILD=$APP_BUILD

WORKDIR /app
COPY . ./
RUN npm install
RUN npm version $VERSION
ENV NODE_OPTIONS=--max_old_space_size=4096
RUN npm run build

# remove config folder that is used for local development
#in production a volume is mounted in the container
RUN rm -r dist/config
# compressed copies beside the files, for nginx gzip_static (nginx.conf)
RUN sh scripts/compress-static.sh dist

# server environment — official upstream nginx UNPRIVILEGED variant (NOT bitnami/nginx, whose free
# Docker Hub images are being sunset). nginxinc/nginx-unprivileged is the same official image, built
# to run as a NON-ROOT user (uid 101) — it satisfies Trivy DS-0002 (no root container) without any
# behavioural change: it ships the identical /docker-entrypoint.d/ hook mechanism, /etc/nginx/conf.d
# is group-writable by the nginx user (so the boot-time sed in 40-krateo-resolver.sh still rewrites
# default.conf), and it already defaults to listening on 8080. The listen port stays configurable via
# FRONTEND_CONTAINER_PORT (default 8080) so the installer's per-component exposePort (the chart's
# service.port) drives what the container binds — containerPort = service.port = targetPort = probe
# port all agree. Pin the current STABLE minor (1.30.x; even minor = stable in nginx's scheme) —
# auto-picks patch releases on rebuild, never jumps minors. (Mainline is 1.31.x.)
FROM mirror.gcr.io/nginxinc/nginx-unprivileged:1.30-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03
LABEL maintainer "Krateo <contact@krateo.io>"

# The build-time filesystem edits (create /app, replace default.conf, install the boot hook) need
# write access to root-owned paths, so do them as root, then drop back to the unprivileged nginx
# user (uid 101) for the runtime layer so the container never runs as root (Trivy DS-0002).
USER root

# The SPA build output. The chart mounts the runtime config.json at /app/config, so the doc root
# (set in nginx.conf) is /app — keep the app files here so /config/config.json resolves.
COPY --from=react-build /app/dist /app

# Replace the stock server with ours (listen __NGINX_PORT__ + SPA try_files + the /autopilot/ A2A
# proxy). __NGINX_PORT__ and __NGINX_RESOLVER__ are substituted at boot by 40-krateo-resolver.sh.
RUN rm -f /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf
# The security headers, included by the server block and by each location that sets a header of its own
# (nginx.conf). Not *.conf, so nginx does not also load it on its own at the http level.
COPY krateo-security-headers.inc /etc/nginx/conf.d/krateo-security-headers.inc
# Boot-time substitutions (listen port + DNS resolver). The image's /docker-entrypoint.sh runs every
# /docker-entrypoint.d/*.sh before nginx starts and then execs the default CMD (nginx -g
# 'daemon off;'), so we reuse the stock ENTRYPOINT/CMD and only drop in this hook. conf.d is
# group-writable by the nginx user, so the sed rewrite in the hook works as the non-root runtime user.
COPY docker-entrypoint.sh /docker-entrypoint.d/40-krateo-resolver.sh
RUN chmod +x /docker-entrypoint.d/40-krateo-resolver.sh

# Default listen port; the chart overrides this from .Values.service.port (installer exposePort).
ENV FRONTEND_CONTAINER_PORT=8080
EXPOSE 8080

# Liveness probe on the SPA doc root (Trivy DS-0026). Uses the configured listen port so it tracks
# FRONTEND_CONTAINER_PORT / the chart's service.port; wget ships in the alpine base.
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${FRONTEND_CONTAINER_PORT}/" || exit 1

# Run as the non-root nginx user (uid 101) at runtime — satisfies Trivy DS-0002 (no root container).
USER nginx
