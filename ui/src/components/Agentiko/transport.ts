/**
 * Transport (components 4 & 5). Two implementations behind the `AgentikoTransport`
 * seam:
 *
 *   - `createKagentTransport(baseUrl)` — POSTs a turn to the deployed kagent
 *     orchestrator's A2A endpoint, carrying the user's portal Bearer (NEVER an LLM
 *     key in the browser), and streams the reply. The exact wire shape is the
 *     Phase-0 LIVE spike (ingress/CORS/Bearer + frame types must be confirmed
 *     against the running kagent with an authenticated session); the SSE parser
 *     here is deliberately defensive across the plausible ADK/A2A shapes so the
 *     spike is a small tweak, not a rewrite. Marked TODO where it must be verified.
 *
 *   - `createEchoTransport()` — a local stub that streams a canned reply so the
 *     rail is exercisable before the live handshake is wired. Clearly labelled in
 *     its output so it is never mistaken for a real answer.
 *
 * GOVERNING INVARIANT: the transport is read-only plumbing. It carries text and
 * tool frames, among them the portal tool calls the provider runs (portalTools.ts) —
 * it never itself mutates the cluster.
 */

import { t } from '../../i18n'
import { withA2aMethod } from '../../otel/spanContract'
import { getAccessToken } from '../../utils/getAccessToken'
import { randomId } from '../../utils/utils'

import { a2aUrl } from './a2aEndpoint'
import type { ApprovalDecision, ApprovalPause } from './approval'
import { buildDecisionMessage, parseApprovalPause } from './approval'
import { readToolPart } from './evidence'
import type { AgentikoSendRequest, AgentikoStreamHandlers, AgentikoTransport } from './types'

// ────────────────────────────────────────────────────────────────────────────
// kagent A2A transport
// ────────────────────────────────────────────────────────────────────────────

/**
 * The kagent A2A endpoint. `baseUrl` is the FULL agent A2A URL, same-origin via the
 * nginx `/autopilot/` proxy, e.g.
 *   /autopilot  ->  /api/a2a/<namespace>/<agent-name>
 * We POST a JSON-RPC `message/stream` to it (trailing slash), and it streams SSE of
 * `status-update` results (A2A protocol 0.3). Built in a2aEndpoint.ts, beside the derivation
 * of the agent this URL reaches, so the two read the same value.
 */
const buildA2aUrl = a2aUrl

/** The portal Bearer, as a header pair (empty when no session is stored — dev/echo).
 * Mandatory in practice: the gateway validates it and applies per-user RBAC, and the
 * kagent controller (`trusted-proxy`) 401s a request that carries no token. */
export const a2aAuthHeader = (): Record<string, string> => {
  try {
    return { Authorization: `Bearer ${getAccessToken()}` }
  } catch {
    return {}
  }
}

/**
 * One JSON-RPC request: its serialized body and the method it names, built together so the two
 * cannot disagree. The method is what the request's `krateo.agentiko.a2a` span records
 * (`withA2aMethod`), and it must be the method the body actually carries.
 */
interface RpcRequest {
  body: string
  method: string
}

const rpcRequest = (method: string, params: Record<string, unknown>): RpcRequest => ({
  body: JSON.stringify({ id: 1, jsonrpc: '2.0', method, params }),
  method,
})

/**
 * POST one JSON-RPC request to the A2A endpoint. The `fetch` runs with the request's method on the
 * active context, so the browser span the fetch instrumentation creates for it — exported as
 * `krateo.agentiko.a2a` (otel/spanContract.ts) — records which call it measures. The body is never
 * read for that: it is the user's message.
 */
const postRpc = (baseUrl: string, request: RpcRequest, accept: string, signal: AbortSignal): Promise<Response> =>
  withA2aMethod(request.method, () => fetch(buildA2aUrl(baseUrl), {
    body: request.body,
    // Header rebuilt per call so a resubscribe carries a refreshed token.
    headers: { Accept: accept, 'Content-Type': 'application/json', ...a2aAuthHeader() },
    method: 'POST',
    signal,
  }))

