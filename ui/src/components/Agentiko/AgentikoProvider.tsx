/**
 * Agentiko state machine + React context. Owns the rail open state, the
 * frontend-owned session/thread id (new-thread issues a fresh one), the transcript,
 * the streaming flag, and `send()`. It wires the context collector → delta budget →
 * redactor → transport, and folds normalized frames back into the transcript.
 *
 * Mounted inside `ShellRoute` (under ConfigProvider + QueryClientProvider + Router),
 * so it has the live widget cache, identity, route, and the dispatcher the Phase-2
 * bridge will reuse. The rail/toggle render only when Agentiko is `enabled`
 * (endpoint configured, or the dev echo flag) — graceful absence otherwise.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'

import { agentikoConfig } from '../../context/agentikoConfig'
import { useConfigContext } from '../../context/ConfigContext'
import type { WriteOrigin } from '../../hooks/provenance'
import { randomId } from '../../utils/utils'

import { agentOfA2aBase } from './a2aEndpoint'
import { droppedNavigateChips, isComposeVerb, isRefusedChip, openChangeRequestChip, parseAgentikoDirectives, type PortalTour, previewSkippedChip, sanitizeChatText, selectProposalsToRun, useAgentikoActionBridge } from './actionBridge'
import { AgentDraftProvider } from './agentDraft'
import type { ApprovalDecision, ApprovalGovernor, ApprovalPause } from './approval'
import { createApprovalGovernor, summarizeApprovalTools } from './approval'
import { useAskDeepLink } from './askDeepLink'
import { askAccessOf, type AvailabilityContext, useAgentikoAvailability } from './availability'
import type { BlueprintDraftHeld } from './blueprintDraftStore'
import { createBlueprintGate } from './blueprintGate'
import { landedPublish, resumePublishTracking, trackPublishStatus } from './builderClaimPublish'
import { useBuilderTargets } from './builderTargets'
import { agentBuild, namesCheck, resolveCheckedPreviews } from './chartCheck'
import { recordChartOutcome } from './composeRequest'
import { agentikoConversationStore } from './conversationStore'
import { requestCreditRefresh } from './creditRefresh'
import { withHeldDraft } from './draftStructure'
import { recordToolFrame } from './evidence'
import { useAgentikoShortcut } from './keyboardShortcut'
import { AgentikoAccess, licensedByConfig } from './licence'
import { createOasAttachmentStore, type OasAttachmentResult } from './oasAttachment'
import { isPortalTool, type PortalToolCall, portalToolTurn, recordPortalFrame } from './portalTools'
import { PREVIEW_SELF_CORRECTION_NUDGE, setPreviewRender } from './previewBus'
import { emitPublishConfirmed, emitPublishResult, onPublishRequest } from './previewPublishRequest'
import { AgentikoPreviewDrawer } from './previewSurface'
import { routeProposal } from './proposalRoute'
import { blueprintChipRendered, compilePublishOps, heldDraftIdentity, recordBlueprintPreview, recordPagePreview, type PublishCompileResult } from './publishCompile'
import { narratedPublishNudge, publishDraft, runPersonPublish } from './publishDraft'
import { PublishTargetFormHost } from './publishTargetForm'
import type { ThreadSummary } from './sessionHistoryStore'
import { toolNotFoundNudge } from './toolNotFound'
import { createEchoTransport, createKagentTransport } from './transport'
import { emptyTurnText, type TurnText, turnTextOf, withFrame } from './turnText'
import type { AgentikoActionChip, AgentikoFrame, AgentikoMessage, AgentikoTransport, EvidenceEntry, PageContextEnvelope, TurnModality } from './types'
import { buildContextDelta, useAgentikoContext } from './useAgentikoContext'
import { useApprovalLink } from './useApprovalLink'
import { useBlueprintAuthoringBuses } from './useBlueprintAuthoringBuses'
import { type ClaimRetryApi, useClaimCheck } from './useClaimCheck'
import { createDraftAutosave, useSandboxDrafts } from './useDraftAutosave'
import { createBroadcastingDraftStore, useDraftFileBuses } from './useDraftFileBuses'
import { useDraftResumeBus } from './useDraftResumeBus'
import { usePreviewDataLoop } from './usePreviewDataLoop'
import { agentikoSpeakBackStore } from './voice/speak/speakBackStore'
import { stopVoice } from './voiceWiring'

interface AgentikoContextValue extends ClaimRetryApi, AvailabilityContext {
  /** Whether Agentiko is CONFIGURED (endpoint present / dev echo) — controls rail + toggle
   * VISIBILITY. The toggle renders whenever this is true, even if the agent is not currently
   * reachable, so the capability stays discoverable. */
  enabled: boolean
  /** Whether the agent is LICENSED (licence.ts): configured AND not switched off by the installer's
   * AGENTIKO_AVAILABLE="false". Unlicensed, the toggle still renders — locked — and opens the rail
   * on the "Activate licence" panel instead of the conversation. */
  licensed: boolean
  /** Whether the configured agent is actually USABLE right now — controls CLICKABILITY. False when
   * the installer marks Agentiko unavailable (AUTOPILOT_AVAILABLE="false", e.g. agents not
   * deployed/licensed), while the runtime reachability probe has not yet answered, when that probe
   * fails (agent down), or once a TURN has been answered 401/403 — the real request is a stronger
   * witness than the probe. When `enabled && !reachable` the toggle renders grayed-out and
   * non-clickable, and the rail disables its controls behind a notice saying why. */
  reachable: boolean
  /** The first reachability probe has not answered, so `reachable: false` isn't a failure yet. */
  checking: boolean
  /** Whether the docked rail is open. */
  open: boolean
  setOpen: (open: boolean) => void
  toggle: () => void
  /** The conversation transcript for the current thread. */
  messages: AgentikoMessage[]
  /** True while an assistant turn is streaming. */
  streaming: boolean
  /** Send a user turn. No-op on empty text or while streaming. `modality` records HOW the
   *  user asked (voice spec FR 67) — the sole trigger for speaking the answer back. */
  send: (text: string, opts?: { modality?: TurnModality }) => void
  /** Abort the in-flight assistant turn, keeping the partial answer and thread intact. */
  stop: () => void
  /** Start a new thread: abort, ARCHIVE the current thread (if it has a user turn), fresh session id. */
  newThread: () => void
  /** Past (archived) thread summaries, newest first — the rail's browsable history list. */
  sessions: () => ThreadSummary[]
  /** Switch the live view to an archived thread's transcript (by sessionId). Marks it `restored`. */
  switchToThread: (sessionId: string) => void
  /** The current session's frontend-owned id — so the history list can mark the active thread. */
  sessionId: string
  /** True when viewing a RESTORED (past) thread. v1 does not live-resume the server A2A session —
   *  the next send starts a fresh contextId (phase-2). */
  restored: boolean
  /** The kagent HITL approval pause awaiting a decision (null when none). */
  pendingApproval: ApprovalPause | null
  /** Approve the pending tool call(s) and resume the paused task. */
  approvePending: () => void
  /** Deny the pending tool call(s) — also the dismiss path (deny-by-default). */
  denyPending: () => void
  /** Snapshot the live page context (for the rail's context strip). */
  collect: () => PageContextEnvelope
  /** W4 KOG (FE-K2): the held OAS attachment's size, or null when nothing is held.
   * The DOCUMENT itself never leaves the provider's store — it is NOT in the page
   * context (collect() never sees it) and is substituted only at publish time. */
  oasAttachment: { bytes: number } | null
  /** Hold a pasted OpenAPI document (512 KiB cap). Returns the cap error on reject. */
  attachOasDocument: (text: string) => OasAttachmentResult
  /** Drop the held OAS attachment. */
  clearOasAttachment: () => void
  /** Active guided spotlight tour, if one was proposed (null otherwise). */
  tour: PortalTour | null
  /** Whether the tour overlay is open. */
  tourOpen: boolean
  /** Dismiss the active tour. */
  closeTour: () => void
}

