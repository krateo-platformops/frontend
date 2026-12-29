/**
 * Agentiko CONVERSATION STORE — a module-level (singleton) store for the durable
 * transcript + thread identity, decoupled from React component lifetime.
 *
 * WHY THIS EXISTS (the bug it fixes): the transcript used to live in
 * `AgentikoProvider`'s `useState`. The provider is mounted INSIDE the router
 * subtree (`Shell` → `AgentikoProvider`), which until frontend 1.8.75 hung under
 * `<RouterProvider key={routerVersion}>`. Every `routerVersion` bump (each route
 * registration) remounted that whole subtree and reset every `useState` to its initial
 * value, silently WIPING the conversation (reopening the
 * rail showed the empty "Ask Agentiko" state). The page-context header survived
 * because it is re-derived from `window.location` on demand, not held in state — so
 * the rail looked "still alive" while the messages were gone.
 *
 * THE FIX: keep the durable conversation OUT of the remount-fragile subtree. This
 * singleton holds `messages` + the thread identity (`sessionId`, `contextId`); the
 * provider reads it via `useSyncExternalStore` and writes through the setters. On a
 * remount the provider re-subscribes to the SURVIVING store instead of starting from
 * an empty `[]`, so the conversation persists across any remount. (The router is now built
 * once, descendant routes in RoutesProvider.tsx, so route registration no longer remounts the
 * provider; the store still covers every remount that remains.)
 *
 * SESSION HISTORY (item P): the singleton survives a REMOUNT but a true page
 * RELOAD wipes module state, and `newThread()` used to DISCARD the current thread. This
 * store is now backed by localStorage (sessionHistoryStore.ts): every write persists the
 * CURRENT thread (rehydrated on load), and `archiveAndReset()` pushes the current thread
 * onto a bounded archive list BEFORE resetting — so refresh keeps the conversation and a
 * new thread no longer throws the old ones away. `loadThread()` switches the live view to
 * an archived transcript. All persistence is best-effort (try/catch inside the history
 * store): a quota error or disabled storage degrades to the previous in-memory behavior.
 *
 * SCOPE (deliberately minimal): only THREAD-LIFETIME state lives here — the transcript,
 * the thread identity, and the page-context delta base (`lastEnvelope`, which must stay
 * consistent with `contextId` for the same reason; see its doc below). In-flight,
 * per-mount streaming machinery (abort handle, per-turn text/proposal buffers, approval
 * governors) stays as component refs — an in-flight stream is torn down on unmount anyway
 * (the provider's cleanup aborts it), so it must NOT be resurrected from a shared store.
 *
 * No React imports here (pure store); the provider adapts it via useSyncExternalStore.
 */

import { onPersonChange } from '../../utils/signInSession'
import { randomId } from '../../utils/utils'

import { restoreChips } from './legacyChips'
import {
  archiveThread,
  deriveThreadTitle,
  isThreadWorthKeeping,
  loadArchive,
  loadCurrentThread,
  saveCurrentThread,
  summarize,
  type PersistedThread,
  type ThreadSummary,
} from './sessionHistoryStore'
import type { AgentikoMessage, PageContextEnvelope } from './types'

/** A fresh frontend-owned session id (mirrors the provider's previous `newSessionId`). */
const newSessionId = (): string => `s_${randomId()}`

/**
 * The agent a persisted thread with NO `agent` field was opened against. Every thread stored before
 * the field existed was opened with `autopilot`: it was the only orchestrator agent the portal
 * called (nginx `location /autopilot/`, the chart's `/api/a2a/<ns>/autopilot`). So a missing field
 * reads as `autopilot` — such a thread keeps its contextId while the portal still calls `autopilot`,
 * and starts a fresh A2A conversation once it calls another agent. The stored history is kept either
 * way; nothing rewrites old records.
 */
export const LEGACY_THREAD_AGENT = 'autopilot'

