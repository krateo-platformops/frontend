/**
 * Krateo Agentiko — frontend integration types.
 *
 * Phase 1 (read-only Q&A MVP). The GOVERNING INVARIANT for the whole feature:
 * Agentiko never mutates directly — it acts ONLY by operating the real Krateo
 * frontend (navigate-then-drive the actual Form/Button/row-action via the existing
 * dispatcher). The portal's UI controls ARE the entire action surface. These types
 * model the read-only side (transcript + context grounding + transport) plus the
 * forward-declared action/proposal shapes the bridge will use in Phase 2/3, so the
 * transcript and frame handler are ready without a later type churn.
 */

import type { ApprovalDecision, ApprovalPause } from './approval'
import type { UnbackedClaim } from './claimCheck'
import type { ComposeRefusalNote } from './composeRequest'

/** Who authored a transcript message. */
export type AgentikoRole = 'user' | 'assistant'

/**
 * How the user ASKED a turn (voice spec FR 67). `voice` means the chat composer draft was
 * composed purely of dictated segments with no manual typing mixed in — see
 * composerDraftStore.ts for why that provenance is modelled explicitly rather than
 * inferred. It is the sole trigger for speaking the answer back.
 */
export type TurnModality = 'voice' | 'text'

/**
 * A single transcript message. `streaming` marks an assistant bubble still being
 * filled by the A2A stream. `actions`/`intent`/`confirm` are Phase-2/3 surfaces
 * (read-only action chips, "about to:" preview, HITL confirm) — optional here so
 * the transcript renderer is forward-compatible.
 */
export interface AgentikoMessage {
  id: string
  role: AgentikoRole
  text: string
  streaming?: boolean
  /** Set on the status message of a publish: which publish it is, so the rail lists its stages from the objects. */
  publishClaim?: { namespace: string; publishName: string }
  /** Auto-applied read-only action chips (Phase 2). */
  actions?: AgentikoActionChip[]
  /** Context-derived quick-prompts surfaced under an assistant turn (Phase 2). */
  suggestions?: string[]
  /** The turn's source trace. Empty array = the turn used no tools. */
  evidence?: EvidenceEntry[]
  /**
   * When the stream last delivered answer text (epoch ms). The run timeline's stall check reads
   * this alongside each step's `startedAt`/`endedAt`: a turn that is writing its answer is not
   * silent, even though no tool frame has arrived for a while.
   */
  lastEventAt?: number
  /**
   * When this turn paused on a kagent HITL approval (epoch ms). It is how the run timeline knows
   * WHICH turn the pending approval belongs to, so the approval renders as a step of that turn at
   * the moment it happened rather than after whatever was said since.
   */
  approvalAt?: number
  /**
   * How the user asked the turn this message belongs to (voice spec FR 67). Stamped on the
   * assistant bubble at Send so the transcript RECORDS which turns were asked by voice —
   * through a remount, a thread switch and a page reload.
   *
   * It is a record, NOT the value speak-back reads. The live decision travels down the
   * provider's per-turn frame closure (`send` → `applyFrame` → `finalize`), so it cannot be
   * clobbered by a turn that starts while this one's finalize is suspended. Absent on
   * messages predating the feature, which read as `text`: never speaking is the safe default.
   */
  modality?: TurnModality
  /**
   * What the reply SAID it did that the turn did not do (claimCheck.ts) — a preview, publish or
   * apply stated as done with no successful action behind it. The rail renders a notice under the
   * text; the text itself is never altered. Absent = nothing to flag.
   */
  claims?: UnbackedClaim[]
  /**
   * The turn ended without an answer (the request failed, or the stream broke off): what the person is told, and whether some of the
   * answer had already arrived (`brokeOff`). The text so far is kept as it was; the rail shows the sentence under it with "Try again".
   */
  failure?: { brokeOff: boolean; details?: string; message: string; noRetry?: boolean; status?: number }
  /** The person pressed Retry on the claim notice — the hidden re-ask was sent once. */
  claimRetried?: boolean
  createdAt: number
}