/**
 * JSON-RPC `message/stream` request. The redacted page-context fence rides ahead of
 * the user text inside the message. `contextId` continues an existing A2A thread
 * (omitted on the first turn → the server assigns one, surfaced back as a `session`
 * frame). A fresh `messageId` per turn.
 */
const buildRequest = (request: AgentikoSendRequest): RpcRequest => {
  const message: Record<string, unknown> = {
    kind: 'message',
    messageId: randomId(),
    parts: [{ kind: 'text', text: `${request.context}\n\n${request.text}` }],
    role: 'user',
  }
  if (request.contextId) {
    message.contextId = request.contextId
  }
  return rpcRequest('message/stream', { message })
}

const asRecord = (value: unknown): Record<string, unknown> | undefined =>
  (value && typeof value === 'object' ? (value as Record<string, unknown>) : undefined)

/**
 * The friendly notice shown in place of a raw upstream rate-limit dump. The AI provider
 * (Gemini/Vertex) intermittently 429s the whole orchestrator turn; kagent surfaces that as a
 * JSON-RPC error (or an HTTP 429), whose message is the provider's raw JSON — e.g.
 *   429 Too Many Requests. {'message':'{ "error": { "code": 429, "status": "RESOURCE_EXHAUSTED" … } }'}
 * That is unreadable AND misleading (it reads like a broken agent). This is a transient quota
 * limit, not an auth or config failure, so the honest, actionable message is "retry in a moment".
 */
export const rateLimitMessage = (): string => t('app.agentiko.transport.rate-limited')

/**
 * Detect a provider rate-limit / quota-exhausted signal in a raw error string, robustly across the
 * shapes it arrives in (a JSON-RPC error message, an HTTP status line, or embedded provider JSON):
 * an HTTP 429, a "Too Many Requests" reason phrase, or Google's `RESOURCE_EXHAUSTED` status. Returns
 * the friendly notice when matched, else `null` so every OTHER error passes through untouched. Pure.
 *
 * The `429` match is anchored to a rate-limit-shaped context (a code/status field or the reason
 * phrase) so a stray "429" inside unrelated prose (e.g. a resource named `svc-429`) is NOT swallowed.
 */
export const rateLimitNotice = (raw: string | undefined): string | null => {
  if (!raw) {
    return null
  }
  const hasResourceExhausted = /RESOURCE_EXHAUSTED/i.test(raw)
  const hasTooManyRequests = /too\s+many\s+requests/i.test(raw)
  // A 429 only counts as rate-limiting when it reads as a status/code (or sits beside the reason
  // phrase), not as a bare number that happens to appear somewhere in the text.
  const has429 = /(?:^|\b)429\b(?![.\d])/.test(raw)
    && (/["']?(?:code|status)["']?\s*[:=]\s*["']?429\b/i.test(raw) || hasTooManyRequests)
  return hasResourceExhausted || hasTooManyRequests || has429 ? rateLimitMessage() : null
}

/** Per-stream state carried across SSE events (so `session` fires once). */
interface KagentStreamState {
  contextSent: boolean
  /** Set when the task ended as failed, rejected, canceled or auth-required: what the stream sends after it is ignored. */
  ended?: boolean
  /** Set once a `done` frame is emitted (from a `completed`/`final` event) so the
   * stream-close fallback in `run()` doesn't emit a SECOND `done` — a duplicate would
   * re-run the provider's finalize and wipe the rendered answer. */
  done: boolean
  /** The A2A task id seen on this stream (the initial `task` result's `id`, or any
   * `status-update`'s `taskId`) — an approval RESPONSE must target this task. */
  taskId?: string
}

/**
 * Shown when the stream ends before any answer arrived and the task could not be recovered. The
 * turn usually IS still running server-side, so this must read as a lost connection, not as a
 * failed agent — an empty bubble (the pre-fix behaviour) reads as "the agent had nothing to say".
 */
export const streamLostNotice = (): string => t('app.agentiko.transport.stream-lost')

/** The sentence for a turn the agent ended as FAILED (the model call was refused, the task crashed): never the agent's own text, which is the raw error. */
export const turnFailedNotice = (): string => t('app.agentiko.transport.turn-failed')