/** The agent of a rehydrated thread: a missing field is the legacy default; a non-string one is unknown. */
const persistedAgent = (thread: PersistedThread): string | undefined => {
  // Parsed JSON: the type says string, the browser may hold anything.
  const stored: unknown = thread.agent
  if (stored === undefined) {
    return LEGACY_THREAD_AGENT
  }
  return typeof stored === 'string' ? stored : undefined
}

/** The namespace a persisted thread's agent was in: missing stays missing; a non-string one matches no namespace. */
const persistedNamespace = (thread: PersistedThread): string | undefined => {
  const stored: unknown = thread.agentNamespace
  return stored === undefined || typeof stored === 'string' ? stored : ''
}

/** The durable slice of Agentiko state that must survive a provider remount. */
export interface ConversationState {
  /** The conversation transcript for the current thread. */
  messages: AgentikoMessage[]
  /** Frontend-owned session id (re-issued on newThread). */
  sessionId: string
  /** A2A conversation id assigned by the server on the first turn (thread continuity). */
  contextId: string | undefined
  /**
   * The agent that assigned `contextId` (a2aEndpoint.ts `agentOfA2aBase`). kagent refuses a write
   * to a session another agent owns, so the contextId is sent only to this agent — see
   * `bindToAgent`. Undefined whenever there is no contextId (and for a corrupt stored value, which
   * then matches no agent).
   */
  agent: string | undefined
  /**
   * The namespace of that agent, when the A2A address named one (approvalLink.ts `railNamespaceOf`); undefined
   * behind the same-origin path, and for a thread stored without it.
   */
  agentNamespace?: string | undefined
  /**
   * True when the CURRENT thread was RESTORED from the archive (the user switched to a
   * past session) — v1 loads its transcript for VIEWING. Live-resume of the exact server
   * A2A session is phase-2: continuing a restored thread starts a fresh `contextId` on the
   * next send (see loadThread + the rail's "viewing a past session" hint). Cleared once
   * the user sends a new turn (setContextId) or starts/loads another thread.
   */
  restored: boolean
  /**
   * ms epoch of this thread's last REAL activity (a message actually sent/received) —
   * bumped only by setMessages, never by merely viewing/switching to a thread. Archiving
   * (archiveAndReset / loadThread) must reuse this value rather than stamping Date.now(),
   * or switching away from a thread you only read would bump it to "most recent" and
   * reorder the history list out from under whatever you actually last wrote in.
   */
  updatedAt: number
}

export interface ConversationStore {
  /** Current immutable snapshot (stable reference until a write) — for useSyncExternalStore. */
  getSnapshot: () => ConversationState
  /** Subscribe to changes; returns an unsubscribe. */
  subscribe: (listener: () => void) => () => void
  /** Replace the transcript (value or updater), mirroring React's setState contract. */
  setMessages: (update: AgentikoMessage[] | ((prev: AgentikoMessage[]) => AgentikoMessage[])) => void
  /** Set the server-assigned A2A contextId, with the agent that assigned it. */
  setContextId: (contextId: string | undefined, agent: string, agentNamespace?: string) => void
  /**
   * Call before every send with the agent the turn is addressed to. When the thread's contextId was
   * assigned by a DIFFERENT agent, it is dropped together with the page-context delta base (which
   * describes what that other agent's session was told), so the turn opens a fresh A2A conversation
   * with the full envelope. The transcript and session id stay: the old messages remain on screen as
   * history and the thread carries on, under a new contextId recorded against `agent`.
   */
  bindToAgent: (agent: string, agentNamespace?: string) => void
  /**
   * The page context sent on the PREVIOUS turn, against which the next turn's delta is
   * computed (buildContextDelta: same route + widgets + pageStatus ⇒ a ~22-token
   * "Unchanged:" note instead of the full 380–3,900-token envelope).
   *
   * It lives HERE, not in a provider ref, because it must stay consistent with the
   * `contextId` above: a remount of AgentikoProvider (see the header comment) any component ref to undefined while the surviving contextId keeps
   * the thread open — so a ref would make the next mid-thread turn re-send the FULL envelope as
   * if it were turn 1. Same lifetime as the thread it describes; cleared by reset().
   *
   * Deliberately NOT part of ConversationState: it is write-only from the provider's
   * perspective (read once per send, never rendered), so it must not notify subscribers.
   */
  getLastEnvelope: () => PageContextEnvelope | undefined
  setLastEnvelope: (envelope: PageContextEnvelope | undefined) => void
  /**
   * Start a brand-new thread. If the current thread has at least one user turn it is first
   * ARCHIVED (bounded localStorage list) so it stays browsable — otherwise reset() discards
   * an empty thread. Then: empty transcript, fresh session id, no contextId, no delta base.
   */
  archiveAndReset: () => void
  /** Reset to a brand-new thread WITHOUT archiving (empty/greeting thread). */
  reset: () => void
  /**
   * Switch the live view to a previously-archived thread (by sessionId): its transcript
   * loads as the current thread, marked `restored`. The CURRENT thread is archived first
   * (if worth keeping) so switching never loses it. Returns whether a thread was found.
   */
  loadThread: (sessionId: string) => boolean
  /** The archived thread summaries (newest first) for the rail's history list. */
  sessions: () => ThreadSummary[]
}

