import type { UseQueryResult } from '@tanstack/react-query'
import { useQuery } from '@tanstack/react-query'
import type React from 'react'
import { createContext, useContext } from 'react'

import { fetchSavedBrand, type SavedBrand } from './brandJson'
/**
 * The Agentiko runtime config keys, by the name after their prefix.
 *
 * Each one is published in config.json under two names: `AGENTIKO_<KEY>`, the current one, and
 * `AUTOPILOT_<KEY>`, the name from before the product was renamed. Read them ONLY through
 * `agentikoConfig(api, '<KEY>')` (context/agentikoConfig.ts), which returns the `AGENTIKO_` value
 * when that one is present and the `AUTOPILOT_` value otherwise, so the fallback lives in one place.
 * A test (agentikoConfig.reads.test.ts) fails on a read of either name outside that resolver.
 */
export interface AgentikoConfigValues {
  /** Base URL of the Krateo Agentiko (kagent) A2A endpoint. Optional: when
   * absent Agentiko is not licensed here, and the header toggle and every `intent: agentiko`
   * button render LOCKED (a lock, opening the rail on the licence panel) so the capability
   * stays discoverable. They do not disappear. */
  API_BASE_URL?: string
  /** Installer availability flag for Agentiko. When set to the string "false" (the installer
   * sets it when agents are not deployed/licensed, features.coreAgents=false) the header toggle
   * still RENDERS — so the capability is discoverable — but is grayed-out and non-clickable.
   * Any other value (absent/"true") leaves clickability to the runtime reachability probe. */
  AVAILABLE?: string
  /** Agentiko builder publish DESTINATIONS — the `owner/repo` slug each authoring builder
   * publishes against. Config-driven so an org/repo rename is an install-values change, never a
   * frontend rebuild — the `braghettos`→`krateo-platformops` (+ `krateo-oas`→`oas`) migration is
   * exactly why these exist. There is NO hardcoded fallback repo (#163): absent/empty/malformed →
   * an EMPTY prefill and the human supplies the destination (or the publish is denied). All three
   * supply the OWNER while the repo is per-artifact — each blueprint, RestDefinition and page set
   * gets its own repo, since a page set became its own chart (#277). Consumed as the publish-form
   * prefill — the human confirms every destination. For a page or a blueprint the repository
   * prefill is always the artifact's own name, so only the OWNER of a model-emitted destination
   * still wins; the repo segment here is a fallback nothing reaches while a draft is held. */
  KOG_BUILDER_REPO?: string
  PAGE_BUILDER_REPO?: string
  BLUEPRINT_BUILDER_REPO?: string
  /** Template repos a NEW page-set / blueprint repository is seeded from, as `owner/repo` slugs.
   *
   * `builder-publish` creates the destination repo and auto-inits it, so without one a composed
   * chart lands in a bare repo: a valid chart with no release workflow, and therefore no way to
   * release itself. Setting one makes the claim render a git-provider `Repo` (`fromRepo` →
   * `toRepo`) that copies the template in first, onto the builder branch so it is reviewed with
   * the chart. It is cloned from AGENTIKO_GIT_HOST, so a self-hosted SCM needs a mirror of it at
   * the same slug, or both keys empty. The template must be chart-free — git-provider
   * copies every file, and `.krateoignore` only stops rendering — which is why both default to
   * `krateo-blueprints/builder-scaffold`: a release workflow, `.helmignore`, `.gitignore`, a
   * README, and nothing a composed chart could collide with. The CompositionDefinition is NOT
   * the template's: the publish writes one for the chart it commits.
   *
   * A seeded repository is one chart's, so with a template configured the publish refuses a
   * repository named anything but the chart (seededRepoProblem).
   *
   * Config-driven and with NO hardcoded fallback, for the same reason as the destinations above.
   * Absent/empty/malformed → no seeding. */
  PAGE_BUILDER_TEMPLATE?: string
  BLUEPRINT_BUILDER_TEMPLATE?: string
  /** The Controller Builder's seed (T8, frontend#412) — builder-scaffold, like the other two. */
  KOG_BUILDER_TEMPLATE?: string
  /* SCM-agnostic publishing (git-provider LocalResource path). The builder publish targets are
   * install config; these two say WHICH SCM flavour + host so the frontend builds the right
   * change-request deep link + citation URLs (the write itself is scm-blind, done by git-provider).
   * Absent → github / github.com, so existing installs are unchanged. */
  GIT_SCM?: string
  GIT_HOST?: string
  /** Operator kill-switch for Agentiko SPEAK-BACK — reading an answer aloud when the
   * question was asked by voice (voice spec FR 46/76). `"off"` removes the feature and its
   * rail-header control entirely; any other value (absent/`"on"`) leaves it to the per-user
   * preference, which defaults on. Independent of the capture half: speak-back needs no
   * microphone, no HTTPS and no transcription URL — only a local (on-device) voice. */
  VOICE_SPEAK_BACK?: string
  /** Where dictated audio is POSTed — a full absolute URL to an OpenAI-shaped
   * `/chat/completions` on the agent gateway (the dedicated `/stt/v1` route when the
   * platform ships it, `<gateway>/llm/v1/chat/completions` otherwise). ITS PRESENCE IS
   * THE ON/OFF SWITCH (voice spec FR 4): absent or empty, the microphone control does
   * not render and the builder's DOM is unchanged. Nothing is hard-coded — no default
   * path, no derived origin — because the route is still with the platform team.
   * Dictation ALSO requires `isSecureContext`, so this key alone does not enable it. */
  VOICE_TRANSCRIBE_URL?: string
  /** The model that transcribes. Must be one the gateway routes to a backend that
   * accepts an inline audio `file` part; defaults to `gemini-3.8-flash`. */
  VOICE_MODEL?: string
  /** Where an answer is sent to be SPOKEN — a full absolute URL to a Google Cloud
   * Text-to-Speech `text:synthesize` on the agent gateway (`<portal-origin>/tts/v1/text:synthesize`
   * on the platform TLS listener). ITS PRESENCE IS THE ON/OFF SWITCH, the same way
   * `AGENTIKO_VOICE_TRANSCRIBE_URL` gates dictation: absent or empty, speak-back keeps
   * using the browser's `speechSynthesis` pinned to on-device voices, byte for byte as
   * before this key existed. The browser carries only ITS OWN portal bearer — the gateway
   * route is Strict-JWT gated and holds the GCP credential, so no Google credential ever
   * reaches the page. Independent of `AGENTIKO_VOICE_SPEAK_BACK`, which stays the
   * operator kill-switch and still wins over this. */
  VOICE_TTS_URL?: string
  /** Gemini-TTS model. Absent = the Chirp/standard request shape, unchanged. Naming one
   *  switches to the generative tier and enables `AGENTIKO_VOICE_STYLE_PROMPT`.
   *
   *  CLOUD TTS NAMES ARE NOT GEMINI API NAMES — this is a trap worth stating, because the
   *  obvious cross-check gives the wrong answer. This value goes to Cloud TTS
   *  `text:synthesize`, whose Gemini models are `gemini-3.1-flash-tts-preview` (newest),
   *  `gemini-2.5-flash-tts`, `gemini-2.5-flash-lite-preview-tts`, `gemini-2.5-pro-tts`. The
   *  Gemini API's own list spells the 2.5 one `gemini-2.5-flash-preview-tts`, so reading THAT
   *  list makes the value here look like a typo and invites a "fix" that would break a working
   *  install. Check the Cloud TTS docs, not the Gemini API docs.
   *
   *  `gemini-3.1-flash-tts-preview` is the current choice for a new install. */
  VOICE_TTS_MODEL?: string
  /** Gemini-TTS styling instruction, sent as `input.prompt`. This is the field that can ask
   *  for one language's prose with another language's pronunciation for the jargon inside
   *  it — which no single locale-pinned voice can do. Read only when a model is named. */
  VOICE_STYLE_PROMPT?: string
  /** The Cloud TTS voice that reads answers, e.g. `en-US-Chirp3-HD-Achernar` (the
   * in-code default). Only consulted when `AGENTIKO_VOICE_TTS_URL` is set. The NAME
   * carries the language — a voice serves one — so an install that wants answers read in
   * another language names a voice for it here rather than relying on the browser's
   * `navigator.language`. */
  VOICE_NAME?: string
  /** An install-chosen label for the rail header, e.g. "Staging", "Preview", "Training" or
   * "Scripted demo": shown as a tag beside the "Agentiko" title. While it is set, the header's
   * live/streaming pill is hidden, so a labelled rail does not also claim to be live. Absent, empty
   * or blank, the rail renders exactly as it did before this key existed. */
  RAIL_BADGE?: string
}