/** Text of a part list, ignoring tool DataParts. Used by the `tasks/get` recovery, which must not
 *  re-emit tool frames the live stream already delivered. */
const textFromParts = (parts: unknown[]): string => {
  let text = ''
  for (const part of parts) {
    if (readToolPart(part)) {
      continue
    }
    const value = asRecord(part)?.text
    if (typeof value === 'string') {
      text += value
    }
  }
  return text
}

/**
 * Last-resort recovery: fetch the task and read the answer out of it. A2A `tasks/get` returns the
 * stored task, whose `artifacts` carry the authoritative output (the same content the
 * `artifact-update` frames stream). Returns undefined when the task is unreachable or has not
 * produced its answer yet, so the caller can say so instead of finalizing blank.
 */
const fetchTaskText = async (baseUrl: string, taskId: string, signal: AbortSignal): Promise<{ failed?: boolean; text?: string } | undefined> => {
  try {
    const response = await postRpc(baseUrl, rpcRequest('tasks/get', { id: taskId }), 'application/json', signal)
    if (!response.ok) {
      return undefined
    }
    const result = asRecord(asRecord(await response.json())?.result)
    const artifacts = Array.isArray(result?.artifacts) ? result.artifacts : []
    let text = ''
    for (const artifact of artifacts) {
      const parts = asRecord(artifact)?.parts
      if (Array.isArray(parts)) {
        text += textFromParts(parts)
      }
    }
    // A task that FAILED has no answer: its status message is the error, which is never shown as one.
    if (['failed', 'rejected'].includes(String(asRecord(result?.status)?.state))) {
      return { failed: true, ...(text ? { text } : {}) }
    }
    if (text) {
      return { text }
    }
    // Some turns put the answer in the terminal status message instead of an artifact.
    const message = asRecord(asRecord(result?.status)?.message)
    const fromStatus = Array.isArray(message?.parts) ? textFromParts(message.parts) : ''
    return fromStatus ? { text: fromStatus } : undefined
  } catch {
    return undefined
  }
}

/**
 * Forward one message's parts in their order and return the text after its last tool part. A tool part ends the text before it, which is
 * handed to `flush` first: the text a model writes before a tool call reaches the reader before that call, so the turn's pieces (the
 * text between tool calls, see turnText.ts) are told apart.
 */
const emitParts = (parts: unknown[], handlers: AgentikoStreamHandlers, flush: (text: string) => void): string => {
  let text = ''
  for (const part of parts) {
    const tool = readToolPart(part)
    if (tool) {
      if (text) {
        flush(text)
        text = ''
      }
      if (tool.type === 'call') {
        handlers.onFrame({ args: tool.args, id: tool.id, kind: 'tool_call', name: tool.name })
      } else {
        handlers.onFrame({ id: tool.id, isError: tool.isError, kind: 'tool_result', name: tool.name, output: tool.output, sessionId: tool.sessionId })
      }
    } else {
      const value = asRecord(part)?.text
      if (typeof value === 'string') {
        text += value
      }
    }
  }
  return text
}

/**
 * Translate one A2A JSON-RPC payload into 0..n normalized frames:
 *   - `result.contextId` → a one-time `session` frame (thread continuity)
 *   - `status.message` with `role: 'agent'` → text: `kagent_adk_partial: true`
 *     appends a streamed chunk; `false` REPLACES with the authoritative full text;
 *     tool DataParts surface as `tool_call`/`tool_result`
 *   - `result.final === true` / state `completed` → `done`
 *   - state `failed` → one `error` (our sentence, never the agent's text), no `done`
 *   - a top-level JSON-RPC `error` → `error`
 * User-role echoes and status-only updates produce nothing.
 */