/**
 * A transcript read back from storage carries whatever `streaming` flag it was saved with — a page
 * reloaded mid-turn persists its bubble as still streaming. No stream survives a reload or a thread
 * load (the provider's abort handle and frame buffers are per-mount), so such a bubble is a turn that
 * stopped, and leaving the flag on is what made a dead turn look alive in the rail forever.
 */
export const settleRestoredMessages = (messages: AgentikoMessage[]): AgentikoMessage[] => {
  const settled = messages.some((message) => message.streaming)
    ? messages.map((message) => (message.streaming ? { ...message, streaming: false } : message))
    : messages
  // A refusal chip saved before it said so in a field is given the field here, once (legacyChips.ts).
  return settled.map((message) => {
    const actions = restoreChips(message.actions)
    return actions === message.actions ? message : { ...message, actions }
  })
}

/**
 * Create a conversation store. Snapshots are immutable and their reference is stable
 * until the next write, so `useSyncExternalStore` re-renders only on real changes.
 */
export const createConversationStore = (): ConversationStore => {
  // Rehydrate the CURRENT thread from localStorage on construction (page reload); fall
  // back to a fresh empty thread when nothing is persisted / storage is unavailable.
  const rehydrated = loadCurrentThread()
  let state: ConversationState = rehydrated
    ? { agent: rehydrated.contextId === undefined ? undefined : persistedAgent(rehydrated), agentNamespace: rehydrated.contextId === undefined ? undefined : persistedNamespace(rehydrated), contextId: rehydrated.contextId, messages: settleRestoredMessages(rehydrated.messages), restored: false, sessionId: rehydrated.sessionId, updatedAt: rehydrated.updatedAt }
    : { agent: undefined, contextId: undefined, messages: [], restored: false, sessionId: newSessionId(), updatedAt: Date.now() }
  // Outside `state` on purpose: the delta base is not rendered, so writing it must not emit.
  let lastEnvelope: PageContextEnvelope | undefined
  const listeners = new Set<() => void>()

  const emit = (): void => {
    for (const listener of listeners) {
      listener()
    }
  }

  /** Persist the current thread on every state change (best-effort; no-op when empty). */
  const persistCurrent = (): void => {
    saveCurrentThread(
      isThreadWorthKeeping(state.messages)
        ? { agent: state.agent, agentNamespace: state.agentNamespace, contextId: state.contextId, messages: state.messages, sessionId: state.sessionId, title: deriveThreadTitle(state.messages), updatedAt: state.updatedAt }
        : null,
    )
  }

  const set = (next: ConversationState): void => {
    state = next
    persistCurrent()
    emit()
  }

  /** Snapshot the current thread as an archive entry (only when it has a user turn). Reuses
   *  `state.updatedAt` (real last-activity time) rather than Date.now(), so archiving a
   *  thread you only VIEWED — switching away without sending anything — does not bump it
   *  to "most recent" and reorder the history list. */
  const currentAsThread = (): PersistedThread | null => {
    if (!isThreadWorthKeeping(state.messages)) {
      return null
    }
    return { agent: state.agent, agentNamespace: state.agentNamespace, contextId: state.contextId, messages: state.messages, sessionId: state.sessionId, title: deriveThreadTitle(state.messages), updatedAt: state.updatedAt }
  }

  const freshState = (): ConversationState => ({ agent: undefined, agentNamespace: undefined, contextId: undefined, messages: [], restored: false, sessionId: newSessionId(), updatedAt: Date.now() })

  return {
    archiveAndReset: () => {
      const thread = currentAsThread()
      if (thread) {
        archiveThread(thread)
      }
      lastEnvelope = undefined
      set(freshState())
    },
    bindToAgent: (agent, agentNamespace) => {
      // Another namespace only when both are known: the same-origin path and an older record name none.
      const moved = agentNamespace !== undefined && state.agentNamespace !== undefined && state.agentNamespace !== agentNamespace
      if (state.contextId === undefined || (state.agent === agent && !moved)) {
        return
      }
      lastEnvelope = undefined
      set({ ...state, agent: undefined, agentNamespace: undefined, contextId: undefined })
    },
    getLastEnvelope: () => lastEnvelope,
    getSnapshot: () => state,
    loadThread: (sessionId) => {
      const target = loadArchive().find((thread) => thread.sessionId === sessionId)
      if (!target) {
        return false
      }
      // Archive the CURRENT thread first so switching away never loses it.
      const current = currentAsThread()
      if (current && current.sessionId !== sessionId) {
        archiveThread(current)
      }
      lastEnvelope = undefined
      // Load the archived transcript for VIEWING. contextId is intentionally dropped — v1 does
      // NOT resume the server A2A session (phase-2); the next send starts a fresh contextId.
      // updatedAt carries over from the archive entry (not Date.now()) — merely opening a past
      // thread to read it must not make it look freshly active.
      set({ agent: undefined, agentNamespace: undefined, contextId: undefined, messages: settleRestoredMessages(target.messages), restored: true, sessionId: target.sessionId, updatedAt: target.updatedAt })
      return true
    },
    reset: () => {
      lastEnvelope = undefined
      set(freshState())
    },
    sessions: () => summarize(loadArchive()),
    setContextId: (contextId, agent, agentNamespace) => {
      const owner = contextId === undefined ? undefined : agent
      const ownerNamespace = contextId === undefined ? undefined : agentNamespace
      if (contextId === state.contextId && owner === state.agent && ownerNamespace === state.agentNamespace && !state.restored) { return }
      // A server contextId assignment means a live turn is under way — the thread is no
      // longer merely "restored for viewing", so clear the hint.
      set({ ...state, agent: owner, agentNamespace: ownerNamespace, contextId, restored: false })
    },
    setLastEnvelope: (envelope) => { lastEnvelope = envelope },
    setMessages: (update) => {
      const next = typeof update === 'function' ? update(state.messages) : update
      if (next === state.messages) { return }
      // The one true source of "activity": a message was actually appended/edited, so this
      // is the only setter that bumps updatedAt to now.
      set({ ...state, messages: next, updatedAt: Date.now() })
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

/**
 * The app-wide singleton. Lives at module scope, so it OUTLIVES any
 * AgentikoProvider remount (that is the whole point). One rail per app → one store.
 */
export const agentikoConversationStore = createConversationStore()

// Another person signing in on this browser must not read this person's conversation (utils/signInSession.ts).
onPersonChange(() => { agentikoConversationStore.reset() })
