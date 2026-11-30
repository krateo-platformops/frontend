---
type: Log
title: frontend — log
description: Curated chronological history — notable changes, decisions and incidents; release notes stay in GitHub Releases.
resource: oci://ghcr.io/krateo-platformops/charts/frontend
tags: [history]
timestamp: 2026-08-25T00:00:00Z
---

# Log

Curated history, newest first. Durable decision records and dated notes live with the
code under [`ui/docs/`](../ui/docs/llms.txt) (e.g. the executed
[antd-migration-plan](../ui/docs/antd-migration-plan.md)).

## 2026-11-30 — the language switcher (X2)

The account menu has a Language item (English / Italiano, each in its own language). A person's choice is a key
(`locale`) in their per-person ConfigMap, written as them through snowplow `/call`; the Platform has a default
(ConfigMap `portal-language`, set in Settings > Platform). The shell reads both once at sign-in, as the person,
through the portal's `user-locale` RESTAction (`config.USER_LOCALE`), and its first paint waits for the answer:
the person's choice, else the Platform's default, else English. A language is applied only after its write
succeeded, in place (no reload), and antd's locale pack and dayjs follow it through `setLocale`. Where the
person has no per-person store the item is disabled, with its reason, never hidden. The sign-in page stays
English. See `ui/src/i18n/personalLocale.ts` and the portal's `docs/language.md`.

## 2026-11-08 — the portal defaults to Agent `agentiko`

The orchestrator is renamed from `autopilot` to `agentiko`, and both Agents run side by side
until `autopilot` is retired. The chart now defaults to the new one:

- **One knob, top-level `agentName`** (default `agentiko`), picks the Agent in both modes. With
  the gateway on it ends the A2A path, `<origin>/api/a2a/<ns>/<agentName>`, in place of the
  literal `autopilot`. Otherwise the same-origin base is derived as `/<agentName>`.
- **`config.AUTOPILOT_API_BASE_URL` is no longer defaulted** (it was `/autopilot`): unset under
  both names, it is derived from `agentName`. An explicitly set value still wins, and `""` still
  hides the rail.
- New nginx locations `/agentiko/` and `/agentiko/sessions/` rewrite to Agent `agentiko`.
  `/autopilot/` still rewrites to Agent `autopilot`.