export type EvidenceKind = 'repo' | 'cluster' | 'graph' | 'delegation' | 'tool'

/** One tool call, as metadata only — never tool output (see evidence.ts). */
export interface EvidenceEntry {
  /** The function-call id, which the result frame is merged on. */
  id: string
  tool: string
  kind: EvidenceKind
  args?: Record<string, unknown>
  source?: EvidenceSource
  url?: string
  /** Delegation only: the specialist, the session its own calls are in, and the request text
   * that identifies its task there. */
  agent?: string
  sessionId?: string
  request?: string
  note?: string
  failed?: boolean
  /** Why a failed call failed: the first line of its error output, redacted and clamped. Only
   *  set when `failed`; a successful result's payload is still never kept. */
  reason?: string
  /** When the call frame / the result frame reached the browser (epoch ms). Frame arrival is the
   *  only clock the frontend has; a row folded from stored history has neither. */
  startedAt?: number
  endedAt?: number
  /**
   * The result frame arrived. Absent means the call is STILL IN FLIGHT — which is the whole
   * distinction the live activity view is built on, and one `failed` cannot carry: a call that has
   * not come back and a call that came back fine are both `failed: undefined`.
   *
   * Optional because a message restored from history predates it; such an entry reads as
   * unfinished, which is harmless in a transcript nothing is streaming.
   */
  done?: boolean
}

export interface EvidenceSource {
  org?: string
  repo: string
  path?: string
  ref?: string
  lines?: string
}

/** A read-only action chip rendered after it was auto-applied (component 7). */
export interface AgentikoActionChip {
  /** The executed verb (navigate / openDrawer / openModal / setExtras). */
  verb: string
  /** Human-readable target (e.g. "alb-ingress-prod · 1 / 3 resources Ready"). */
  label: string
  /** Marks the chip as non-mutating / auto-applied. Always true for Phase 2. */
  readOnly: boolean
  /** Optional external link — renders the label as an anchor (e.g. the "Open change request"
   *  deep link after an SCM-agnostic publish, which the human opens in their own SCM). */
  url?: string
  /**
   * The preview ran but its subject did not survive it — a blueprint whose `helm template` failed.
   *
   * Structural rather than inferred from the label, because the host uses it to decide whether to
   * ARM THE PUBLISH GATE, and a gate keyed on prose is a gate that opens when someone rewords a
   * chip. Absent means "nothing went wrong", so every existing chip keeps its meaning.
   */
  previewFailed?: boolean
  /**
   * previewBlueprint: true when an inline draft ACTUALLY rendered. Arming requires it — the absence
   * of a failure is not a render (an unconfigured render service returns neither).
   * previewPage: true when the drafts were applied to the sandbox and the live render opened — the
   * one preview whose rendered DATA the provider then checks (previewRender.ts).
   */
  rendered?: boolean
  /**
   * applyResourceSet only: the set was dispatched and an op did NOT land — the apiserver's refusal
   * (or the transport error), in words. Structural for the same reason as `previewFailed`: a
   * person's Publish reads it to decide whether to say "published".
   */
  failure?: string
  /**
   * The portal declined the verb and nothing ran — set by both refusal helpers (`refused` in
   * actionBridge.ts, `refuse` in controllerVerbs.ts). Structural so the rail can draw a refusal
   * instead of the applied check without reading the label's prose.
   */
  refused?: boolean
  /** Why it was declined, from the same helpers (the parenthesis of the sentence, without its full stop). */
  reason?: string
  /** A navigate the one-action rule kept out: the route the rail offers as a one-click link. */
  navigateTo?: string
  /** That route's human title, when the portal knows it (else the link names the path). */
  pageTitle?: string
  /** The verb arrived but was not run (with `refused`, for the rail's icon) — the claim check counts it once, as dropped. */
  dropped?: boolean
}

// ────────────────────────────────────────────────────────────────────────────
// Context grounding (component 2) — what Agentiko is allowed to SEE.
// Built by the collector, scrubbed by the redactor (LAST), fenced as data.
// ────────────────────────────────────────────────────────────────────────────