/** The current names, `AGENTIKO_<KEY>`. Present, they win. */
export type AgentikoApiConfig = { [K in keyof AgentikoConfigValues as `AGENTIKO_${K}`]: AgentikoConfigValues[K] }

/**
 * @deprecated The pre-rename names, `AUTOPILOT_<KEY>`. Still read as the fallback for a key whose
 * `AGENTIKO_` name is absent, because every deployed cluster sets only these today.
 *
 * Remove this type, and the fallback in agentikoConfig.ts, once every cluster (the demo cluster, demo, and one other)
 * runs an installer that sets the `AGENTIKO_` names.
 */
export type AutopilotApiConfig = { [K in keyof AgentikoConfigValues as `AUTOPILOT_${K}`]: AgentikoConfigValues[K] }

export interface Config {
  /** The brand an administrator saved in Settings (`/config/brand.json`, see brandJson.ts). Its keys are also merged into `login`
   * below; it is kept here too so a surface can tell a SAVED logo from the installation's preset: the menu draws only a saved one. */
  brand?: SavedBrand
  api: {
    AUTHN_API_BASE_URL: string
    SNOWPLOW_API_BASE_URL: string
    EVENTS_API_BASE_URL: string
    EVENTS_PUSH_API_BASE_URL: string
    INIT: string
    /** The navigation Menu's `/call` endpoint. When set, the shell reads it at mount, in parallel with
     * INIT, and registers the routes from it before the sidebar renders (components/Shell/NavRoutesPrefetch).
     * Unset: the Menu stays the only route source, as before. */
    NAV?: string
    /** The `/call` endpoint of the portal's `user-locale` RESTAction: the person's own language (a key of
     * their per-person ConfigMap) and the Platform's default. The shell reads it as the person at sign-in,
     * and its first paint waits for the answer (i18n/LocaleBoot). Unset: no read, English, and the switcher
     * in the account menu is disabled. A failed read falls back the same way, logged. */
    USER_LOCALE?: string
    /** The `/call` path of the platform's gated-actions list (ConfigMap `krateo-system/krateo-gated-actions`, key
     * `actions.json`): the writes that need a stronger sign-in than the session has. The portal reads it as the
     * person and, before sending a write that matches an entry, asks them to verify (src/stepup). Unset: the
     * default path. `""`: nothing is read and nothing is gated by the portal. */
    STEP_UP_GATED_ACTIONS?: string
    /** The `/call` endpoint of the portal's `tenant-trial` RESTAction, the one source of the tenant's LLM credit
     * (the dashboard's trial card reads it too): while the credit is suspended its `.status.credit` says why and
     * until when, and the Agentiko rail shows it above the chat input and holds Send (components/Agentiko/llmCredit).
     * Read when the rail opens and after a failed turn. Unset: no read, the rail never says anything about credit. */
    TENANT_CREDIT?: string
    /** The `/call` endpoint of the portal's `agentiko-licence-access` RESTAction: a SelfSubjectAccessReview as the person
     * for patching the frontend's config ConfigMap, where `AGENTIKO_AVAILABLE` (the licence switch) lives. The locked
     * rail shows "Activate licence" unless its `.status` says, definitely, that the person may not (`evaluated: true`,
     * `allowed: false`); it is read when the locked rail opens. Unset, or a failed read: shown, since a check that cannot
     * be made must not hide a working action. */
    LICENCE_ACCESS?: string
    TERMINAL_SOCKET_URL: string
    /** Kill-switch for snowplow's per-widget live-refresh SSE (`/refreshes`), which makes
     * widgets push-update when their backing cluster object changes (see hooks/refreshSse.ts).
     * **ON by default** (verified delivering on snowplow ≥1.5.13; older snowplow degrades to a
     * harmless idle stream). Set to `false` to opt an install OUT (widgets refetch as before). */
    WIDGET_LIVE_REFRESH_ENABLED?: boolean
    /** Capability flag — authored by the frontend chart from the bundled snowplow version, NOT an
     * operator knob. Typed `string | boolean` (#28): the installer/chart plumbing (chart-inspector)
     * can only emit STRINGS, so config.json carries `""` (hold-off) or `"true"` (flip); `boolean` is
     * kept for forward-compat. Consumed purely by JS truthiness in buildExtrasParam
     * (`!config.api.SNOWPLOW_IDENTITY_INJECTION`): when TRUTHY (`"true"`/`true`) snowplow injects the
     * authenticated identity (`displayName`/`username`) into the resolve input server-side, so the
     * browser STOPS volunteering them in `?extras=` — restoring per-widget L1 cache sharing for
     * identity-independent widgets. When falsy (`""`/absent/`false`) the frontend keeps the LEGACY
     * behavior (sends identity extras), byte-identical to before the flag existed, so a new frontend
     * against an old snowplow is safe. NB `"false"` is a non-empty string and thus TRUTHY (⇒ inject-OFF,
     * NOT legacy) — the rollout only ever uses `""` and `"true"`. The flag + its legacy branch are
     * removed once the fleet converges. See snowplow docs/definitive-cache-identity-architecture-2026-07-07.md §4.1. */
    SNOWPLOW_IDENTITY_INJECTION?: string | boolean
    /** W0-3 provenance flag. When `true`, every gated portal write (human OR agent origin)
     * fire-and-forgets ONE immutable AuditRecord CR (audit.krateo.io/v1alpha1, namespaced —
     * the CRD ships separately in the portal chart) after the write resolves. STRICTLY
     * best-effort: a missing CRD (404), RBAC (403), or network failure is swallowed and
     * never blocks/fails the primary write (see hooks/provenance.ts). **ON by default** (the
     * audit + remediation-outcome loop depends on it); set explicit `false`/`"false"` to opt out
     * — absent/empty resolves ON. Safe on a CRD-less cluster because emission is best-effort. */
    PROVENANCE_ENABLED?: boolean | string
    /** Base URL of the Wave-4 helm-render dry-run service (`POST {chart, values}` to
     * `${RENDER_API_BASE_URL}/render` → rendered manifests, NO cluster write). Optional
     * — the service is not deployed everywhere yet: when absent/empty the Agentiko
     * `previewBlueprint` verb degrades to a graceful "preview unavailable" chip and
     * issues ZERO network calls (see components/Agentiko/previewHandlers.ts). */
    RENDER_API_BASE_URL?: string
    /** Namespace of the QUARANTINED preview sandbox (portal-builder Addendum A.2 —
     * previewPage v2). When set, the Agentiko `previewPage` verb APPLIES the draft
     * widget CRs into EXACTLY this namespace (through the gated set fabric, under the
     * user's identity, agent-audited) and the preview drawer renders the ROOT draft's
     * REAL served `widgetEndpoint` — the deployed snowplow compiles the drafts like any
     * production page (zero snowplow changes). When absent the verb keeps its v1
     * ZERO-NETWORK source-preview behavior EXACTLY, and the applyResourceSet guard's
     * widgets/restactions sandbox carve-out stays fully closed (total deny). The
     * namespace itself (author RBAC) is chart-provisioned infrastructure (CHART-SBX) — the
     * frontend never creates it.
     *
     * NO QUOTA AND NO JANITOR, by decision (frontend#364). This used to read "quota + author RBAC
     * + TTL janitor", and none of the three was ever true together: the quota existed until THIS
     * chart deleted it in 1.6.73 as part of the draft-render path, and the TTL janitor never
     * existed at all. So nothing bounds the sandbox and nothing reclaims it on a timer — each
     * preview removes what it wrote, and a session that dies without teardown leaves its drafts
     * until the next preview sweeps them. Objects 27 days old have been observed surviving. */
    PREVIEW_SANDBOX_NAMESPACE?: string
    /** The namespace the Builder CRs live in (ADR 0001): the frontend lists them there as the
     * signed-in person (builders/clusterBuilders.ts). Empty/absent → no builder opens, and the
     * builder routes say why — there is no bundled fallback and no guessed namespace. */
    BUILDERS_NAMESPACE?: string
    /** The namespace of the blueprint pages (the blueprints-page chart's `namespace`), where the
     * `upgrade-impact` RESTAction lives. Absent → `krateo-blueprints`, that chart's default. */
    BLUEPRINTS_NAMESPACE?: string
    /** OTLP/HTTP traces endpoint of the OpenTelemetry collector. Optional and
     * default-OFF: when absent the browser starts NO trace provider and injects
     * no W3C `traceparent` header (byte-identical default runtime path). When
     * set, the browser starts spans and propagates traceparent on the configured
     * authn/snowplow/events backend origins so browser→backend spans link
     * end-to-end. The collector's OTLP/HTTP receiver must CORS-allow the portal
     * origin, and authn/snowplow must allow the `traceparent` request header. */
    /**
     * Current name for the traces endpoint; takes precedence over OTEL_COLLECTOR_URL below.
     * Under X5 this points at snowplow's `/telemetry/v1/traces`, which authenticates with the
     * session's own bearer, validates size/rate, allowlists the five span names, and forwards to
     * the in-cluster collector — so there is no browser-reachable collector route and no separate
     * credential. Still default-OFF: absent, no provider starts and no traceparent is injected.
     */
    OTEL_TRACES_ENDPOINT?: string
    OTEL_COLLECTOR_URL?: string
    /** The same-origin path prefixes a page may POST JSON to with no credential (the transports'
     * `post`, transport/allowlistedPost.ts: a Form's `fieldChecks` and `submitPost`), e.g.
     * `/request-access/api/v1/`. A comma-separated string, because the installer's config plumbing
     * emits strings; an array is accepted too. Prefix match, segment-aware. These are NOT snowplow
     * /call writes, but a plain POST to a service the install fronts on its own origin; the same
     * list holds on a public page and inside the signed-in shell. Absent or empty: no page can
     * POST anywhere this way. */
    PUBLIC_POST_PATHS?: string | string[]
    /** The services a `service` action (actions.service[]) may change WITH the person's token, by the name the
     * action gives. A JSON object, or a string holding it (the installer's config plumbing emits strings):
     * `{"<service>": {"prefix": "/groups/api/v1", "audience": "…", "acr": "…", "maxAgeSeconds": 300}}`. `prefix` is
     * the one same-origin path prefix every request of the service goes under (transport/serviceCall.ts); `audience`
     * makes the action exchange the session's token for one made for it; `acr` and `maxAgeSeconds` ask for the
     * second factor. Separate from PUBLIC_POST_PATHS, whose requests carry no token. No default: absent or empty,
     * every service action is drawn disabled. */
    SERVICE_ACTIONS?: string | Record<string, { prefix: string; audience?: string; acr?: string; maxAgeSeconds?: number }>
  } & AgentikoApiConfig & AutopilotApiConfig
  params: {
    FRONTEND_NAMESPACE: string
    DELAY_SAVE_NOTIFICATION: string
    /** The namespace a short public address (`/public/<slug>`) reads `flexes/page-<slug>` from
     * (public/PublicPage.tsx). The chart renders it from its `publicNamespace` value, by
     * convention `krateo-public`: an isolated namespace whose only grants are the public
     * identity's. Optional because a chart older than this key does not render it; absent or
     * empty, a short address opens nothing (and never falls back to FRONTEND_NAMESPACE). */
    PUBLIC_NAMESPACE?: string
  }
  /** Optional plain-text notice above the Agentiko chat's message box, one text per language. Rendered by the frontend chart from its
   * `agentikoNotice` value, with only the languages that are set; absent, nothing is drawn. Part of config.json, so served before sign-in. */
  agentikoNotice?: { en?: string; it?: string }
  /** Optional login-screen branding. Fetched pre-auth (before any backend
   * identity), so it lives in the static config (ConfigMap-mountable per install)
   * rather than a snowplow widget. The logo falls back to the bundled one; every other key is
   * absent by default and its element is not drawn. The frontend chart renders it from its `login`
   * value (helm/frontend/values.yaml), with only the keys that are set. */
  login?: {
    /** Branding logo for the login panel. A URL (absolute, or a path the
     * frontend serves). Should be a light/white mark — it sits on the brand
     * gradient. Falls back to the bundled Krateo logo when absent. */
    logoUrl?: string
    /** Accessible alt text for the logo. Falls back to 'Krateo | PlatformOps'. */
    logoAlt?: string
    /** The installation's own name, set only by the saved brand: with an own logo the sign-in page says "to <name>" in place of the
     * product name; without one it is the installation line, as `installationName`. Plain text, at most 40 characters. */
    name?: string
    /** A small square mark: the collapsed menu's, and the browser tab's icon. Set only by the saved brand
     * (`brand`, below); absent, the collapsed menu shows the installation's first letter. */
    symbolUrl?: string
    /** This installation's name, shown under the heading: "to Krateo PlatformOps · <name>", in
     * mono like any other identifier. Absent, the line reads "to Krateo PlatformOps". */
    installationName?: string
    /** Optional marketing copy. None by default. When an install sets any of the three, they are
     * shown together as ONE short paragraph under the heading — the highlights joined with " · ". */
    headline?: string
    subtitle?: string
    highlights?: string[]
    /** Optional "Request an account" link target (e.g. an internal access-request
     * form or mailto). Krateo has no self-signup, so the link only renders when an
     * install sets this — no dead link by default. */
    requestAccountUrl?: string
  }
}