const handleKagentPayload = (
  payload: unknown,
  handlers: AgentikoStreamHandlers,
  state: KagentStreamState,
): void => {
  const root = asRecord(payload)
  if (!root) {
    return
  }
  const rpcError = asRecord(root.error)
  if (rpcError && typeof rpcError.message === 'string') {
    const friendly = rateLimitNotice(rpcError.message)
    if (friendly) {
      // Keep the raw provider dump in the console (the only raw-detail sink the transport has) so a
      // support/debug session can still read it, but never render it in the chat bubble.
      console.warn('[agentiko] provider rate-limited:', rpcError.message)
    }
    // The sentence is plain; the agent's own words are the technical detail, shown only behind Details.
    // The error's own text can carry what the provider returned (the model's address, a header, a token), so it is neither shown
    // nor logged: only its numeric code goes behind Details.
    handlers.onFrame(friendly ? { kind: 'error', message: friendly } : { ...(typeof rpcError.code === 'number' ? { details: `${rpcError.code}` } : {}), kind: 'error', message: turnFailedNotice() })
    return
  }
  const result = asRecord(root.result)
  if (!result || state.ended) {
    return
  }

  if (!state.contextSent && typeof result.contextId === 'string') {
    state.contextSent = true
    handlers.onFrame({ contextId: result.contextId, kind: 'session' })
  }

  // Track the task id across the stream: the initial `task` result carries it as `id`,
  // subsequent `status-update`s as `taskId`. An `input-required` pause must be answered
  // on THIS task, so the approval frame below needs it even when its own event omits it.
  if (typeof result.taskId === 'string') {
    state.taskId = result.taskId
  } else if (result.kind === 'task' && typeof result.id === 'string') {
    state.taskId = result.id
  }

  const status = asRecord(result.status)
  // A FAILED task (kagent reports a refused model call this way: state `failed`, `final`, the raw error as the agent's text) is the turn's own
  // failure: one error frame with our sentence, and no `done` after it. The agent's text is the error (it names the model's address), so it is
  // neither shown nor logged; what had streamed before stays.
  if (status?.state === 'failed' || status?.state === 'rejected') {
    state.done = true
    state.ended = true
    handlers.onFrame({ kind: 'error', message: turnFailedNotice() })
    return
  }
  // A CANCELED task is not an error: what had arrived stays, and the notice says it was stopped (with Try again).
  // An `auth-required` task (only an agent on another runtime sends it) needs a sign-in this portal cannot give: the turn ends like a canceled
  // one, with a sentence and no Try again (it would only lead to the same place). Whether or not `final` is set, what comes after is ignored.
  if (status?.state === 'auth-required') {
    state.done = true
    state.ended = true
    handlers.onFrame({ brokeOff: true, kind: 'error', message: t('app.agentiko.transport.sign-in-needed'), noRetry: true })
    return
  }
  if (status?.state === 'canceled') {
    state.done = true
    state.ended = true
    handlers.onFrame({ brokeOff: true, kind: 'error', message: t('app.agentiko.transport.stopped') })
    return
  }
  const message = asRecord(status?.message)
  if (message && message.role === 'agent' && Array.isArray(message.parts)) {
    const partial = asRecord(message.metadata)?.kagent_adk_partial
    const sendText = (text: string) => handlers.onFrame({ delta: text, kind: 'text', replace: partial === false })
    const text = emitParts(message.parts, handlers, sendText)
    if (text) {
      sendText(text)
    }
  }

  // A2A `artifact-update` carries the AUTHORITATIVE full output. The ADK emits it
  // alongside (or, for some turns, INSTEAD of) the streamed `status-update` agent
  // text — so without this branch a turn whose answer arrives only as an artifact
  // renders an empty bubble (verified live: the answer was in `result.artifact`,
  // never in `status.message`). Treat it as the definitive text and REPLACE whatever
  // the status stream accumulated (identical when both fire; recovers the answer when
  // the status stream was empty). Tool parts still surface as tool frames.
  const artifact = asRecord(result.artifact)
  if (artifact && Array.isArray(artifact.parts)) {
    const sendArtifact = (text: string) => handlers.onFrame({ artifact: true, delta: text, kind: 'text' })
    const artifactText = emitParts(artifact.parts, handlers, sendArtifact)
    if (artifactText) {
      sendArtifact(artifactText)
    }
  }

  // kagent HITL pause: a tool with `requireApproval` flipped the task to
  // `input-required` (final=true) with `adk_request_confirmation` DataParts in the
  // status message. Surface it BEFORE the `done` below so the provider stores the
  // pending approval, then still finalize the streamed text (the turn IS over —
  // the resume is a separate decision stream via `respondToApproval`).
  if (status?.state === 'input-required') {
    const pause = parseApprovalPause(result, state.taskId)
    if (pause) {
      handlers.onFrame({ kind: 'require_approval', pause })
    }
  }

  if (result.final === true || status?.state === 'completed') {
    state.done = true
    handlers.onFrame({ kind: 'done' })
  }
}