/**
 * One on-screen widget, reconstructed from the live `['widgets', endpoint, extras]`
 * react-query cache — NOT model memory. Carries id/kind/title and a compact,
 * redaction-safe `summary`; never the raw resourceRef payload (the redactor drops
 * payloads entirely).
 */
export interface WidgetInventoryEntry {
  endpoint: string
  kind?: string
  name?: string
  title?: string
  /** A short, kind-aware summary (e.g. "Table · 248 rows"). */
  summary?: string
  /** For a single-value widget (Statistic / Alert / Paragraph / Descriptions …): its resolved
   * content (e.g. "27", "VPC failed — no matches for kind…"), so the agent reads the NUMBER /
   * text on screen instead of inventing one. */
  value?: string
  /** True while this widget's query is still fetching with no data yet — so the agent can defer
   * ("the list is still loading") instead of reading an empty/stale snapshot as truth. */
  loading?: boolean
  /** True when react-query considers this widget's data stale (snowplow L1 may be mid-revalidate);
   * a hint that the on-screen value may lag the cluster. */
  stale?: boolean
  /**
   * The widget's LIVE react-query load state — the actual on-screen render status,
   * read from the query cache (NOT model memory): `loading` (still fetching, showing
   * a skeleton), `error` (the fetch failed / red-cross state), or `ready` (rendered).
   * This is the grounded signal for "why isn't this showing?" questions. (Complements the
   * boolean `loading`/`stale` above: `loadState` also distinguishes the ERRORED render.)
   */
  loadState?: 'loading' | 'error' | 'ready'
  /** When `loadState` is `error`: the server's own words for the failure (a RESTAction that failed
   * to resolve, a 403, a missing child), so "why is this red" is answered from the screen. */
  error?: string
  /**
   * True when this widget carries an unusually large row count (a client-render-scale
   * hazard: a big non-virtualized list/table can wedge the browser tab while it paints).
   * Grounds the RIGHT answer for a sluggish/blank page instead of guessing a cause.
   */
  large?: boolean
  /** For a Form widget: its top-level field names, so Agentiko can prefill them. */
  fields?: string[]
  /** For a list/table widget: a sample of the visible row labels (e.g. installed blueprint
   * names), so Agentiko can CHECK what is on screen — not just how many rows there are.
   * Capped + label-only (no payloads); the redactor still scrubs anything sensitive. */
  items?: string[]
  /** For an action-bearing widget (e.g. Button): the runnable actions on it, so
   * Agentiko can drive the REAL control (gated). `verb` GET = read-only. */
  actions?: { id: string; label?: string; verb: string }[]
  /**
   * The resolved cluster-object identity the widget renders, parsed from its
   * `status.resourcesRefs` path (the /apis/<group>/<version>/… URL snowplow targets):
   * the GVR plus name/namespace for the primary GET, and uid when the widget shows a
   * single object. This is the day-2 grounding hook — Agentiko needs the GVR to
   * reason about "why is THIS composition failing" or propose a targeted patch against
   * the actual object instead of a title. NON-SENSITIVE identity (no payload/token):
   * it passes through the redactor UNCHANGED. Absent for widgets with no resolved ref
   * (a static Paragraph, a purely-navigate Button), so the model is told nothing rather
   * than a fabricated GVR.
   */
  resource?: {
    group: string
    version: string
    resource: string
    namespace?: string
    name?: string
    uid?: string
  }
}

/** The whoami identity surfaced to ground greetings (no token, ever). */
export interface AgentikoIdentity {
  username?: string
  displayName?: string
}

/**
 * The page-context envelope. Serialized inside a `<page_context>` fence and sent
 * with every turn (full on turn 1, delta thereafter). Every field is observed
 * screen state, never an instruction.
 */
