---
type: Configuration
title: frontend — configuration
description: The whole config surface — chart values with defaults, the rendered config.json contract, the nginx/port wiring, the env ConfigMap and the preview sandbox.
resource: oci://ghcr.io/krateo-platformops/charts/frontend
tags: [configuration, helm, config-json]
timestamp: 2026-08-07T00:00:00Z
---

# Configuration

Everything configurable, grounded in [`helm/frontend/values.yaml`](../helm/frontend/values.yaml)
+ [`values.schema.json`](../helm/frontend/values.schema.json) and the chart templates. The
`frontend-crds` chart has no values of its own (it only ships the CRDs).

> **Installer note:** when the Krateo installer deploys this chart, the
> `values.schema.json` **defaults** are applied — the schema, not `values.yaml`, is the
> effective source of truth for the rendered ConfigMap. The
> `values-schema-drift` CI job guards the two from drifting.

## Chart values

| Value | Default | Effect |
|---|---|---|
| `replicaCount` | `1` | Pod replicas (ignored when `autoscaling.enabled`). |
| `image.registry` / `image.repository` | `ghcr.io` / `krateo-platformops/frontend` | The SPA image. `global.imageRegistry` (default `""`) overrides the registry host on every image for mirror/air-gapped installs. |
| `image.tag` | `""` | Empty → the chart `appVersion` (the tag the release built). Pin here to override. |
| `image.pullPolicy` | `IfNotPresent` | |
| `service.type` / `service.port` | `ClusterIP` / `8080` | One value drives everything port-shaped: Service port, `containerPort`, probes **and** nginx's actual listen port (below). The installer's per-component `exposePort` lands here. |
| `ingress.*` | `enabled: false` | Standard optional ingress. |
| `resources` | `{}` | No defaults — set consciously. |
| `livenessProbe` / `readinessProbe` | HTTP `/` on `http` | Probe the SPA index. |
| `autoscaling.*` | `enabled: false` (1–100 pods, 80% CPU) | Standard HPA. |
| `serviceAccount.*` | `create: true`, `automount: true` | The portal needs no cluster permissions of its own (all data access goes through snowplow as the end user). |
| `podAnnotations` / `podLabels` / `nodeSelector` / `tolerations` / `affinity` / `podSecurityContext` / `securityContext` | `{}` | Standard pass-throughs. |
| `env` | *(unset)* | Free-form extra env vars, rendered into the `<fullname>` ConfigMap consumed via `envFrom`. |
| `agentgateway.enabled` | `false` | Send the Agentiko A2A calls to the agent gateway instead of kagent-ui (below). Injected by the installer from `features.agentGateway`. |
| `agentName` | `agentiko` | The orchestrator Agent the portal talks to, in both modes: with the gateway on, the last segment of `<origin>/api/a2a/<assistants-ns>/<agentName>`; otherwise the derived same-origin base `/<agentName>`, used when `config` sets neither `AGENTIKO_API_BASE_URL` nor `AUTOPILOT_API_BASE_URL`. An explicit base URL wins. Typed in the schema, defaulted only in `values.yaml`. |
| `agentNamespace` | `""` | The namespace of kagent and the assistants. Empty: the release namespace in the gateway's A2A path, and `krateo-system` behind the nginx proxies. Set, both use it; the proxies get it as `FRONTEND_AGENT_NAMESPACE`. A value that is not a namespace name is refused at render time. |
| `config.*` | see below | Rendered verbatim into the `config.json` the SPA boots from. |
| `previewSandbox.*` | `enabled: false` | The portal-builder live-preview sandbox (below). |
| `login.*` | *(unset)* | Login-screen branding, rendered as the `login` object of `config.json` (below). |
| `agentikoNotice.*` | *(unset)* | A plain-text notice above the Agentiko chat's message box, one text per language (below). |

The pod template carries a `checksum/configmap` annotation, so config changes roll the
Deployment.

## The `config.json` contract (`.Values.config`)

The chart renders `.Values.config` into the `<fullname>-config-vars` ConfigMap as
`config.json` (`templates/configmap.yaml`) and mounts it at `/app/config` — the SPA has
**no compiled-in endpoints** and stalls on a spinner without this file. Keys and chart
defaults:

| Key | Default | Effect |
|---|---|---|
| `SNOWPLOW_API_BASE_URL` | `http://localhost:8081` | The content API (`GET /call`) — every widget fetch. |
| `AUTHN_API_BASE_URL` | `http://localhost:8082` | Login strategies + token exchange. |
| `EVENTS_API_BASE_URL` / `EVENTS_PUSH_API_BASE_URL` | `http://localhost:8083` | Events list (`/events`) / SSE stream (`/notifications`). |
| `INIT` | `/call?resource=layouts&…&name=app-shell&namespace=krateo-system` | The bootstrap pointer to the app-shell `Layout` CR. There is no `ROUTES_LOADER` anymore — routing is data on the sidebar `Menu`. |
| `AUTOPILOT_API_BASE_URL` | *(unset → `/<agentName>`)* | Unset under both names, the chart derives `/<agentName>` (`/agentiko` by default): the same-origin path served by the nginx location for that Agent, proxied to its kagent A2A endpoint (no CORS). Set it explicitly to override; `""` hides the rail. It is deliberately absent from `values.yaml` and has no schema default, since either would count as set. The Agentiko rail renders only when the value is non-empty; the upstream it dials is `autopilot.upstream`. The Evidence panel's session-trace URL is derived from this value, not configured separately (see below). |
| `AUTOPILOT_AVAILABLE` | `""` | Clickability (not visibility) of the Agentiko toggle: `"false"` (set by the installer when agents aren't deployed) grays it out; `""` defers to the runtime reachability probe, which also grays it out on a `401`/`403` (invalid session, or gateway RBAC denies this user the agent). |
| `OTEL_COLLECTOR_URL` | `""` | Browser OTel traces endpoint; empty = the browser SDK stays off. |
| `SNOWPLOW_IDENTITY_INJECTION` | `""` | No effect any more: the browser never sends who is signed in; snowplow takes it from the read's own credential. Kept so that a values file that sets it stays valid. |
| `PROVENANCE_ENABLED` | `""` | Provenance for gated portal writes (on unless `"false"`). Where snowplow's `/capabilities` lists `call.provenance`, each write carries an `X-Krateo-Provenance` header and snowplow records it; otherwise one best-effort `AuditRecord` CR is POSTed per write, which needs the AuditRecord CRD. `"false"` turns both off. |
| `PREVIEW_SANDBOX_NAMESPACE` | `""` | The namespace draft widget CRs are applied into for live preview. **Do not set by hand when `previewSandbox.enabled`** — the chart then forces it to `previewSandbox.namespace` so config and provisioning cannot drift. |
| `USER_LOCALE` | `/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=user-locale&namespace=krateo-system` | The portal's `user-locale` RESTAction, read **as the signed-in person** at sign-in: their own language (`en` or `it`, kept in a key of their per-person ConfigMap) and the Platform's default (ConfigMap `portal-language`). The shell's first paint waits for the answer, so there is no flash of another language and nothing cached in the browser. Order: the person's choice, else the Platform's default, else English. Empty, or a failed read (a portal that predates it), means English and a disabled language item in the account menu; a failed read is logged. No schema default (see `NO_DEFAULT`). |
| `TENANT_CREDIT` | `/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=tenant-trial&namespace=krateo-dashboard` | The dashboard-page chart's `tenant-trial` RESTAction (the dashboard's trial card reads it too), the one source of the tenant's AI credit. It lives in the namespace that chart installs its page objects into (its `namespace` value, `krateo-dashboard` by default): an installation that installed the dashboard pages in another namespace sets this to it. An answer "not found" leaves the rail usable and says nothing. The Agentiko rail reads it through snowplow `/call` (the answer is the RESTAction; the filter's output is its `.status`, a flat body is refused) when it opens and after a failed turn. While the credit is suspended `.status.credit` holds `{state, reason, allowanceUsd, suspendedUntil}`: the rail shows why and until when above the chat input and holds Send (the draft is kept). It never reads a failed turn's error text. `""` = no read, the rail says nothing about credit. |
| `LICENCE_ACCESS` | `/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=agentiko-licence-access&namespace=krateo-system` | The portal's `agentiko-licence-access` RESTAction, read through snowplow `/call` **as the signed-in person** when the locked Agentiko rail opens. Its `.status` is `{allowed, evaluated}`: the person's own SelfSubjectAccessReview for patching the frontend config ConfigMap that carries `AGENTIKO_AVAILABLE` (the licence switch). "Activate licence" is hidden only on a definite no (`evaluated: true`, `allowed: false`), and "Ask your administrator" stays; an unset key, a failed read, or a review that could not be made shows it. No schema default (see `NO_DEFAULT`). |
| `STEP_UP_GATED_ACTIONS` | `/call?resource=configmaps&apiVersion=v1&name=krateo-gated-actions&namespace=krateo-system` | The platform's list of **gated actions**: the writes that need a stronger sign-in than the session has (ConfigMap `krateo-system/krateo-gated-actions`, key `actions.json`, rendered by the installer; entries are `{capability, acr, match: {group, resource, verbs, apiVersions?, namespaces?}, label?, labelKey?}`; `labelKey` names the catalog message for `label`, so each person reads the action's name in their own language, and `label` is what shows where the catalog has no entry). The portal reads it through snowplow `/call` **as the signed-in person**. Before sending a write that matches an entry, and when it holds no valid step-up credential for the entry's `acr`, it asks the person to verify (a redirect to their sign-in provider and back, authn's `stepUpAuthCodeURL`), then reopens the same confirmation: one click sends the write with the step-up credential, which is held in memory only. A list that is absent, unreadable or malformed gates nothing (logged once in the console); an entry that does not validate is dropped on its own. Where the cluster itself refuses a write with `403` and a message carrying `krateo:step-up-required acr=… capability=…;` (after the apiserver's admission prefix), the portal enters the same flow. `""` = no read, nothing gated by the portal. Unset: the default path. No schema default (see `NO_DEFAULT`). |
| `BUILDERS_NAMESPACE` | `krateo-system` | The namespace the Builder CRs (Portal, Blueprint, Controller Builders) live in. The frontend lists them as the signed-in user (snowplow `/list?category=builders`), so that user needs `get`/`list` on `builders.builders.templates.krateo.io` there. Empty, or a failed read, means no builder opens and the builder routes say why; there is no bundled fallback. No schema default (see `NO_DEFAULT`). |
| `PUBLIC_POST_PATHS` | *(unset)* | Comma-separated same-origin path prefixes a page may `POST` JSON to with **no credential**, e.g. `/request-access/api/v1/`: a Form's `fieldChecks` and `submitPost`, on a **public page** (`/public/<slug>`, `/public/<namespace>/<slug>`) and inside the signed-in shell alike (no token is sent there either). Prefix match by whole path segments, after `..` is resolved; absolute and protocol-relative URLs, and paths with whitespace, are always refused. Not a snowplow `/call` write. Unset or empty, no page can POST anywhere this way. Passes through as an extra `config` key; no `values.yaml` entry and no schema default (see `NO_DEFAULT`). |
| `SERVICE_ACTIONS` | *(unset)* | The services a widget's `service` action (`actions.service[]`) may **change with the person's token**, by the name the action gives: a JSON object, as a string (config values are strings), `{"<service>": {"prefix": "/identity/v1/groups", "acr": "<level>", "maxAgeSeconds": 300, "audience": "<audience>"}}`. `prefix` is required: the one same-origin path prefix every request of the service goes under (no query, fragment, dot segments or whitespace); the check runs on the address the browser would really request, and it must be exactly the address that was built. `acr` and `maxAgeSeconds` come **together** (the second factor the service asks for, and the oldest verification it accepts, measured from the step-up token's `auth_time`); `audience` needs both: the person's verified step-up token is exchanged at the sign-in service (`POST <AUTHN_API_BASE_URL>/exchange`, body `{"audience": …}`) for a token made for that audience, which is the only token sent, for that one request, never stored. Without `audience` the session's token is sent. An entry that is partial, has an unknown field or a bad prefix is **invalid**: it is not used, the browser console says which entry and why, its actions are drawn disabled, and nothing falls back to the session's token. Separate from `PUBLIC_POST_PATHS` (whose requests carry no token): a public page can never use this. A service that is not listed: its actions are drawn disabled ("Changes to this aren’t set up on this installation."). Off when unset: typed in `values.schema.json` (a string), a commented example in `values.yaml`, no schema default (see `NO_DEFAULT`/`OPTIONAL` in `scripts/gen-config-schema.py`). The sign-in service must allow the audience (`audienceExchange.audiences`). |

### `AGENTIKO_*` and `AUTOPILOT_*`: one key, two names

Every `AUTOPILOT_<KEY>` (the two above, the builder, git and voice keys in `values.yaml`, and
`AUTOPILOT_VOICE_TTS_MODEL` / `AUTOPILOT_VOICE_STYLE_PROMPT`) is also accepted as
`AGENTIKO_<KEY>`, the name after the product's rename. Values may set either name:

- **Precedence:** `AGENTIKO_<KEY>` wins whenever it is set, an empty string included. Unset, the
  `AUTOPILOT_<KEY>` value is used.
- **The chart** emits both names into `config.json` with that one value, and appends the
  gateway A2A path to both when `agentgateway.enabled`. `values.yaml` and the schema default only
  the `AUTOPILOT_` names; the `AGENTIKO_` names are typed in `values.schema.json` and never
  defaulted, because a default would always be present and beat an installer override still
  written under the old name.
- **The SPA** reads each key through one resolver, `agentikoConfig()` in
  `ui/src/context/agentikoConfig.ts`, with the same precedence.

The rollout order: this frontend first, then the installer switches its values to the
`AGENTIKO_` names, and once every cluster runs that installer the `AUTOPILOT_` fallback is removed
from the resolver, the chart template and `scripts/gen-config-schema.py`.

The SPA additionally understands optional keys not in the chart defaults —
`WIDGET_LIVE_REFRESH_ENABLED` (default on),
`TERMINAL_SOCKET_URL` — the full typed contract with per-key semantics is
`ui/src/context/ConfigContext.tsx` (see [ui/docs/behavior.md](../ui/docs/behavior.md)).
An install whose values still set `RENDER_API_BASE_URL` (the old direct `POST /render`) keeps installing:
`config` takes any string key, and the SPA no longer reads this one; a blueprint is rendered through the
`blueprint-render` RESTAction only.
`params.FRONTEND_NAMESPACE` is rendered from the release namespace, and is the namespace
convention pages (`flexes/page-<slug>`) resolve in.

### The public-pages namespace (`.Values.publicNamespace`)

A public page (`ui/src/public/PublicPage.tsx`) is rendered outside the signed-in shell, with no
credential, and snowplow serves it as its public identity `krateo:public` (snowplow#1334). Which
namespace it reads from depends on the address:

- `/public/<slug>` reads `flexes/page-<slug>` in `params.PUBLIC_NAMESPACE`, which the chart renders
  from the top-level `publicNamespace` value, `krateo-public` by default. It is an isolated
  namespace whose only Role is the one that grants `krateo:public` its pages, so those grants
  never live in the release namespace as `resourceNames` grants. The chart does not create the
  namespace; the page set that ships a public page ships it.
- `/public/<namespace>/<slug>` reads in the namespace the address names.

`publicNamespace` must be a namespace name (the schema checks it) and has no schema default, so an
unset key falls through to `values.yaml`. **If `config.json` has no `PUBLIC_NAMESPACE`** (an older
chart under a newer image), or it is empty, a short address opens nothing and says the
installation has no namespace set for public pages. It never falls back to `FRONTEND_NAMESPACE`:
that would read public pages from the release namespace, `krateo-system`. The installer's
`componentValues` schemas are closed: an install can override `publicNamespace` only once the
installer declares it under `componentValues['frontend']`. `scripts/test_chart_params.py` (the
`chart-render` job) renders the chart and checks the result.

### The login screen (`.Values.login`)

The top-level `login` value is rendered as the `login` object of `config.json`, beside `api` and
`params`, and the SPA reads it as `config.login`. Every key is optional and off when unset: the
block is absent from `values.yaml` and has no schema default, so an install that sets nothing gets
no `login` object, byte for byte the `config.json` of a chart without this value. Set, `config.json`
carries exactly the keys that are set.

| Key | Effect when set | Schema |
|---|---|---|
| `installationName` | The heading's second line reads "to Krateo PlatformOps · `<name>`". | string, non-empty |
| `requestAccountUrl` | Shows "Request an account", linked here. Set it whenever the public request-access page is installed (the installer sets it with the public-pages chart). Unset, the portal's own request page is linked where the installation serves it. A link to a public page of this portal is left out when that page's form is not offered (no address of a privacy notice). | an absolute `https://` URL, or a same-origin path starting with `/` (not `//` or `/\`) |
| `logoUrl` / `logoAlt` | The login-panel logo and its alt text, in place of the bundled Krateo logo. | string, non-empty |
| `headline` / `subtitle` | Marketing copy. | string, non-empty |
| `highlights` | Short lines of copy. | up to 5 strings, each 1–120 characters |

The block is typed by `scripts/gen-config-schema.py` (`LOGIN`), so the `values-schema-drift` job
also catches a default added by hand; `scripts/test_chart_login.py` (the `chart-render` job) renders
the chart and checks the result. **The installer's `componentValues` schemas are closed**: an install
can set `login` only once the installer declares it under `componentValues['frontend']`.

### The Agentiko chat notice (`.Values.agentikoNotice`)

The top-level `agentikoNotice` value is rendered as the `agentikoNotice` object of `config.json`, and the SPA reads it as
`config.agentikoNotice`. It draws one plain-text notice above the Agentiko chat's message box, for an install that wants to say
something to everyone who types there (for example, that the chat is a trial). Off when unset: the block is absent from
`values.yaml` and has no schema default, so an install that sets nothing gets no `agentikoNotice` object, and the chat is unchanged.

| Key | Effect when set | Schema |
|---|---|---|
| `en` / `it` | The text in that language. | string, 1 to 240 characters, plain text (it is drawn as text, never as markup) |

Which text a person sees: their own language, else the platform's default language when it is known, else English, else the first
language present. A further language is refused by the schema, as an unknown key is in `login`. The notice is under the credit
notice when both are shown, and the two together take at most a quarter of the chat's height, scrolling inside that if they need more.

**`config.json` is served before sign-in, so the text is readable by anyone who can load the portal.** Put nothing in it that
is not meant for them.

The block is typed by `scripts/gen-config-schema.py` (`AGENTIKO_NOTICE`); `scripts/test_chart_agentiko_notice.py` renders the chart and
checks the result. **The installer's `componentValues` schemas are closed**: an install can set `agentikoNotice` only once the installer
declares it under `componentValues['frontend']`.

## Container/nginx wiring

The image is the official nginx serving `/app`; at boot
`/docker-entrypoint.d/40-krateo-resolver.sh` (`ui/docker-entrypoint.sh`) substitutes:

1. the **listen port** from `FRONTEND_CONTAINER_PORT` (default `8080`) — which the
   Deployment sets to `service.port`, so Service, container, probes and nginx always
   agree;
2. the **cluster DNS resolver** into every proxy block, so `kagent-ui`
   resolves at *request* time — the portal starts (and the proxy degrades to 502)
   when kagent is absent, instead of nginx crashlooping;
3. the **origins that may show the portal in a frame** from `FRONTEND_FRAME_ANCESTORS`
   (`.Values.frameAncestors`, a list; see below);
4. the **namespace of the assistants** from `FRONTEND_AGENT_NAMESPACE` (`.Values.agentNamespace`; the chart sets
   the variable only when the value is set). Unset or empty it is `krateo-system`; a value that is not a namespace
   name (lower case letters, digits and `-`, at most 63) stops the container at start.

There is one proxy location per Agent, named after it, plus its sessions sibling for the
Evidence panel:

| Location | Rewrites to |
|---|---|
| `/agentiko/` | `/api/a2a/<assistants-ns>/agentiko/…` |
| `/agentiko/sessions/` | `/api/sessions/…` (`GET` only) |
| `/autopilot/` | `/api/a2a/<assistants-ns>/autopilot/…` |
| `/autopilot/sessions/` | `/api/sessions/…` (`GET` only) |

The portal reads the agent a thread belongs to from the location's name, so a location must
rewrite to the Agent it is named after (`ui/src/components/Agentiko/a2aEndpoint.test.ts`
checks `nginx.conf` and the vite dev proxy). `<assistants-ns>` is
`krateo-system` unless `FRONTEND_AGENT_NAMESPACE` names another; kagent-ui is dialled in the same namespace. `/autopilot/` is removed once Agent `autopilot`
is retired. Each A2A location dials the kagent-ui Service on port 8080 with
SSE-friendly settings, passing the caller's `Authorization` header through untouched
(`ui/nginx.conf`). It is used only when `agentgateway.enabled` is off — with the gateway on,
the browser calls the gateway directly and nginx is not involved.

### Compression

The portal's own files (the shell, the scripts and styles under `/assets/`, svg and json) go out gzipped to a browser that
sends `Accept-Encoding: gzip`: about a third of the bytes (the program of the first page is about 10.7 MB plain). The compressed
copies (`name.gz`) are made once when the image is built (`ui/scripts/compress-static.sh`) and served by nginx's `gzip_static`;
a file that has no copy beside it (the `config.json` the chart mounts) is compressed on the fly when it is above 1 KiB. Images and
fonts are not touched. Compression is switched on **only** in the two static locations (`/assets/` and `/`): the agents' proxies
(`/agentiko/`, `/autopilot/` and their sessions) and anything else stay as the upstream sent them, so an event stream is never
buffered or re-encoded. Headers, `Cache-Control` and the validators (`ETag`, `If-None-Match` answered with 304) are the same
with and without compression; `Vary: Accept-Encoding` tells a cache that both forms exist. `ui/scripts/test-nginx.sh` asks the real
server for all of this.

### The access line

The image's nginx writes one JSON line per request on its standard output, with seven fields: `time` (ISO 8601), `method`, `path`,
`status`, `bytes`, `duration` (seconds) and `upstream_status` (what the proxied server answered; empty where nothing was proxied).
The path is cut by a fixed rule and never carries a query: a proxied route keeps its fixed prefix (`/agentiko/`, `/autopilot/`); a
file that ships with the program (`/assets/…`, `/config/…`) keeps its full path when every part of it is a plain file name; anything
else is a page, known or not, and keeps its first part only (`/settings`, `/compositions`; `/` stays `/`, and a file at the root such
as the icon is one part). The first part ends at the first `/`, `?` or `%`, so an encoded or a doubled slash adds nothing to it, and
a path that climbs out of `/assets/` with `..` is a page. It is not nginx's `$uri`, which reads `/index.html` for every page once the
shell is served. A proxy that cannot reach the agents shows as a `502` (or `504`) on `/agentiko/` or `/autopilot/`, with
`upstream_status` `502` where a connection was made and refused, and empty where the name did not resolve. The error log keeps
the level `crit` and above; the lines it would write below that repeat the request as it was sent, and what a request came to is in its access line.
`ui/scripts/test-nginx.sh` checks all of this on the real nginx, in CI.

### Security headers and framing (`.Values.frameAncestors`)

Every answer of the image's nginx (the shell, assets, a 404, the configuration file, a hidden path) carries
`X-Content-Type-Options: nosniff`, `Content-Security-Policy: frame-ancestors …`, `Referrer-Policy:
strict-origin` (the origin only, never the page's full address: the sign-in code is in it) and `Permissions-Policy: camera=(), geolocation=(), microphone=(self)`
(the microphone is voice input), and the server names no nginx version. They come from one file,
`ui/krateo-security-headers.inc`, included by the server block and by each location that sets a header of
its own, because a location with an `add_header` inherits none from the server block. A header an upstream
(the agents' proxy) already sent is kept, never sent twice.

`frameAncestors` lists the origins allowed to embed the portal (`https://host`, `https://host:port`,
`https://*.host`). Empty, which is the default, means nobody may: `frame-ancestors 'none'` plus
`X-Frame-Options: DENY`. With origins listed the policy names exactly them and `X-Frame-Options` is left
out, because it cannot express a list. An entry that is not an origin (a path, a quote, a semicolon, a line
break) stops the container at start with a message naming it; it is never written into a header.

`Cross-Origin-Opener-Policy` is not set on purpose: the step-up opens a popup and reads its answer, which a
same-origin opener policy would cut off. HSTS belongs to the gateway, and the full content policy
(`script-src`, `img-src`) is not part of this. With a `script-src 'self'` set in front of it the portal
works; only the first page's own message that the portal didn't load is not shown, because the script that
shows it stands in the page itself.

### Security scanners

The portal is a single-page app: a path nginx does not know answers `200` with the app shell, because
only the app knows its routes. Hidden files at any depth (`/.env`, `/.git/config`) and Vite dev-server
paths (`/@fs/…`, `/@vite/…`) can never be a route, so they answer `404`. Others still answer with the
shell, such as `/secrets.env` or `/proc/self/environ`: a resource name in a route may contain dots, so a
file extension cannot rule one out.

To tell the shell from a real exposure, compare the response with `/login`: the same size and
`Content-Type: text/html` is the shell. Most scanners accept `/login` as their soft-404 baseline.
`ui/scripts/test-nginx.sh` asks a real nginx for each of these answers, in CI.

## `agentgateway.enabled` — and where the Agentiko JWT gets checked

The SPA sends the logged-in user's portal Bearer on **every** Agentiko A2A request. This
flag decides who validates it, by deciding what `AUTOPILOT_API_BASE_URL` ends up as:

| `agentgateway.enabled` | `AUTOPILOT_API_BASE_URL` | Path |
|---|---|---|
| `false` (default) | `/<agentName>` (default `/agentiko`) — the same-origin nginx proxy | → kagent-ui → kagent controller. No gateway, so nothing validates the token. |
| `true` | the chart turns the gateway **origin** into `<origin>/api/a2a/<assistants-ns>/<agentName>` (default `agentiko`; the release namespace unless `agentNamespace` is set) | browser → the agent gateway → kagent controller, directly, like every other backend. The gateway validates the token against `authn`'s JWKS and applies per-user agent / tool / delegation RBAC. |

The origin comes from the installer, resolved by the same exposure model that produces
`SNOWPLOW_API_BASE_URL` and friends — so set `config.AUTOPILOT_API_BASE_URL` to the **origin
only** when overriding it by hand. A *relative* value is left untouched, so an origin that
has not resolved yet degrades to the kagent-ui proxy instead of rendering a broken URL.

The **Evidence** panel's session read follows the same split, derived from the same value:
`<origin>/api/sessions/<id>/tasks` through the gateway (allowed by `sessionTrace` on
`agentgateway-policies`, `GET` only), or `/agentiko/sessions/<id>/tasks` through the nginx
proxy. Nothing configures it separately, and a denied or unreachable read only costs the panel
its delegated rows.

The installer injects `true` from `features.agentGateway`, which also puts the kagent
controller in `trusted-proxy` mode. That mode is why the flag matters twice over: a request
with **no** `Authorization` header is rejected (`401` — the rail is simply dead), and a
request that does carry one is *trusted without verification*. Only the gateway verifies, so
leaving the rail on a relative path with the gateway installed both works and is wrong — it
bypasses every RBAC layer and would accept a forged token.

> **This is a cross-origin call, so the gateway must answer CORS.** A browser precedes it
> with an unauthenticated `OPTIONS` preflight, which the gateway's authorization policy would
> `403`. `agentgateway-policies` has a `cors` block for exactly this, and the installer turns
> it on with the same `features.agentGateway` switch. Without it the rail cannot start.

### A conversation after the assistants move

The browser keeps each conversation with the assistant's name and, when the A2A address names one, its namespace.
When either differs at the next message, the text stays and the message goes without the old `contextId`, so it
opens a new conversation. A conversation stored without a namespace is continued as before. The same-origin
`/<agentName>` address names no namespace, so behind the nginx proxies only the name is compared.

## The preview sandbox (`previewSandbox.*`, default off)

When enabled, the chart provisions the quarantined namespace (default `krateo-preview`)
where previews write their drafts, and the author RBAC for the subjects in `authors`
(default the `admins` group; cohorts without a binding are fail-closed). Two previews use it:

- the **page builder** applies draft widget and RESTAction CRs there, so the deployed
  snowplow compiles them for the in-drawer live preview;
- the **Blueprint Builder** writes each draft chart there as one ConfigMap and renders it
  by name (portal `blueprint-render-draft`), because a chart sent in a GET's `?extras`
  passes the gateway's 16 KB HTTP/2 header limit. The ConfigMap is deleted as soon as the
  render answers.

There is no quota and no janitor: each preview removes what it wrote. The rendered
`config.json` carries the sandbox namespace automatically. Templates:
`helm/frontend/templates/preview-sandbox/`.