const AgentikoReactContext = createContext<AgentikoContextValue | null>(null)

export const AgentikoProvider = ({ children }: { children: React.ReactNode }) => {
  const { config } = useConfigContext()
  const endpoint = agentikoConfig(config?.api, 'API_BASE_URL')
  // Dev/demo escape hatch: an "echo" endpoint (or VITE_AUTOPILOT_ECHO) drives the
  // local stub transport so the rail is exercisable before the live A2A handshake.
  const useEcho = endpoint === 'echo' || (import.meta.env.DEV && import.meta.env.VITE_AUTOPILOT_ECHO === 'true')
  const enabled = Boolean(endpoint) || useEcho

  // Availability (CLICKABILITY — distinct from `enabled`/visibility): the installer's flag, the
  // reachability probe and a turn's own verdict, in ./availability.
  const flagAvailable = agentikoConfig(config?.api, 'AVAILABLE') !== 'false'
  // Per-builder publish destinations, resolved from install config (owner/repo slug) → the built-in
  // canonical fallback. Config-driven so an org/repo rename is a values change, not a rebuild.
  const builderTargets = useBuilderTargets(config)
  const { availability, checking, markUnavailable, reachable } = useAgentikoAvailability({ enabled, endpoint, flagAvailable, useEcho })
  // The licence is config's rule (licence.ts, shared with the tab's icon) plus the dev-only echo transport, which counts as an endpoint
  // and is licensed unless the installer's flag says otherwise.
  const licensed = licensedByConfig(config?.api) || (useEcho && flagAvailable)

  const { collect, readRenderedWidgets } = useAgentikoContext()
  // DRAFT RECORDS: the held draft autosaved to the sandbox (useDraftAutosave). Built before the bridge
  // and the store, because each is handed a piece of it at construction — the bridge its write-ahead
  // (a live page preview flushes the record before it applies), the store its change listener.
  const [draftAutosave] = useState(() => createDraftAutosave())
  // W4 KOG (FE-K2): the held OAS attachment. The store keeps the verbatim pasted
  // document OUTSIDE the page-context path (collect()/redactor never touch it, the
  // collected context does not grow); `oasHeld` mirrors only its SIZE for the rail. Built before the
  // bridge: controllerStart {specAttached: true} starts a controller from it, so the model never has
  // to reproduce the document (frontend#429).
  const [oasStore] = useState(createOasAttachmentStore)
  const readAttachedSpec = useCallback(() => oasStore.get()?.text ?? null, [oasStore])
  const { apply, discardSandbox, sandboxWriter } = useAgentikoActionBridge(draftAutosave.flush, draftAutosave.markPageApplied, draftAutosave.noteAgentChange, readAttachedSpec)

  const [open, setOpen] = useState(false)
  // The DURABLE conversation (transcript + thread identity) is held in a module-level
  // store, NOT component state, so it survives a provider remount. Until frontend 1.8.75 every
  // route registration remounted this subtree (`<RouterProvider key={routerVersion}>`) and
  // reset any useState, silently wiping the chat on a freshly-registered route (e.g. a
  // composition-detail page). The router is now built once (descendant routes,
  // RoutesProvider.tsx), so that remount is gone; the store covers any that remains. Reading via useSyncExternalStore re-hydrates
  // from the SURVIVING store on remount. The transcript is folded through the store's
  // `setMessages` (same value-or-updater setState contract), called directly as a stable
  // module member below — so it is NOT a hook dependency and the fold code is unchanged.
  const { messages, restored, sessionId } = useSyncExternalStore(
    agentikoConversationStore.subscribe,
    agentikoConversationStore.getSnapshot,
  )
  const { setMessages } = agentikoConversationStore
  const [streaming, setStreaming] = useState(false)
  const [tour, setTour] = useState<PortalTour | null>(null)
  const [tourOpen, setTourOpen] = useState(false)
  // Agentiko form draft (Phase 3 gated form-fill). The nonce re-keys the Form so a
  // new draft re-applies (antd initialValues is mount-only).
  const [agentDraft, setAgentDraft] = useState<Record<string, unknown> | null>(null)
  const [draftNonce, setDraftNonce] = useState(0)
  // kagent HITL (Phase 2): the current `input-required` approval pause, mirrored in
  // state for the rail card and in a ref (with its deny-by-default governor) for the
  // decision paths. Exactly one pause can be pending at a time — kagent aggregates all
  // paused tool calls of a turn into one input-required task status.
  const [pendingApproval, setPendingApproval] = useState<ApprovalPause | null>(null)
  const [oasHeld, setOasHeld] = useState<{ bytes: number } | null>(null)
  // W4 BLUEPRINT-BUILDER: the thread-scoped BLUEPRINT preview gate (FE-BP2) records every
  // previewed chart name and denies a blueprint publish (the BuilderPublish claim / a register
  // CompositionDefinition) unless the CURRENTLY-HELD draft was previewed this thread; and
  // the held previewed chart tree (FE-BP1), kept OUTSIDE the page-context path like
  // oasStore — the claim carries its bytes verbatim, so published bytes == previewed bytes.
  // Both reset on newThread.
  const [blueprintGate] = useState(createBlueprintGate)
  // The held draft + its broadcast: a surface that EDITS it lives outside this provider's tree (the
  // builder is a route), so it re-reads from the broadcast rather than computing against stale bytes.
  // The broadcast says WHO holds the draft and, for a blueprint, what the lint thinks of it — built
  // by the same helper the replay uses, so the two emitters cannot disagree.
  const [blueprintStore] = useState(() => createBroadcastingDraftStore(blueprintGate, draftAutosave.onHeldChange))

  const abortRef = useRef<(() => void) | null>(null)
  const approvalRef = useRef<{ governor: ApprovalGovernor; pause: ApprovalPause } | null>(null)
  // The governor's timeout closure calls back into dispatchDecision, which itself
  // depends on applyFrame (which arms governors) — break the useCallback cycle with a
  // ref kept current by the effect below.
  const timeoutDenyRef = useRef((_pause: ApprovalPause): void => undefined)
  // A2A conversation id AND the page-context delta base both live in the durable
  // conversation store (alongside the transcript), so a provider remount does not drop
  // thread continuity nor re-send a full page-context envelope mid-thread. The contextId is
  // assigned by the server on the first turn, replayed on follow-ups, cleared on new-thread.
  // Accumulated raw assistant text + pending proposals per in-flight turn, used to
  // finalize (strip fenced proposals, auto-apply read-only actions) on `done`.
  const assistantTextRef = useRef<Map<string, string>>(new Map())
  // The same turn's text as pieces between tool calls (turnText.ts); assistantTextRef holds them joined.
  const turnTextRef = useRef<Map<string, TurnText>>(new Map())
  // The turn's portal tool calls (portalTools.ts), each marked once its result says the server accepted it.
  const portalCallsRef = useRef<Map<string, PortalToolCall[]>>(new Map())
  const evidenceRef = useRef<Map<string, EvidenceEntry[]>>(new Map())
  // Assistant turns already finalized, so a duplicate `done` frame can't re-run finalize
  // (which deletes the text buffer and would otherwise wipe the rendered answer).
  const finalizedRef = useRef<Set<string>>(new Set())
  // The user's latest message text — so finalize can gate a proposed tour on an EXPLICIT walk-me-through
  // request (the model still emits tours on direct actions despite the prompt; the host enforces it).
  const lastUserTextRef = useRef('')
  // DIRECTIVE-ERROR TRAMPOLINE (Gemini reliability): the model intermittently FUNCTION-CALLS a portal
  // verb (previewBlueprint / applyResourceSet / navigate / …) instead of emitting it as a fenced
  // directive; kagent then returns "Tool '<verb>' not found" as agent text and nothing drives (the
  // deployed prompt already forbids this — it is stochastic non-compliance, not a missing rule). When a
  // turn ends having applied NO proposal but whose text carries that error, finalize auto-recovers ONCE:
  // it re-prompts the model to re-issue the SAME action as fenced text. `sendRef` breaks the ordering
  // (send is declared after finalize); `recoveryCountRef` caps retries so a persistently-off turn can't loop.
  const sendRef = useRef<((text: string, opts?: { modality?: TurnModality; recovery?: boolean }) => void) | undefined>(undefined)
  const recoveryCountRef = useRef(0)
  // THE CLAIM CHECK (useClaimCheck / claimCheck.ts): what a reply SAYS it did, against what its turn did.
  const { flag: flagClaims, noteDecision, retryClaims, track: trackTurn } = useClaimCheck({ messages, sendRef, setMessages, streaming })
  // PREVIEW-DATA TRAMPOLINE (frontend#442 D10): a live preview of a specialist's page is read back
  // once rendered, and a render with problems earns a bounded follow-up turn. See usePreviewDataLoop.
  const { beginRun, checkLivePreview, holdsPublish, reset: resetPreviewDataLoop } = usePreviewDataLoop({ readRenderedWidgets, sandboxNamespace: config?.api.PREVIEW_SANDBOX_NAMESPACE, sendRef, setMessages, streaming })

  const transport: AgentikoTransport = useMemo(() => (endpoint && endpoint !== 'echo' ? createKagentTransport(endpoint) : createEchoTransport()), [endpoint])
  // The agent the transport above reaches, derived from the same endpoint on the same condition, so
  // a stored contextId is compared against the agent this turn will actually go to. A thread's
  // contextId is only sent to the agent that assigned it (conversationStore `bindToAgent`).
  const agent = endpoint && endpoint !== 'echo' ? agentOfA2aBase(endpoint) : 'echo'

  // Abort any in-flight stream when the provider unmounts; disarm (without deciding)
  // any pending approval governor so its timer can't fire into an unmounted tree.
  useEffect(() => () => {
    abortRef.current?.()
    approvalRef.current?.governor.dispose()
    // Provider unmount closes the microphone AND stops speech (voice spec FR 44).
    //
    // READ THIS BEFORE "FIXING" IT TO SATISFY FR 42. Any remount runs this cleanup too —
    // React cannot tell a remount from a real unmount. Until frontend 1.8.75 every route
    // registration remounted the provider, so capture did not survive a routes-as-data
    // reload; the router is now built once and route registration no longer remounts it.
    // FR 42's "keeps capture running" clause has not been re-measured in the app since (the
    // store-level test drives the store directly). For any remount that remains, deleting
    // this line does not help: `open` is still `useState(false)`
    // below, so the rail comes back COLLAPSED, and `useVoiceWiring`'s collapse teardown
    // cancels capture on the way in regardless. Surviving a remount for real means
    // moving `open` into a module-level store as well, so the rail returns open with its
    // meter, timer and Cancel visible. Until then this line is the honest backstop: better
    // a dictation cut short than a microphone left live behind a rail that came back shut.
    stopVoice()
  }, [])

  // The docked rail's width as a :root CSS var (so body-portalled overlays like the Filters
  // Drawer can inset their right edge and never cover the rail) is published by AgentikoRail
  // itself, not here — it is the one place that also knows the session-history split-view width
  // (384 vs 640px), and a single owner avoids two effects racing to set the same DOM property.

  // On stream end: strip fenced `portal-action` blocks from the assistant text, then
  // auto-apply the proposals (acknowledged portal tool calls, then fenced blocks) through
  // the REAL dispatcher, attaching a chip per applied action. The bridge denies any
  // non-read-only verb, so this never mutates.
  // `modality` is THIS turn's own provenance (voice spec FR 67), handed down the same
  // per-turn closure that carries `assistantId` — never read from shared state. That is not
  // fastidiousness: finalize is async and sets streaming:false (re-enabling the chat composer)
  // BEFORE it awaits `apply`, so a second turn can legitimately start while this one is
  // suspended in a blast-radius confirm or a destination form. Any "how was the last turn
  // asked" value read after that await belongs to the OTHER turn — which would read a typed
  // answer aloud, the one thing the single-trigger rule forbids, and swallow the spoken one.
  /**
   * Mirror the in-flight evidence onto the streaming message so the rail can SHOW what is
   * happening while the answer is still being written.
   *
   * It lived only in `evidenceRef` until now, and a ref does not re-render — which is exactly why
   * the rail could show nothing during a turn and everything after it. The ref stays the authority
   * (finalize reads it, and it survives a re-render); this is a copy for rendering.
   *
   * Cost is one setMessages per tool frame, which is a handful per turn — not per token.
   */
  const publishEvidence = useCallback((assistantId: string) => {
    const evidence = evidenceRef.current.get(assistantId) ?? []
    setMessages((prev) => prev.map((message) => (
      message.id === assistantId ? { ...message, evidence } : message
    )))
  }, [setMessages])

  const finalize = useCallback(async (assistantId: string, modality: TurnModality) => {
    // A turn can receive `done` more than once (the `completed` status event AND the
    // transport's stream-close fallback). finalize() deletes the per-turn text buffer, so a
    // second run would read an empty buffer and WIPE the rendered answer. Finalize once.
    if (finalizedRef.current.has(assistantId)) {
      return
    }
    finalizedRef.current.add(assistantId)
    const rawText = assistantTextRef.current.get(assistantId) ?? ''
    const { cleanedText, proposals: textProposals, suggestions: textSuggestions, tour: textTour } = parseAgentikoDirectives(rawText)
    // Acknowledged portal tool calls first; a fence in the text still runs after them.
    const portalTurn = portalToolTurn(portalCallsRef.current.get(assistantId) ?? [])
    const toolProposals = portalTurn.proposals
    const suggestions = [...new Set([...portalTurn.suggestions, ...textSuggestions])]
    const proposedTour = portalTurn.tour ?? textTour
    const evidence = evidenceRef.current.get(assistantId) ?? []
    assistantTextRef.current.delete(assistantId)
    turnTextRef.current.delete(assistantId)
    portalCallsRef.current.delete(assistantId)
    evidenceRef.current.delete(assistantId)

    setMessages((prev) => prev.map((message) => (
      message.id === assistantId
        ? { ...message, evidence, streaming: false, suggestions: suggestions.length ? suggestions : undefined, text: cleanedText }
        : message
    )))
    setStreaming(false)

    const chips: AgentikoActionChip[] = []
    // `apply` for THIS turn, recording each chip it returns — the claim check's record of what ran.
    const applyTurn = trackTurn(apply)
    // Which of a reply's proposals run — and why compose is exempt from the one-action cap. See
    // selectProposalsToRun; order is preserved and the loop awaits them in turn.
    const toRun = selectProposalsToRun(toolProposals, textProposals)
    // The first draft edit of this run that did not land: a trailing previewRestDef is then skipped.
    let refusedEdit: string | null = null
    // The widgets of a previewPage that went LIVE this run, and when the run began — the render check
    // below counts only answers the cache settled after this moment.
    let livePagePreview: Record<string, unknown>[] | null = null
    const runStartedAt = Date.now()
    const userTurn = beginRun(evidence)
    /* eslint-disable no-await-in-loop -- sequential is the point; see selectProposalsToRun. */
    // A previewBlueprint naming a specialist's check runs with that check's files (chartCheck.ts); a refused one leaves a
    // chip. Awaited only then: any other reply reaches its first `apply` with no extra tick (speakBackTurn.test).
    for (const proposal of toRun.some(namesCheck) ? await resolveCheckedPreviews(toRun, { chips, earlier: agentikoConversationStore.getSnapshot().messages, endpoint, turn: evidence }) : toRun) {
      if (proposal.verb === 'previewRestDef' && refusedEdit !== null) {
        chips.push(previewSkippedChip(refusedEdit))
        continue
      }
      // W0-3 provenance: tag the dispatch as agent-origin with the identity context the
      // provider actually holds at dispatch time — the frontend-owned session id and the
      // user's latest chat message (the prompt that produced this proposal). If a write
      // is reached (a mutating runAction / patchField / applyResourceSet), its audit
      // record carries actor:'agent' + this context; read-only verbs never record.
      const origin: WriteOrigin = { actor: 'agent', agentSessionId: sessionId, ...(lastUserTextRef.current ? { prompt: lastUserTextRef.current } : {}) }
      // Shared tail of BOTH publish branches: a denial becomes a read-only chip; built ops flow
      // through the SAME apply (blast-radius confirm) as any model-emitted applyResourceSet.
      const pushChip = (chip: AgentikoActionChip | null) => {
        if (chip) { chips.push(chip) }
      }
      // `held`: the draft a publishBlueprint/publishPage publishes — its record is marked published
      // when the claim LANDED (a chip without a failure), and not otherwise.
      const pushPublishOutcome = async (compiled: PublishCompileResult, label: string | undefined, deepLink: string | null = null, held: BlueprintDraftHeld | null = null) => {
        if (compiled.denial !== null) {
          chips.push({ label: compiled.denial, readOnly: true, verb: 'applyResourceSet' })
        } else if (compiled.ops) {
          const chip = await applyTurn({ label, ops: compiled.ops, verb: 'applyResourceSet' }, origin)
          pushChip(chip)
          landedPublish({ chip, claim: compiled.claim, config, deepLink, draftAutosave, held, randomId, setMessages })
          if (deepLink) {
            // Option A: the branch is pushed; the human opens the PR/MR in their own SCM.
            chips.push(openChangeRequestChip(deepLink))
          }
        }
      }
      const route = routeProposal(proposal.verb)
      if (route === 'prefillForm') {
        // prefillForm sets provider state (not a dispatcher action): the mounted Form merges these into
        // its values; the user still reviews + submits via the form's own gate. Agentiko never submits.
        setAgentDraft(proposal.values ?? {})
        setDraftNonce((nonce) => nonce + 1)
        chips.push({ label: proposal.label ?? 'drafted the create form', readOnly: true, verb: 'prefillForm' })
      } else if (route === 'publish') {
        // Every builder's publish verb (the Builder that allows it names its publisher) takes
        // publishDraft, the same path as a builder's Publish button — one destination form, one gate,
        // one claim — and publishes the HELD draft, whose record is marked when the claim lands (`held`).
        const { compiled, deepLink, held: heldAtPublish } = await publishDraft(
          { blueprintGate, blueprintStore, builderTargets, config, origin },
          proposal,
        )
        // A refusal reaches the model the way a draft verb's does — a chip never leaves the browser.
        // Not a cancel: that is the person's answer, and nothing for the agent to correct.
        if (compiled.denial !== null && compiled.cancelled !== true) {
          recordChartOutcome(`publish with ${proposal.verb}`, compiled.denial)
        }
        await pushPublishOutcome(compiled, proposal.label, deepLink, heldAtPublish ?? null)
      } else if (route === 'applyResourceSet') {
        // Publish path, enforced HERE (finalize is the single entry point for model
        // proposals). Host-side checks BEFORE the bridge ever dispatches — a denial is the
        // standard denied chip (nothing dispatched, readOnly/honest):
        //  1a. NO RESTDEFINITIONS (frontend#429): a set writing one is refused by name — a
        //      controller is authored in the Controller Builder and published as a chart.
        //  1b. BLUEPRINT PREVIEW GATE (FE-BP2): a blueprint publish (a BuilderPublish claim /
        //      a register CompositionDefinition) needs the CURRENTLY-HELD draft previewed.
        //  2a. $oasAttachment substitution (FE-K2): the held OAS replaces the token.
        //  2b. $fileContent is REFUSED — it fed the removed GitHub publish; charts and pages
        //      publish through publishBlueprint / publishPage. (git-write CRs themselves are
        //      denied by applyResourceSet's NEVER-WRITE-GIT rule.)
        //  3.  AUTHORSHIP stamp (FE-BP3): host-inject managed-by/authored-by/session/prompt
        //      onto every authored object (ownership can't be omitted or spoofed).
        // All at compile time — BEFORE the blast-radius confirm, so the human confirms the
        // REAL, owned payload.
        const held = blueprintStore.get()
        // The held draft's identity for the preview-gate — page slug or blueprint chart name
        // (heldDraftIdentity); the SAME store and gate serve both (FE-P2 reuses FE-BP1/BP2).
        const heldChartName = heldDraftIdentity(held)
        const { denial, ops: compiledOps } = compilePublishOps(
          proposal.ops,
          blueprintGate.evaluate(proposal.ops, heldChartName),
          oasStore.get(),
          { prompt: lastUserTextRef.current, sessionId },
        )
        if (denial !== null) {
          chips.push({ label: denial, readOnly: true, verb: 'applyResourceSet' })
        } else if (compiledOps) {
          pushChip(await applyTurn({ ...proposal, ops: compiledOps }, origin))
        }
      } else {
        const chip = await applyTurn(proposal, origin)
        if (isComposeVerb(proposal.verb) && (!chip || isRefusedChip(chip))) {
          refusedEdit ??= chip?.label ?? `${proposal.verb} was not applied`
        }
        if (chip) {
          chips.push(chip)
          // An inline previewRestDef arms NOTHING (frontend#429): it is an inspection, and a
          // RestDefinition is never written live — the held controller's own preview arms its publish.
          if (proposal.verb === 'previewBlueprint') {
            // FE-BP1/BP2: an APPLIED, lint-clean, SUCCESSFULLY RENDERED inline-draft previewBlueprint
            // HOLDS the previewed tree and arms the blueprint gate for its Chart.yaml name. The rule
            // lives in `recordBlueprintPreview` beside its page twin, so a preview a person starts
            // from the builder arms the same gate this proposal does.
            // A chart held because it rendered: its record carries the hash of the tree that did.
            // Held under its build, which names its own draft record (agentBuild).
            if (recordBlueprintPreview(proposal.rawTemplates, !blueprintChipRendered(chip), blueprintStore, blueprintGate, agentBuild(proposal, blueprintStore.get(), sessionId))) {
              void draftAutosave.markRendered(blueprintStore.get())
            }
          } else if (proposal.verb === 'previewPage') {
            // FE-P2: an APPLIED previewPage holds its widget CRs as a page draft + arms the shared
            // gate (recordPagePreview) — a page publish (into krateo-platformops/portal) is then
            // allowed ONLY after the SAME page was previewed this thread. FE-P1's ajv verdicts
            // (drawer) + CHART-P2's PR CI are the correctness gates; this is the preview gate.
            recordPagePreview(proposal.widgets, blueprintStore, blueprintGate, agentBuild(proposal, blueprintStore.get(), sessionId))
            if (chip.rendered === true && Array.isArray(proposal.widgets)) {
              livePagePreview = proposal.widgets as Record<string, unknown>[]
            }
          }
        }
      }
    }
    /* eslint-enable no-await-in-loop */
    // A navigate the one-action rule left out is never silent: a chip with a one-click link (navigateOutcome.ts).
    if (chips.push(...droppedNavigateChips([...toolProposals, ...textProposals], toRun)) > 0) {
      setMessages((prev) => prev.map((message) => (
        message.id === assistantId ? { ...message, actions: chips } : message
      )))
    }

    // PREVIEW-DATA TRAMPOLINE: read back what the live preview rendered (detached; see usePreviewDataLoop).
    if (livePagePreview) {
      checkLivePreview(assistantId, userTurn, livePagePreview, runStartedAt, modality)
    }

    // PREVIEW-VALIDATION TRAMPOLINE (FE-P5): an ajv-rejected previewPage self-corrects WITHOUT the human
    // asking — ONE hidden recovery turn; the every-turn PREVIEW SELF-CORRECTION directive drives the re-emit.
    if (chips.some((chip) => /^preview blocked — \d+ validation error/.test(chip.label)) && recoveryCountRef.current < 1) {
      recoveryCountRef.current += 1
      setTimeout(() => sendRef.current?.(PREVIEW_SELF_CORRECTION_NUDGE, { modality, recovery: true }), 0)
      return
    }

    // DIRECTIVE-ERROR TRAMPOLINE (see sendRef/recoveryCountRef note above). No proposal was applied and
    // the reply text carries a kagent "Tool '<portal verb>' not found" — the model function-called a
    // directive instead of writing it as fenced text. Recover ONCE per user turn: hide the raw error and
    // re-prompt for the SAME action as a fenced directive. Restricted to the KNOWN portal verbs so a real
    // tool typo is never swallowed. Returns early (an errored turn proposes nothing to tour).
    if (!toRun.length && recoveryCountRef.current < 1) {
      const toolNotFoundRecovery = toolNotFoundNudge(cleanedText)
      if (toolNotFoundRecovery) {
        recoveryCountRef.current += 1
        setMessages((prev) => prev.map((message) => (message.id === assistantId ? { ...message, text: '↻ One moment — re-issuing that step correctly…' } : message)))
        // Defer so finalize's state (streaming:false) commits before the recovery turn opens its bubble.
        setTimeout(() => sendRef.current?.(toolNotFoundRecovery, { modality, recovery: true }), 0)
        return
      }

      // NARRATED-PUBLISH TRAMPOLINE: the model approved-published in PROSE but made no publish
      // call (the exact rail-publish stall) — so nothing was proposed and no blast-radius dialog
      // opened. If the user's last message was an approval AND a previewed draft is held, re-prompt
      // ONCE to call the held draft's own publish verb (the call IS the gate).
      const held = blueprintStore.get()
      const heldName = heldDraftIdentity(held)
      const approvedPublish = /\b(publish|open the (?:pull request|pr|merge request|mr)|go ahead|do it|approve|proceed|looks good|ship it)\b/i.test(lastUserTextRef.current)
      // Not while the live preview's render still lists problems, nor after the data loop reported, nor for a
      // draft no clean preview armed: that publish is refused before any dialog, and the reply said to preview.
      const nudge = held && heldName && approvedPublish && !holdsPublish() && blueprintGate.isArmed(heldName) ? narratedPublishNudge(held, heldName, builderTargets) : null
      if (nudge) {
        recoveryCountRef.current += 1
        setMessages((prev) => prev.map((message) => (message.id === assistantId ? { ...message, text: '↻ One moment — preparing the change request…' } : message)))
        setTimeout(() => sendRef.current?.(nudge, { modality, recovery: true }), 0)
        return
      }
    }

    // Start a guided spotlight tour AFTER applying the proposals, so a navigate/prefill in
    // the same reply has settled the destination page / filled the form before the tour
    // resolves its DOM anchors (an unsettled page would degrade every step to centered).
    // Host-side tour gate: honor a proposed tour ONLY if the user literally asked to be walked through.
    // The prompt says tours are off-by-default, but the model still emits them on direct actions
    // ("install it for me"); the host enforces the rule deterministically (prompts decay across a thread).
    const userAskedForTour = /\b(walk me through|guide me|show me around|walk through)\b/i.test(lastUserTextRef.current)
    if (proposedTour && userAskedForTour) {
      setTour(proposedTour)
      setTourOpen(true)
    }

    // Flagged only HERE, past every trampoline: a turn about to be re-issued (its text replaced by
    // "↻ One moment…", or an ajv-rejected preview self-correcting) is not the answer the person keeps.
    flagClaims(assistantId, cleanedText, { applied: applyTurn, chips, evidence, proposals: [...toolProposals, ...textProposals], toRun })

    // SPEAK-BACK (voice spec §3, FR 73). Here and nowhere else, for three reasons the
    // provider's own code makes structural rather than stylistic:
    //   1. Mid-stream text is `sanitizeChatText(next)` while the FINAL message is REPLACED
    //      with `cleanedText` from parseAgentikoDirectives — different strings. Speaking the
    //      stream would voice words the transcript then retracts.
    //   2. `frame.replace` discards everything streamed so far, and speech cannot be un-said.
    //   3. Every trampoline above RETURNS before this line, so a turn that is about to be
    //      re-issued (its bubble now reading "↻ One moment…") is never spoken; the corrected
    //      turn inherits the modality and is spoken instead.
    // `chips` rides along because the action is NOT in `message.text` — a listener would
    // otherwise never learn the answer proposes changing something (FR 71). The store decides
    // whether anything is actually said: a typed turn is always silent.
    agentikoSpeakBackStore.speakAnswer({ actions: chips, id: assistantId, modality, text: cleanedText })
  }, [apply, beginRun, blueprintGate, blueprintStore, builderTargets, checkLivePreview, config, draftAutosave, endpoint, flagClaims, holdsPublish, oasStore, sessionId, setMessages, trackTurn])

  const applyFrame = useCallback((assistantId: string, frame: AgentikoFrame, modality: TurnModality) => {
    switch (frame.kind) {
      case 'text': {
        // A replace only replaces the piece since the last tool call (turnText.ts), so an answer written before a tool call survives
        // the closing line after it.
        const turn = withFrame(turnTextRef.current.get(assistantId) ?? emptyTurnText(), frame)
        turnTextRef.current.set(assistantId, turn)
        const next = turnTextOf(turn)
        // Keep the RAW text in the buffer (finalize parses directive fences from it), but render a
        // sanitized view so a raw tool-call echo never flashes on screen mid-stream.
        assistantTextRef.current.set(assistantId, next)
        const rendered = sanitizeChatText(next)
        setMessages((prev) => prev.map((message) => (
          message.id === assistantId ? { ...message, lastEventAt: Date.now(), text: rendered } : message
        )))
        break
      }
      case 'session':
        agentikoConversationStore.setContextId(frame.contextId, agent)
        break
      case 'tool_call':
      case 'tool_result':
        if (frame.kind === 'tool_call') {
          turnTextRef.current.set(assistantId, withFrame(turnTextRef.current.get(assistantId) ?? emptyTurnText(), frame))
        }
        if (isPortalTool(frame.name)) {
          portalCallsRef.current.set(assistantId, recordPortalFrame(portalCallsRef.current.get(assistantId) ?? [], frame))
        } else {
          evidenceRef.current.set(assistantId, recordToolFrame(evidenceRef.current.get(assistantId) ?? [], frame))
          publishEvidence(assistantId)
        }
        break
      case 'error':
        assistantTextRef.current.delete(assistantId)
        turnTextRef.current.delete(assistantId)
        portalCallsRef.current.delete(assistantId)
        evidenceRef.current.delete(assistantId)
        setMessages((prev) => prev.map((message) => (
          message.id === assistantId
            ? { ...message, streaming: false, text: `${message.text}\n\n⚠ ${frame.message}`.trim() }
            : message
        )))
        setStreaming(false)
        // Whatever the turn's error says, the rail does not read it for credit: it asks the credit's own source again.
        requestCreditRefresh()
        // A turn answered 401/403 is the AUTHORITATIVE word on whether this user can drive this
        // agent: it is the real request, not a guess about one. The startup probe GETs the A2A
        // base and counts anything but 401/403/502-504 as reachable, so a gateway that answers a
        // bare path while denying the actual turn reads as available and every control stays live
        // — which is what was reported from cmp.krateo.dev. Learning from the turn closes that
        // WITHOUT making the probe stricter, which would have disabled installs whose gateway
        // legitimately 404s a bare GET. The status is read off the frame, never parsed back out
        // of the message: prose is not a control-flow input.
        if (frame.status === 401 || frame.status === 403) { markUnavailable() }
        break
      case 'done':
        void finalize(assistantId, modality)
        break
      case 'require_approval': {
        // kagent paused on a `requireApproval` tool call (task → input-required).
        // Store the pause for the rail card and arm DENY-BY-DEFAULT: an unattended
        // approval self-denies after 5 minutes (via timeoutDenyRef, kept current below).
        approvalRef.current?.governor.dispose()
        const governor = createApprovalGovernor(() => timeoutDenyRef.current(frame.pause))
        approvalRef.current = { governor, pause: frame.pause }
        // Stamped on the turn that paused, so the run timeline renders the approval as ITS step.
        setMessages((prev) => prev.map((message) => (message.id === assistantId ? { ...message, approvalAt: Date.now() } : message)))
        setPendingApproval(frame.pause)
        break
      }
      default:
        break
    }
  }, [agent, finalize, markUnavailable, publishEvidence, setMessages])

  // Send a HITL decision over A2A (the `{decision_type}` DataPart on the paused task —
  // see approval.ts) and stream the agent's continuation into a NEW assistant bubble,
  // stamped with a decision chip so the transcript records what was decided.
  //
  // PROVENANCE — assessed and SKIPPED (deliberately): the W0-3 fabric on this branch
  // (recordProvenance) audits PORTAL writes and requires a BlastRadius (verb + GVR +
  // namespace of the apiserver target) plus an HTTP outcome. A kagent approval carries
  // only {toolName, args}; deriving a GVR/namespace would mean client-side parsing of
  // the manifest string (against the server-side-computation rule, and a fabrication
  // risk), and emitAuditRecord hard-skips records with no resolvable namespace anyway.
  // Forcing the mapping would produce empty/false audit targets — the kagent task
  // history already records the decision server-side. Revisit if the AuditRecord CRD
  // grows a tool-approval action shape.
  const dispatchDecision = useCallback((decision: ApprovalDecision, pause: ApprovalPause, chipLabel: string) => {
    const assistantId = randomId()
    noteDecision(assistantId, decision.type)
    setMessages((prev) => [
      ...prev,
      { actions: [{ label: chipLabel, readOnly: decision.type === 'reject', verb: 'approval' }], createdAt: Date.now(), id: assistantId, role: 'assistant', streaming: true, text: '' },
    ])
    setStreaming(true)
    abortRef.current = transport.respondToApproval(decision, pause, { onFrame: (frame) => applyFrame(assistantId, frame, 'text') })
  }, [applyFrame, noteDecision, setMessages, transport])

  // Keep the governor-timeout path pointing at the CURRENT dispatchDecision (the
  // governor closure is created inside applyFrame and must not go stale).
  useEffect(() => {
    timeoutDenyRef.current = (pause: ApprovalPause) => {
      approvalRef.current = null
      setPendingApproval(null)
      dispatchDecision(
        { reason: 'Auto-denied: no decision within 5 minutes (deny-by-default).', type: 'reject' },
        pause,
        `timed out — denied ${summarizeApprovalTools(pause)}`,
      )
    }
  }, [dispatchDecision])

  // User-driven decision (Approve / Deny / dismiss). The governor's settle() is the
  // single-decision gate: false means the pause was already decided or timed out.
  const resolveApproval = useCallback((decision: ApprovalDecision) => {
    const active = approvalRef.current
    if (!active || !active.governor.settle()) {
      return
    }
    approvalRef.current = null
    setPendingApproval(null)
    const tools = summarizeApprovalTools(active.pause)
    dispatchDecision(decision, active.pause, decision.type === 'approve' ? `approved ${tools}` : `denied ${tools}`)
  }, [dispatchDecision])

  const approvePending = useCallback(() => resolveApproval({ type: 'approve' }), [resolveApproval])
  const denyPending = useCallback(
    () => resolveApproval({ reason: 'Denied by the user in the Agentiko rail.', type: 'reject' }),
    [resolveApproval],
  )

  const send = useCallback((text: string, opts?: { modality?: TurnModality; recovery?: boolean }) => {
    const trimmed = text.trim()
    const recovery = opts?.recovery === true
    // A user turn is blocked while a stream is in flight; an internal recovery turn is NOT (it fires from
    // finalize, right after the errored turn ends, and must be allowed through to correct it).
    if (!trimmed || (streaming && !recovery)) {
      return
    }
    // Only a real user turn (re)sets the trusted "last prompt" used for write-provenance + the tour gate,
    // and refills the recovery budget. A recovery turn must not overwrite the user's audited prompt nor
    // grant itself more retries.
    if (!recovery) {
      lastUserTextRef.current = trimmed
      recoveryCountRef.current = 0
      resetPreviewDataLoop()
      // A NEW USER TURN STOPS SPEECH (FR 75). Not just the ones the keyboard produced: a
      // suggestion chip, a starter prompt and a purely-dictated draft all reach this line
      // without a keystroke, and the chat composer's own onChange cancel never fires for them. The
      // next turn's finalize also cancels, but that is a stream later — far too late to be the
      // barge-in that the answer-still-talking user just asked for by asking something else.
      agentikoSpeakBackStore.cancel()
    }
    // A recovery turn INHERITS the modality of the turn it corrects (passed explicitly by
    // finalize): the human asked once, by voice, and the corrected answer is still the answer to
    // that question. Anything else — including an approval continuation — is a typed turn.
    const modality: TurnModality = opts?.modality ?? 'text'

    // The collector reads the live widget cache and cannot see the held draft; the store is here.
    const heldNow = blueprintStore.get()
    const envelope = withHeldDraft(collect(), heldNow, { previewed: blueprintGate.isArmed(heldDraftIdentity(heldNow)) })
    // A thread opened against another agent keeps its transcript but not its contextId or delta base:
    // that agent's kagent session would refuse this one's writes. Must run before the delta below.
    agentikoConversationStore.bindToAgent(agent)
    const { contextId } = agentikoConversationStore.getSnapshot()
    const baseContext = buildContextDelta(envelope, agentikoConversationStore.getLastEnvelope())
    agentikoConversationStore.setLastEnvelope(envelope)

    const assistantId = randomId()
    const now = Date.now()
    setMessages((prev) => [
      ...prev,
      // A recovery turn carries no user bubble — the user never typed the nudge; they see only the
      // corrected assistant reply that follows the "re-issuing…" note.
      ...(recovery ? [] : [{ createdAt: now, id: randomId(), role: 'user' as const, text: trimmed }]),
      { createdAt: now, id: assistantId, modality, role: 'assistant', streaming: true, text: '' },
    ])
    setStreaming(true)

    abortRef.current = transport.send({ context: baseContext, contextId, sessionId, text: trimmed }, { onFrame: (frame) => applyFrame(assistantId, frame, modality) })
  }, [agent, applyFrame, blueprintGate, blueprintStore, collect, resetPreviewDataLoop, sessionId, setMessages, streaming, transport])

  // Keep the finalize-side recovery trampoline pointing at the CURRENT send closure.
  useEffect(() => { sendRef.current = send }, [send])

  const stop = useCallback(() => {
    // Abort the in-flight stream but keep the thread: the partial assistant answer stays,
    // the session/contextId are untouched (a follow-up continues the same conversation).
    abortRef.current?.()
    abortRef.current = null
    setStreaming(false)
    // Stop means stop: a pending preview-data check sends no follow-up after it.
    resetPreviewDataLoop()
    // Settle any still-streaming bubble so the UI drops the caret and re-enables the chat composer.
    setMessages((prev) => prev.map((message) => (message.streaming ? { ...message, streaming: false } : message)))
  }, [resetPreviewDataLoop, setMessages])

  // Tear down all PER-THREAD, in-flight machinery — shared by newThread (archive-then-reset)
  // and switchToThread (load an archived transcript). Everything here is thread-scoped state
  // that must NOT bleed across a thread boundary; the caller decides what the store does next.
  const teardownThread = useCallback(() => {
    abortRef.current?.()
    abortRef.current = null
    // FR 44: newThread() and switchToThread() abort any capture or upload in flight as
    // well as any speech. A transcript arriving into a thread the user has already left
    // would land in a chat composer that belongs to a different conversation.
    stopVoice()
    // DENY-BY-DEFAULT on thread reset: a pending approval is rejected (fire-and-forget,
    // no-op handlers — the new thread does not render the released task's stream) so
    // the paused kagent task is never left dangling toward an approve.
    // A pause opened from an approval LINK is explicit-only: leaving it here leaves it paused.
    const active = approvalRef.current
    if (active && active.pause.origin !== 'link' && active.governor.settle()) {
      transport.respondToApproval(
        { reason: 'Denied: the user started/switched threads (deny-by-default).', type: 'reject' },
        active.pause,
        { onFrame: () => undefined },
      )
    }
    approvalRef.current = null
    setPendingApproval(null)
    recoveryCountRef.current = 0
    resetPreviewDataLoop()
    setPreviewRender(null)
    assistantTextRef.current.clear()
    turnTextRef.current.clear()
    portalCallsRef.current.clear()
    evidenceRef.current.clear()
    finalizedRef.current.clear()
    setStreaming(false)
    setTour(null)
    setTourOpen(false)
    // Clear any pending form draft and re-key (bump nonce) so the form reverts to base.
    setAgentDraft(null)
    setDraftNonce((nonce) => nonce + 1)
    // The preview GATE is THREAD-scoped — a new thread forgets every
    // recorded preview, so publish is denied again until the draft is re-previewed. That is the
    // deny-by-default posture, and it is entirely carried by the gates.
    blueprintGate.reset()
    oasStore.clear()
    setOasHeld(null)
    // THE DRAFT ITSELF SURVIVES. This used to call `blueprintStore.clear()`, on the grounds that
    // the held draft was "dropped with the conversation that produced them". That was true when
    // every draft came from a conversation. It stopped being true when the builder shipped: a
    // person starts a page, drags widgets into it and binds data without Agentiko involved at
    // all — and then starting a fresh thread silently destroyed the page they were building, with
    // no warning and no undo. Worse, starting a fresh thread is exactly what you are told to do
    // before asking the agent for help, so the advice and the data loss arrived together.
    //
    // Nothing is weakened by keeping the bytes. The gate reset above already denies publish until
    // a re-preview, which is where the security posture actually lives; the draft is visible in
    // the Files tab either way, and the surfaces already offer an explicit Close draft for when
    // someone means to discard it.
  }, [blueprintGate, oasStore, resetPreviewDataLoop, transport])

  const newThread = useCallback(() => {
    teardownThread()
    // Reset the durable conversation store in one shot: empty transcript, fresh session id,
    // cleared A2A contextId, cleared page-context delta base (so the first turn of the new
    // thread sends the full envelope again, not an "Unchanged:" note against the old one).
    // ARCHIVE (not discard) the outgoing thread first when it has a user turn, so a new
    // thread no longer loses the old one — it stays browsable in the rail's history list.
    agentikoConversationStore.archiveAndReset()
  }, [teardownThread])

  // Session history (item P): switch the live view to a previously-archived thread. The
  // store archives the CURRENT thread first (so switching never loses it), then loads the selected
  // transcript for VIEWING (marked `restored`). v1 does NOT live-resume the server A2A session (the
  // next send starts a fresh contextId); the rail's "viewing a past session" hint keeps that honest.
  const switchToThread = useCallback((id: string) => {
    if (id === sessionId) { return }
    teardownThread()
    agentikoConversationStore.loadThread(id)
  }, [sessionId, teardownThread])

  // W4 KOG (FE-K2): hold / drop a pasted OpenAPI document. The text lives ONLY in the
  // provider's store (never in the page-context envelope), mirrored as a byte count.
  const attachOasDocument = useCallback((text: string): OasAttachmentResult => {
    const result = oasStore.set(text)
    // Mirror whatever the store now holds (a rejected over-cap paste keeps a prior hold).
    const held = oasStore.get()
    setOasHeld(held ? { bytes: held.bytes } : null)
    return result
  }, [oasStore])

  const clearOasAttachment = useCallback(() => {
    oasStore.clear()
    setOasHeld(null)
  }, [oasStore])

  // FE-K(edit): an edit to an inspected RestDefinition in the drawer arms nothing any more — a
  // RestDefinition is never written live (frontend#429), so there is no write for it to unlock.

  // A person's draft gets the live render a proposal gets — `apply` IS the `previewPage` verb, so
  // same deps, sandbox carve-out and kernel. Why it matters: see useDraftFileBuses.
  const previewStartedDraft = useCallback((widgets: Record<string, unknown>[], title: string) =>
    apply({ label: `Page preview — ${title}`, verb: 'previewPage', widgets }), [apply])

  // Both held-draft write paths — the Files-tab edit and the builder's add — live in one hook.
  // See useDraftFileBuses for why they are two buses and why `addFile` is separate from updateFile.
  useDraftFileBuses(blueprintStore, blueprintGate, heldDraftIdentity, previewStartedDraft, discardSandbox)
  // A person starting and rendering a chart (the Blueprint Builder) — see useBlueprintAuthoringBuses.
  useBlueprintAuthoringBuses(blueprintStore, blueprintGate, config, sandboxWriter, draftAutosave)
  // The draft record's writer (absent without a sandbox: autosave off) and the thread it came from.
  // And the author's own previews from a tab that died, a day old or more, are removed (previewSweep.ts).
  useSandboxDrafts(blueprintStore, config, draftAutosave, sandboxWriter, sessionId)
  // A person resuming a stored draft or adopting a legacy page set, and the legacy Discard — see useDraftResumeBus.
  useDraftResumeBus(blueprintStore, blueprintGate, { autosave: draftAutosave, sandboxWriter, switchToThread })

  /**
   * PUBLISH, asked for by a person rather than proposed by the model.
   *
   * The same `publishDraft` the verb branch calls, so there is exactly one destination form,
   * one gate evaluation and one file cap — a UI publish that took a shortcut past the gate would
   * be a way to ship un-previewed bytes. `apply` still raises the blast-radius confirm, so this
   * button proposes a write; it does not perform one. The answer (runPersonPublish) carries no
   * denial only when the claim was written — a declined confirm or a refused claim is said as such.
   *
   * The AUTHORSHIP origin is empty and the PROVENANCE actor is `human` — two different records,
   * both honest. No agent session id and no prompt are stamped on the objects, because no model
   * turn produced them; `apply` separately records that a person, not the agent, asked.
   *
   * The moment that confirm is answered goes back on the publish-confirmed bus, before anything is
   * sent: the surface starts its X5 `krateo.page.publish` span THERE, so neither the destination
   * form nor the confirm — a person's dwell — is counted as platform latency (startPagePublish).
   */
  useEffect(() => onPublishRequest(({ id, verb }) => {
    // The bus handler is sync (a listener's return value is ignored); the publish itself is async
    // and self-contained — it ends by emitting its own result rather than resolving to a caller.
    void (async () => {
      const answer = await runPersonPublish(
        {
          apply: (ops) => apply({ label: 'Publish', ops, verb: 'applyResourceSet' }, { actor: 'human' }, { onConfirmed: () => emitPublishConfirmed({ id }) }),
          blueprintGate,
          blueprintStore,
          builderTargets,
          config,
          // markPublished + markPublishCommitted: the record follows the publish.
          ...draftAutosave,
          origin: { prompt: null, sessionId: null },
          track: (claim, onCommitted) => trackPublishStatus(config, claim, setMessages, randomId, onCommitted ? { onCommitted } : {}),
        },
        verb,
      )
      emitPublishResult({ ...answer, id })
    })()
  }), [apply, blueprintGate, blueprintStore, builderTargets, config, draftAutosave, setMessages])

  // A reload dropped the status poll, not the publish: resume what this tab still had in flight.
  useEffect(() => { resumePublishTracking(config, setMessages, randomId) }, [config, setMessages])
  const toggle = useCallback(() => setOpen((prev) => !prev), [])
  const closeTour = useCallback(() => setTourOpen(false), [])
  useAgentikoShortcut(reachable, toggle)

  // The `?agentiko=<contextId>` approval link: a decision a task started by the person's own agent is
  // waiting on, brought here (useApprovalLink.ts). Explicit only: see the thread teardown above.
  useApprovalLink({ access: askAccessOf({ checking, licensed, reachable }), agent, approvalRef, endpoint, newThread, setMessages, setOpen, setPendingApproval })

  // The `?ask=` deep-link (Diagnose / Troubleshoot buttons): licensed and reachable → open the rail
  // and seed one turn; unlicensed or unreachable → open the rail, which says why, and leave the
  // conversation alone (UX-19, #653). All in useAskDeepLink.
  //
  // A FRESH THREAD, and it is not cosmetic. The seed is a self-contained investigation of ONE
  // object ("Diagnose composition X: is it healthy?"), so appending it to whatever conversation
  // happened to be open puts an unrelated transcript above the answer and — worse — sends that
  // transcript along as context, inviting the orchestrator to reason about the previous task.
  // Observed on the demo cluster: clicking Diagnose on a broken composition landed the prompt under a stale
  // page-publish thread, whose half-finished "0/7 committed, 7 pending" output read as the
  // diagnosis having failed.
  //
  // `newThread` ARCHIVES rather than discards (and skips archiving an already-empty thread), so
  // nothing the user had is lost — the previous conversation stays browsable in the rail's
  // history. Both calls are synchronous store writes, and `send` reads the store rather than
  // React state, so the turn lands in the new thread and not the old one.
  useAskDeepLink(askAccessOf({ checking, licensed, reachable }), useCallback((ask: string) => {
    setOpen(true)
    newThread()
    send(ask)
  }, [newThread, send]), useCallback(() => setOpen(true), []))

  // `sessions` is a stable bound-free store method (closes over its own state, no `this`) — passed
  // through directly; it reads the archive lazily each call, re-read on every provider re-render.
  const value = useMemo<AgentikoContextValue>(() => ({
    approvePending, attachOasDocument, availability, checking, clearOasAttachment, closeTour, collect, denyPending, enabled, licensed, messages, newThread, oasAttachment: oasHeld, open, pendingApproval, reachable, restored, retryClaims, send, sessionId, sessions: agentikoConversationStore.sessions, setOpen, stop, streaming, switchToThread, toggle, tour, tourOpen,
  }), [approvePending, attachOasDocument, availability, checking, clearOasAttachment, closeTour, collect, denyPending, enabled, licensed, messages, newThread, oasHeld, open, pendingApproval, reachable, restored, retryClaims, send, sessionId, stop, streaming, switchToThread, toggle, tour, tourOpen])

  return (
    <AgentikoReactContext.Provider value={value}>
      <AgentikoAccess checking={checking} licensed={licensed} open={open} reachable={reachable}>
        <AgentDraftProvider value={{ draft: agentDraft, nonce: draftNonce }}>
          {children}
          {/* Wave-4 preview surface: the read-only preview verbs (previewBlueprint /
            previewPage / previewRestDef) render into this global drawer. */}
          <AgentikoPreviewDrawer />
          {/* The publish-destination form (user-owned owner/repo/base, asked at every publish). */}
          <PublishTargetFormHost />
        </AgentDraftProvider>
      </AgentikoAccess>
    </AgentikoReactContext.Provider>
  )
}

export const useAgentiko = (): AgentikoContextValue => {
  const context = useContext(AgentikoReactContext)
  if (!context) {
    throw new Error('useAgentiko must be used within an AgentikoProvider')
  }
  return context
}