export interface PageContextEnvelope {
  /** Current route pathname. */
  route: string
  /**
   * `hidden`: the person turned the rail's eye off (screenShareStore.ts). The envelope then says
   * nothing about the page: `route` is empty, `widgets` is empty, and neither is serialized. It still
   * carries what belongs to Agentiko's own work: the held draft and the preview and compose verdicts.
   */
  screen?: 'hidden'
  /** The page's URL params, which the on-screen data was resolved from (filters, view, scope); see useAgentikoContext `collectExtras`. */
  extras?: Record<string, string>
  identity?: AgentikoIdentity
  /** The live on-screen widget inventory. */
  widgets: WidgetInventoryEntry[]
  /** The LAST previewPage's validation verdicts — present ONLY while the draft set is
   * REJECTED. The model must fix these exact errors and re-emit the full corrected
   * previewPage fence (see the PREVIEW SELF-CORRECTION routing rule). */
  previewProblems?: string[]
  /**
   * What the LAST live previewPage actually RENDERED, read from the widget cache once the preview
   * settled (previewRender.ts): `problems` — a widget that failed to load (with the server's words,
   * a RESTAction resolve error among them), an empty table or chart, a chart whose rows lack the
   * field it plots — and `rendered`, what showed data (`Table pods: 148 rows`). Present from the
   * check until the next preview is applied. A page is done only when `problems` is empty.
   */
  previewRender?: { problems: string[]; rendered: string[] }
  /**
   * Compose proposals the builder REFUSED and the model has not yet corrected — with the
   * containers that would have accepted each.
   *
   * The sibling of `previewProblems`, and present for the same reason: a chip never leaves the
   * browser (the turn transmits context + text and nothing else), so without this the model's only
   * evidence that its restructure failed is a draft that did not change. Cleared as soon as any
   * compose applies, because a refusal computed against the old draft may no longer be true.
   */
  composeRefusals?: ComposeRefusalNote[]
  /** A one-line kind-aware summary of the focused surface. */
  focus?: string
  /** When this snapshot was taken (ms epoch) — lets the model reason about freshness. */
  capturedAt?: number
  /**
   * The page's overall render/load state, derived from the widget cache — the
   * grounded answer to "why isn't the page loading?". `loading`: at least one widget
   * is still fetching. `error`: at least one widget's fetch failed. `heavy`: a widget
   * on the page is rendering a very large dataset (a client-render-scale hazard that
   * can make the tab unresponsive). `ready`: everything rendered normally. When absent
   * (no widgets in cache), page state is unknown — do NOT infer a cause.
   */
  pageStatus?: 'loading' | 'error' | 'heavy' | 'ready'
  /**
   * The HELD PAGE DRAFT's structure — names, kinds and containment — when one is held.
   *
   * Not part of the widget inventory, and deliberately so: the inventory reports what the browser
   * RENDERED, and a draft under construction may never have rendered at all. `composeMove` and
   * `composeAdd` address this tree by CR name, so without it the model is naming handles it has
   * not been shown. See `draftStructure.ts`.
   */
  draft?: DraftSummary
  /**
   * The HELD CHART's files — present when the held draft is a blueprint. The page draft's sibling:
   * `chartPut` rewrites a WHOLE file, so the model must be shown the bytes it is rewriting, or it
   * overwrites the person's edits with its own older copy. See `summarizeChart`.
   */
  chart?: ChartDraftSummary
  /**
   * The HELD CONTROLLER — present when the held draft is a controller (summarizer `controller-model`,
   * frontend#429): the document's resource groups, each placed Kind's verbs, its unsettled conflicts
   * with their candidates, its identifiers and status fields, the publish lint, and whether a preview
   * stands. What the controller verbs address. See `summarizeController`.
   */
  controller?: ControllerDraftSummary
}