- **An install that takes these defaults talks to Agent `agentiko`, so that Agent must exist.**
  To stay on `autopilot`, set `agentName=autopilot`: `config.json` is then byte-identical to
  1.8.33's in both modes. An `AUTOPILOT_API_BASE_URL` already stored in a composition spec, such
  as 1.8.33's schema default `/autopilot`, counts as explicitly set and keeps winning. A thread
  opened against one Agent is not continued on the other (frontend#639): after a switch, the
  next message starts a new thread.

## 2026-08-25 — Evidence: the sources behind an Autopilot answer

An answer that lists a component's environment variables is unverifiable in prose: the reader
cannot tell a file the agent read from a fact it recalled. Every assistant turn now carries an
**Evidence** disclosure listing the tool calls behind it — the tool, its arguments, and for a
repo read the repo, ref and path, linked to that file at that ref on GitHub. A turn that used no
tools says so, which is the most useful thing it can report.

- **Metadata only, never a result payload.** Result text is read for the provenance header
  repo-mcp-server emits (`# <repo> @ <ref>`, `# <repo>/<path> — lines X-Y of Z`), a match count
  and an error flag, then dropped. The agent's cluster RBAC is wider than the user's, and
  retrieving the content is the user's own job — which is what makes this verification rather
  than a second telling.
- **Delegated turns too.** A specialist's own tool calls are not on the A2A stream: the agent-tool
  response carries `subagent_session_id`, and its calls live in that kagent session, read on
  expand from `GET <sessions>/<id>/tasks` (a specialist session outlives one delegation, so the
  task is matched by its request text, not by being the newest).
- The session-trace URL is **derived from `AUTOPILOT_API_BASE_URL`**, so there is no second
  setting: `<gateway>/api/a2a/<ns>/autopilot` → `<gateway>/api/sessions`, and `/autopilot` →
  `/autopilot/sessions`, a new nginx location alongside the A2A one. Through the gateway the read
  needs `sessionTrace` on `agentgateway-policies` (on by default, `GET` only); with it off the
  panel reports the specialist's activity as unreadable and shows everything else unchanged.

One known gap, recorded in [evidence-org-guess](../ui/docs/evidence-org-guess.md): no tool reports
the GitHub **org**, so a repo link derives it from the repository name. A wrong guess costs that
row its link and nothing else, and two lines in repo-mcp-server would remove the guess.

The transport also stopped dropping tool frames: it looked for a `functionCall` part, a shape the
Go runtime never sends — tool calls arrive as DataParts with `adk_type`/`kagent_type` metadata,
the same shape the HITL approval path already parsed.

## 2026-08-21 — forward the portal JWT to Autopilot, and call the gateway directly

The Autopilot rail POSTed its A2A turns with no `Authorization` header. That was fine while
kagent's A2A endpoint was open, and became a hard failure the moment `features.agentGateway`
put the kagent controller in `trusted-proxy` mode: it takes the caller from `jwt.sub` and
`401`s a tokenless request (verified in-cluster — tokenless is `401` through both `kagent-ui`
and the controller, `403` through the gateway).

- **The transport now carries the Bearer** (`a2aAuthHeader()`), re-read per attempt so a
  `tasks/resubscribe` after a long turn does not replay a stale token. `401`/`403` get their
  own messages instead of a bare status code.
- **The reachability probe carries it too**, and now treats `401`/`403` as unreachable — the
  toggle grays out for a user the gateway's RBAC denies, instead of being a dead click.
- **New `agentgateway.enabled`** (default `false`, injected by the installer from
  `features.agentGateway`, same shape as every agent chart's flag). It turns the gateway's
  origin — supplied by the installer's exposure model, like `SNOWPLOW_API_BASE_URL` — into
  `<origin>/api/a2a/<ns>/autopilot`. So the browser calls the gateway **directly**, exactly like
  it already calls authn, snowplow and sse-proxy; the `/autopilot/` nginx proxy (and kagent-ui
  with it) drops out of the path. That is the load-bearing half: `trusted-proxy` *trusts*
  whatever token it is handed, so only the gateway actually validates it and applies the
  agent/tool/delegation RBAC.

Being a cross-origin call, this needs the gateway to answer CORS: a browser sends an
unauthenticated `OPTIONS` preflight first, which the gateway's authorization policy `403`s.
`agentgateway-policies` gained a `cors` block for it, enabled by the same installer switch —
without it the rail cannot start. An intermediate design proxied `/agent-gateway/` through
nginx to keep the call same-origin; it was dropped once CORS on the gateway was confirmed to
short-circuit the preflight only (a real request with no/bad token is still `403`/`401`).

## 2026-08-07 — adopted the Krateo Documentation Standard

This bundle: root `docs/` + `examples/` + thin README; the pre-existing internals corpus
moved code-adjacent to `ui/docs/` and was re-derived file by file. The re-verification
caught real drift accumulated across the antd migration, the routes-as-data rework and
the monorepo fold, and rewrote it: docs still described the removed
`RoutesLoader`/`Route`/`Page`/`NavMenu`/`NavMenuItem` widgets and the `ROUTES_LOADER`
config key; kind rename-aliases that no longer exist; `DataGrid→List` where the
implemented kind is `Listy`; `Table.data`/`pageSize` instead of
`dataSource`/`pagination`; the removed Form `autocomplete`/`dependencies` feature and
`payloadKey` action prop; a release runbook that predated the monorepo (cross-repo PAT
instructions, wrong paths) and an `llms.txt` that pointed at this repo as "the chart
repo". The widgets API reference was regenerated from the current schemas (43 kinds).
The `crds` release job's `crds-subchart/` target is documented as a known seam in
[release.md](./release.md).

## 2026-08-04/05 — portal wiring hardening (1.4.x)

The nginx listen port became configurable (`FRONTEND_CONTAINER_PORT` ← chart
`service.port`, so the installer's shared exposure port reaches nginx itself); the
`/autopilot/` proxy repointed at kagent-ui :8080 with request-time DNS resolution (an
absent autopilot degrades to 502 instead of crashlooping the portal); the Autopilot
header toggle grays out (not hides) when the agent is unavailable
(`AUTOPILOT_AVAILABLE`).

## 2026-08-03 — the monorepo fold

The separate chart repo collapsed into `helm/` (`frontend` + `frontend-crds`, one
version line: image and both charts ship from one tag) and the app moved into `ui/`;
CI moved to the org's shared reusable workflows (multi-arch image build, canonical
`release-oci`). Known residue: the `crds` release job still targets the pre-fold
`crds-subchart/` path ([release.md](./release.md)).

## 2026-06 → 2026-07 — antd fidelity + routes-as-data + the copilot surface

The executed [antd-fidelity migration](../ui/docs/antd-migration-plan.md) (hard-break:
alias/legacy-prop purge, FlowChart on `@ant-design/graphs`, antd 6, dark mode) with the
`DataGrid→Listy` rename (Kubernetes reserves the `List` kind); the structural widgets
were removed in favor of routes-as-data on the sidebar `Menu` + the persistent Shell
layout route; the Autopilot rail, command palette, notifications rework, per-widget SSE
live refresh, provenance and the preview sandbox landed on this line.