/** Name the gateway's two auth statuses — otherwise they read as a broken agent. */
const describeHttpFailure = (status: number): string => {
  if (status === 401) {
    return t('app.agentiko.transport.http-401')
  }
  if (status === 403) {
    return t('app.agentiko.transport.http-403')
  }
  // A rate-limit can also surface as an HTTP 429 at the gateway (not just an in-band JSON-RPC error).
  if (status === 429) {
    return rateLimitMessage()
  }
  // A request the gateway refused for what it said (400, 404, 422 ...) gets the same answer when asked again: no "try again", no button.
  if (status >= 400 && status < 500 && status !== 408) {
    return t('app.agentiko.transport.http-rejected')
  }
  return t('app.agentiko.transport.http-failed', { status })
}

const retryable = (status: number): boolean => status < 400 || status >= 500 || status === 408 || status === 429 || status === 401

/** Pull complete SSE events out of a rolling buffer, returning [events, remainder]. */
const drainSseEvents = (buffer: string): { events: string[]; rest: string } => {
  const events: string[] = []
  let rest = buffer
  let boundary = rest.indexOf('\n\n')
  while (boundary !== -1) {
    events.push(rest.slice(0, boundary))
    rest = rest.slice(boundary + 2)
    boundary = rest.indexOf('\n\n')
  }
  return { events, rest }
}

/** Extract the JSON string from an SSE event block's `data:` lines. */
const dataFromEvent = (event: string): string | null => {
  const lines = event.split('\n')
  const dataLines = lines
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trimStart())
  if (!dataLines.length) {
    return null
  }
  return dataLines.join('\n')
}

/** Parse one SSE event block and forward its frames. */
const processSseEvent = (event: string, handlers: AgentikoStreamHandlers, state: KagentStreamState): void => {
  const data = dataFromEvent(event)
  if (!data || data === '[DONE]') {
    return
  }
  try {
    handleKagentPayload(JSON.parse(data), handlers, state)
  } catch {
    // Non-JSON keepalive/comment line — ignore.
  }
}

/**
 * POST one JSON-RPC body to the A2A endpoint and pump its SSE reply through
 * `handleKagentPayload`. Shared by `send` (a user turn) and `respondToApproval`
 * (a HITL decision resuming a paused task) — identical streaming semantics, only
 * the request body and initial state differ. Returns the abort function.
 */