export interface ControllerDraftSummary {
  /** Chart.yaml's name — the controller, its repository and its CompositionDefinition. */
  name: string | null
  /** The API group every Kind is served in. */
  apiGroup: string
  /** `<group>/v1alpha1` — the version is pinned whatever the document's info.version says (servedVersion.ts). */
  servedAs?: string
  /** The vendor's own info.version, kept on Chart.yaml when it was not v1alpha1. */
  sourceSpecVersion?: string
  /** The URL every request the controller sends goes to. */
  baseUrl: string
  /**
   * `armed`: the last preview rendered the draft as it is now, so publishRestDef may publish it.
   * `needed`: it changed since (or never rendered) — previewRestDef first. `unknown`: not reported.
   */
  preview: 'armed' | 'needed' | 'unknown'
  /** The document's resource groups — what controllerPlace places — with their operations. */
  groups: { group: string; placedAs?: string; operations: string[]; more?: number }[]
  /** More groups than the budget: the rest are not listed. */
  groupsTruncated?: true
  /** Why the document cannot be read, when it cannot. */
  documentProblem?: string
  kinds: ControllerKindSummary[]
  /** The publish lint (lintHeldDraft): empty means nothing stops a publish but the preview. */
  problems?: string[]
  problemsTruncated?: true
}

export interface ControllerKindSummary {
  kind: string
  /** The RestDefinition's file. */
  file: string
  /** The resource group it was placed from. */
  group: string
  /** The verbs set: create/get/findby/update/delete → `METHOD path`. */
  verbs: { restAction: string; operation: string }[]
  /** Verbs left out on purpose. */
  omitted?: string[]
  /** Verbs two or more operations look like, with every candidate — settled only by controllerMapVerb. */
  conflicts?: { restAction: string; candidates: string[] }[]
  identifiers: string[]
  identifierCandidates?: string[]
  statusFields?: string[]
  statusFieldCandidates?: string[]
  /** Fields the generated spec leaves out (status carries them) — controllerSetExcludedFields. */
  excludedSpecFields?: string[]
  /**
   * Published only: a path parameter status supplies that spec still asks for on create, because the
   * Kind was published before it was excluded — excludedSpecFields is locked, so only recreating the
   * RestDefinition removes it. One sentence each.
   */
  notes?: string[]
  /**
   * Where each path parameter a verb needs is read from (`status.metadata.id`). `confirm` — the binding
   * is ambiguous or one segment is named two ways: settle it with controllerBindId, from `choices`.
   */
  pathIds?: { param: string; field: string; confirm?: string; choices?: string[] }[]
  /** The findby's envelope has two or more arrays: name one with controllerSetItemsPath. */
  itemsPathChoices?: string[]
  itemsPath?: string
  /** Header / query parameters that may move to the Configuration (`*` = every verb) — controllerSetConfigurationFields. */
  configurationCandidates?: { name: string; in: string; actions: string[] }[]
  configurationFields?: { name: string; in: string }[]
  /** True when it was published: its CEL-immutable fields are locked. */
  published?: true
}

export interface ChartDraftSummary {
  /** Chart.yaml's name, when it has one. */
  name: string | null
  /** Every file sent, in reading order (Chart.yaml, the descriptor, the schema, values, templates). */
  files: { path: string; content: string }[]
  /**
   * `armed`: the last preview rendered the chart as it is now, so publishBlueprint may publish it.
   * `needed`: it changed since (or never rendered) — the person presses Preview. Absent: not reported.
   */
  preview?: 'armed' | 'needed'
  /**
   * Files held but NOT sent, and why — a file that would not survive the redactor intact, or one
   * past the size budget. The model must not rewrite one of these: it has not seen the bytes.
   */
  withheld?: { path: string; reason: string }[]
}

export interface DraftNodeSummary {
  /** The CR name — the handle `composeMove` / `composeAdd` must use. */
  name: string
  kind: string | null
  /**
   * What this container declares it holds (`widgetData.allowedResources`), when it declares
   * anything. Absent means the author has not said — NOT that it holds nothing — so the model must
   * not read absence as a refusal it can predict.
   */
  allows?: readonly string[]
  /** The CRD plural the PARENT addresses it by — what `addExisting` has to name for a sibling. */
  resource?: string
  /** True when the node is referenced but not carried in the draft: an existing cluster widget. */
  external?: true
  /** The RESTAction this widget reads (its `spec.apiRef.name`), when it reads one. */
  dataSource?: string
  children?: DraftNodeSummary[]
}