interface ConfigContextType {
  config: Config | undefined
  isLoading: boolean
  refetch: UseQueryResult<Config, Error>['refetch']
}

/**
 * Exported so a surface can read the config WITHOUT the throwing hook.
 *
 * `useConfigContext` throws when no provider is above it, which is right for a component that
 * cannot work without config. A route that merely degrades — the portal builder loses its
 * widget-picker list and says so — must not take the whole page down instead, and must stay
 * mountable bare in tests, which is a property those tests deliberately assert.
 */
export const ConfigContext = createContext<ConfigContextType | null>(null)

export async function fetchConfig(): Promise<Config> {
  let configPath = '/config/config.json'

  const configName = import.meta.env.VITE_CONFIG_NAME
  if (import.meta.env.DEV && configName) {
    configPath = `/config/config.${configName}.json`
  }

  const configFile = await fetch(configPath, { cache: 'no-store' })

  if (!configFile.ok) {
    throw new Error(`Failed to fetch config: ${configFile.statusText}`)
  }

  const configJson = (await configFile.json()) as Config

  // The saved brand wins over the preset, key by key; absent or unreadable, config.json stands as it came.
  const brand = await fetchSavedBrand()
  return brand ? { ...configJson, brand, login: { ...configJson.login, ...brand } } : configJson
}

export const ConfigProvider = ({ children }: { children: React.ReactNode }) => {
  const { data: config, isLoading, refetch } = useQuery({
    queryFn: fetchConfig,
    queryKey: ['config', import.meta.env.VITE_CONFIG_NAME || 'default'] as const,
    refetchOnMount: true,
    refetchOnReconnect: true,
    staleTime: 0,
  })

  return (
    <ConfigContext.Provider value={{ config, isLoading, refetch }}>
      {children}
    </ConfigContext.Provider>
  )
}

export const useConfigContext = () => {
  const context = useContext(ConfigContext)

  if (!context) {
    throw new Error('useConfigContext must be used within ConfigProvider')
  }

  return context
}