const streamJsonRpc = (
  baseUrl: string,
  initial: RpcRequest,
  handlers: AgentikoStreamHandlers,
  state: KagentStreamState,
): (() => void) => {
  const controller = new AbortController()

  // #106: a premature SSE close leaves the task running server-side, so re-attach to the SAME task
  // via A2A `tasks/resubscribe` and keep pumping until a terminal frame arrives. Bounded so a
  // dead/absent task still finalizes.
  //
  // Resubscribe is not universally available (some kagent builds answer it with a JSON-RPC error),
  // so it is one of three recovery steps, not the only one: resubscribe -> `tasks/get` -> say the
  // connection was lost. The turn must never finalize as a silent empty bubble, which reads as
  // "the agent had nothing to say" when the real answer exists and simply could not be delivered.
  const MAX_RESUBSCRIBES = 30

  const run = async (): Promise<void> => {
    let request = initial
    let attempt = 0
    let errorThisAttempt = false
    let sawText = false
    // Observe frames so the reconnect logic can tell a JSON-RPC error (stop) from a bare stream drop
    // (resume). An error raised by a RESUBSCRIBE is recorded but NOT forwarded: it describes our own
    // recovery plumbing, not the user's turn, and the raw JSON-RPC dump is noise in a chat bubble.
    const observed: AgentikoStreamHandlers = {
      ...handlers,
      onFrame: (frame) => {
        if (frame.kind === 'error') {
          errorThisAttempt = true
          if (attempt > 0) {
            return
          }
        }
        if (frame.kind === 'text' && frame.delta) {
          sawText = true
        }
        handlers.onFrame(frame)
      },
    }

    for (; ; attempt += 1) {
      errorThisAttempt = false
      let response: Response
      try {
        // eslint-disable-next-line no-await-in-loop -- reconnect attempts are inherently sequential
        response = await postRpc(baseUrl, request, 'text/event-stream', controller.signal)
      } catch (error) {
        if (controller.signal.aborted) {
          return
        }
        // The browser's own word for it ("Failed to fetch") says nothing to the person: it is our sentence, the cause stays in the console.
        console.warn('[agentiko] request failed:', error)
        observed.onFrame({ kind: 'error', message: t('app.agentiko.transport.unreachable') })
        return
      }

      if (!response.ok || !response.body) {
        observed.onFrame({ ...(retryable(response.status) ? {} : { details: `${response.status}`, noRetry: true }), kind: 'error', message: describeHttpFailure(response.status), status: response.status })
        return
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      try {
        for (;;) {
          // eslint-disable-next-line no-await-in-loop -- sequential stream reads are inherent to SSE
          const { done, value } = await reader.read()
          if (done) {
            break
          }
          buffer += decoder.decode(value, { stream: true })
          const { events, rest } = drainSseEvents(buffer)
          buffer = rest
          events.forEach((event) => processSseEvent(event, observed, state))
        }
      } catch (error) {
        // A mid-stream drop is exactly the #106 case → fall through to the reconnect decision rather than
        // surfacing a transient error. A hard abort (unmount) ends here.
        if (controller.signal.aborted) {
          return
        }
        void error
      }

      // Completed or aborted → stop (nothing to resume).
      if (state.done || controller.signal.aborted) {
        return
      }
      // An error on the FIRST attempt is the turn's own failure: already shown, nothing to recover.
      if (errorThisAttempt && attempt === 0) {
        observed.onFrame({ kind: 'done' })
        return
      }
      // Premature close before completion: resume the still-running task if we know its id. A
      // resubscribe that errored is not retried — that method is unavailable here.
      if (!errorThisAttempt && state.taskId && attempt < MAX_RESUBSCRIBES) {
        request = rpcRequest('tasks/resubscribe', { id: state.taskId })
        continue
      }
      // Streaming is exhausted. The task may have finished while we were disconnected, so ask for it.
      if (state.taskId) {
        // eslint-disable-next-line no-await-in-loop -- terminal recovery step, runs at most once
        const recovered = await fetchTaskText(baseUrl, state.taskId, controller.signal)
        if (controller.signal.aborted) {
          return
        }
        if (recovered?.failed) {
          handlers.onFrame({ kind: 'error', message: turnFailedNotice() })
          return
        }
        if (recovered?.text) {
          observed.onFrame({ delta: recovered.text, kind: 'text', replace: true })
          observed.onFrame({ kind: 'done' })
          return
        }
      }
      // Nothing arrived and nothing could be recovered: say so rather than finalizing blank.
      // Something did arrive but the turn never ended: say that it broke off, so what is shown is not read as the whole answer.
      handlers.onFrame(sawText ? { brokeOff: true, kind: 'error', message: t('app.agentiko.transport.broke-off') } : { kind: 'error', message: streamLostNotice() })
      observed.onFrame({ kind: 'done' })
      return
    }
  }

  void run()
  return () => controller.abort()
}

export const createKagentTransport = (baseUrl: string): AgentikoTransport => ({
  // Resume a paused (`input-required`) task with the human's decision: the documented
  // response is a `user` message on the SAME taskId/contextId whose first part is the
  // `{decision_type: approve|reject}` DataPart (see approval.ts). The agent's
  // continuation streams back through the same normalized frames.
  respondToApproval: (decision: ApprovalDecision, pause: ApprovalPause, handlers: AgentikoStreamHandlers): (() => void) => {
    const request = rpcRequest('message/stream', { message: buildDecisionMessage(decision, pause, randomId()) })
    // `contextSent: true` — the thread's contextId is already known to the provider;
    // re-emitting a `session` frame here would be redundant.
    return streamJsonRpc(baseUrl, request, handlers, { contextSent: true, done: false, taskId: pause.taskId })
  },
  send: (request: AgentikoSendRequest, handlers: AgentikoStreamHandlers): (() => void) =>
    streamJsonRpc(baseUrl, buildRequest(request), handlers, { contextSent: false, done: false }),
})

// ────────────────────────────────────────────────────────────────────────────
// Local echo transport (dev stub, no backend)
// ────────────────────────────────────────────────────────────────────────────

// The dev stub also demonstrates the Phase-2 driving channel: it emits a fenced
// `portal-action` block, which the bridge strips from the text and auto-applies
// (navigates) — exactly how the real orchestrator will propose once prompted.
const ECHO_REPLY = [
  'Local echo (no live backend) — I drafted the form. Review the fields and press Create when ready.',
  '',
  '```portal-action',
  '{"verb":"prefillForm","values":{"name":"demo-agentiko","namespace":"krateo-system"},"label":"drafted the create form"}',
  '```',
  '```portal-suggest',
  '["Change the name", "Explain these fields", "Cancel"]',
  '```',
].join('\n')

const ECHO_CHUNK = 48

// Dev exercise for the Phase-2 HITL surface: an "apply/delete/scale/hitl" prompt makes
// the echo stub pause with a fake `k8s_apply_manifest` approval (same ApprovalPause
// shape the kagent transport parses), so the card + deny-by-default paths are
// clickable with no backend. Clearly labelled as the local stub.
const ECHO_APPROVAL_TRIGGER = /\b(apply|delete|scale|hitl)\b/i

const ECHO_APPROVAL_PAUSE: ApprovalPause = {
  contextId: 'echo-ctx',
  requests: [{
    agentName: 'snowplow-agent',
    argumentsPreview: 'apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: demo-agentiko\n  namespace: krateo-system\ndata:\n  greeting: hello',
    requestId: 'echo-confirm-1',
    toolCallId: 'echo-call-1',
    toolName: 'k8s_apply_manifest',
  }],
  taskId: 'echo-task-1',
}

/** Stream `text` in fixed-size character chunks, then run `finish`. Returns the abort fn. */
const streamEchoText = (text: string, handlers: AgentikoStreamHandlers, finish: () => void): (() => void) => {
  const chunks = Math.ceil(text.length / ECHO_CHUNK)
  let cancelled = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let index = 0

  // Recursive scheduler (not a loop) so the closure is declared once; chunks by
  // characters (not words) so newlines in the fenced block survive.
  const step = (): void => {
    if (cancelled) {
      return
    }
    handlers.onFrame({ delta: text.slice(index * ECHO_CHUNK, (index + 1) * ECHO_CHUNK), kind: 'text' })
    index += 1
    if (index < chunks) {
      timer = setTimeout(step, 25)
    } else {
      finish()
    }
  }
  timer = setTimeout(step, 25)

  return () => {
    cancelled = true
    if (timer) {
      clearTimeout(timer)
    }
  }
}

export const createEchoTransport = (): AgentikoTransport => ({
  respondToApproval: (decision: ApprovalDecision, _pause: ApprovalPause, handlers: AgentikoStreamHandlers): (() => void) => {
    const text = decision.type === 'approve'
      ? 'Local echo (no live backend) — approval delivered; a real agent would now run the tool and stream its result.'
      : 'Local echo (no live backend) — denial delivered; a real agent would now conclude without running the tool.'
    return streamEchoText(text, handlers, () => handlers.onFrame({ kind: 'done' }))
  },
  send: (request: AgentikoSendRequest, handlers: AgentikoStreamHandlers): (() => void) => {
    if (ECHO_APPROVAL_TRIGGER.test(request.text)) {
      const text = 'Local echo (no live backend) — this write needs your approval. Review the manifest below.'
      return streamEchoText(text, handlers, () => {
        handlers.onFrame({ kind: 'require_approval', pause: ECHO_APPROVAL_PAUSE })
        handlers.onFrame({ kind: 'done' })
      })
    }
    return streamEchoText(ECHO_REPLY, handlers, () => handlers.onFrame({ kind: 'done' }))
  },
})