/** A RESTAction the draft carries. It is data, not layout, so it is never one of `roots`. */
export interface DraftDataSourceSummary {
  name: string
  /** Drafted widgets whose apiRef names it. Empty means an orphan: nothing on the page reads it. */
  usedBy: string[]
}

export interface DraftSummary {
  /** How many files the draft holds. */
  files: number
  /** The page's containment, roots first. */
  roots: DraftNodeSummary[]
  /** Present only when MAX_NODES bit — the tree shown is partial and must not be read as complete. */
  truncated?: true
  /** Every RESTAction in the draft, with who reads it. Absent when the draft carries none. */
  dataSources?: DraftDataSourceSummary[]
  /** Present only when the data-source cap bit — the list is partial. Independent of `truncated`. */
  dataSourcesTruncated?: true
}

// ────────────────────────────────────────────────────────────────────────────
// Transport (components 4 & 5) — A2A stream to the kagent orchestrator.
// Phase-0 spike confirms the concrete wire format; this is the stable seam.
// ────────────────────────────────────────────────────────────────────────────

/** A request for one conversational turn. */
export interface AgentikoSendRequest {
  /** Frontend-owned session/thread id (created on new-thread; used by the echo stub). */
  sessionId: string
  /** A2A conversation continuity id, assigned by the server on the first turn and
   * echoed back on follow-ups. Undefined on the first turn of a thread. */
  contextId?: string
  /** The user's prompt text. */
  text: string
  /**
   * The redacted `<page_context>` fence (full envelope or delta), prepended to `text` on the wire.
   * This is the ONLY thing that rides ahead of the user's text — the portal-rail instruction
   * protocol lives in the orchestrator's system prompt, never in the turn.
   */
  context: string
}

/**
 * A normalized stream frame. The concrete transport translates kagent/ADK A2A
 * frames into these. Phase 1 only renders `text`; `tool_call` is forward-declared
 * for the action bridge interception; `require_approval` is the Phase-2 kagent HITL
 * pause (task `input-required` with `adk_request_confirmation` parts — see approval.ts).
 */
export type AgentikoFrame =
  // `replace` true → replace the piece being written with `delta` (a finished message; the pieces
  // before a tool call stay, turnText.ts); otherwise append `delta` (a streamed chunk).
  | { kind: 'text'; delta: string; replace?: boolean; /** The turn's artifact: its definitive output (turnText.ts says how it meets the pieces already there). */ artifact?: boolean }
  // A2A conversation id, surfaced so the provider can continue the thread.
  | { kind: 'session'; contextId: string }
  | { kind: 'tool_call'; name: string; args: unknown; id?: string }
  | { kind: 'tool_result'; name: string; id?: string; output?: string; isError?: boolean; sessionId?: string }
  | { kind: 'require_approval'; pause: ApprovalPause }
  | { kind: 'done' }
  /** `status` is the HTTP status when the failure was an HTTP one — carried structurally so a
   *  consumer can act on it. Parsing it back out of `message` would be reading prose for control
   *  flow. Absent for in-band JSON-RPC errors and network faults, which have no status. */
  | { kind: 'error'; message: string; status?: number; brokeOff?: boolean; details?: string; noRetry?: boolean }

/** Per-stream callbacks. The transport invokes these as frames arrive. */
export interface AgentikoStreamHandlers {
  onFrame: (frame: AgentikoFrame) => void
}

/**
 * The transport seam. A concrete `KagentA2ATransport` targets the deployed
 * orchestrator's A2A endpoint (carrying the portal Bearer); an `EchoTransport`
 * backs local development before the live handshake is wired. `send` returns an
 * abort function that cancels the in-flight stream. `respondToApproval` resumes a
 * paused (`input-required`) task with the human's decision — the reply stream is
 * the agent's continuation, delivered through the same normalized frames.
 */
export interface AgentikoTransport {
  respondToApproval: (decision: ApprovalDecision, pause: ApprovalPause, handlers: AgentikoStreamHandlers) => () => void
  send: (request: AgentikoSendRequest, handlers: AgentikoStreamHandlers) => () => void
}
