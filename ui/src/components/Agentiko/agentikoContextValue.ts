/**
 * The value the Agentiko provider publishes, and the React context that carries it. Split from
 * AgentikoProvider.tsx, which holds the state machine that produces it.
 */
import { createContext } from 'react'

import type { PortalTour } from './actionBridge'
import type { ApprovalPause } from './approval'
import type { OasAttachmentResult } from './oasAttachment'
import type { ThreadSummary } from './sessionHistoryStore'
import type { AgentikoMessage, PageContextEnvelope, TurnModality } from './types'
import type { ClaimRetryApi } from './useClaimCheck'

export interface AgentikoContextValue extends ClaimRetryApi {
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

export const AgentikoReactContext = createContext<AgentikoContextValue | null>(null)
