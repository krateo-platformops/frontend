/**
 * Transport ↔ frame glue. The payloads are verbatim shapes captured off the live kagent 0.9.12
 * A2A stream, so this locks the mapping the Evidence panel depends on — tool DataParts became
 * frames only after the dead `functionCall` branch was replaced, and nothing else asserts it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createKagentTransport, rateLimitMessage, rateLimitNotice, streamLostNotice, turnFailedNotice } from './transport'
import type { AgentikoFrame } from './types'

const sseBody = (events: unknown[]): string =>
  events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('')

/** A one-chunk ReadableStream reader, which is all the transport uses of a Response. */
const stubFetch = (body: string) => {
  const chunk = new TextEncoder().encode(body)
  let sent = false
  const read = () => {
    if (sent) {
      return Promise.resolve({ done: true, value: undefined })
    }
    sent = true
    return Promise.resolve({ done: false, value: chunk })
  }
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ body: { getReader: () => ({ read }) }, ok: true })))
}

const dataPart = (data: Record<string, unknown>, type: string) => ({
  data,
  kind: 'data',
  metadata: { adk_type: type },
})

const agentMessage = (parts: unknown[]) => ({
  result: { kind: 'status-update', status: { message: { parts, role: 'agent' }, state: 'working' }, taskId: 'task-1' },
})

const collect = async (events: unknown[]): Promise<AgentikoFrame[]> => {
  stubFetch(sseBody(events))
  const frames: AgentikoFrame[] = []
  createKagentTransport('/autopilot').send(
    { context: '<page_context/>', sessionId: 's1', text: 'which env vars?' },
    { onFrame: (frame) => frames.push(frame) },
  )
  await vi.waitFor(() => expect(frames.some((frame) => frame.kind === 'done')).toBe(true))
  return frames
}

afterEach(() => vi.unstubAllGlobals())

describe('tool DataParts become tool frames', () => {
  it('surfaces a call with its arguments and the result it is merged on', async () => {
    const frames = await collect([
      agentMessage([dataPart({ args: { path: 'main.go', repo: 'core-provider' }, id: 'call_1', name: 'read_repo_file' }, 'function_call')]),
      agentMessage([dataPart({ id: 'call_1', name: 'read_repo_file', response: { output: '# core-provider @ 2.13.4' } }, 'function_response')]),
      { result: { final: true, kind: 'status-update', status: { state: 'completed' } } },
    ])
    expect(frames).toEqual([
      { args: { path: 'main.go', repo: 'core-provider' }, id: 'call_1', kind: 'tool_call', name: 'read_repo_file' },
      { id: 'call_1', isError: false, kind: 'tool_result', name: 'read_repo_file', output: '# core-provider @ 2.13.4', sessionId: undefined },
      { kind: 'done' },
    ])
  })

  it('carries a delegation\'s sub-agent session, which is the only link to its own calls', async () => {
    const frames = await collect([
      agentMessage([dataPart({
        id: 'call_2',
        name: 'krateo_system__NS__core_provider_agent',
        response: { result: 'the specialist answer', subagent_session_id: 'sess-9' },
      }, 'function_response')]),
      { result: { final: true, kind: 'status-update', status: { state: 'completed' } } },
    ])
    expect(frames[0]).toMatchObject({ kind: 'tool_result', sessionId: 'sess-9' })
  })

  it('keeps text and tool parts of one message apart', async () => {
    const frames = await collect([
      agentMessage([{ kind: 'text', text: 'Reading the chart…' }, dataPart({ id: 'call_3', name: 'list_repos' }, 'function_call')]),
      { result: { final: true, kind: 'status-update', status: { state: 'completed' } } },
    ])
    expect(frames.filter((frame) => frame.kind === 'text')).toEqual([{ delta: 'Reading the chart…', kind: 'text', replace: false }])
    expect(frames.filter((frame) => frame.kind === 'tool_call')).toHaveLength(1)
  })

  it('emits the authoritative artifact text without re-emitting its own tool parts as text', async () => {
    const frames = await collect([
      { result: { artifact: { parts: [{ kind: 'text', text: 'The final answer.' }] }, kind: 'artifact-update' } },
      { result: { final: true, kind: 'status-update', status: { state: 'completed' } } },
    ])
    expect(frames[0]).toEqual({ artifact: true, delta: 'The final answer.', kind: 'text' })
  })
})

describe('graceful provider rate-limit (429) handling', () => {
  // The verbatim raw dump kagent forwards when Gemini/Vertex 429s the turn (feedback item J).
  const RAW_429 = '429 Too Many Requests. {\'message\': \'{\\n  "error": {\\n    "code": 429,\\n    "message": "Resource exhausted. Please try again later.",\\n    "status": "RESOURCE_EXHAUSTED"\\n  }\\n}\', \'status\': \'Too Many Requests\'}'

  it('replaces a raw provider 429 JSON-RPC error with the friendly notice', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const frames = await collect([{ error: { code: -32000, message: RAW_429 } }])
    expect(frames).toContainEqual({ kind: 'error', message: rateLimitMessage() })
    // The raw dump must never reach the chat bubble …
    expect(frames.some((frame) => frame.kind === 'error' && frame.message.includes('RESOURCE_EXHAUSTED'))).toBe(false)
    // … but it is preserved in the console for debugging.
    expect(warn).toHaveBeenCalledWith('[agentiko] provider rate-limited:', RAW_429)
    warn.mockRestore()
  })

  it('says a non-429 JSON-RPC error in a plain sentence with only its code behind Details; its own text is nowhere', async () => {
    const other = 'Tool \'read_repo_file\' failed: repository not found (404)'
    const frames = await collect([{ error: { code: -32001, message: other } }])
    expect(frames).toContainEqual({ details: '-32001', kind: 'error', message: turnFailedNotice() })
  })
})

describe('a JSON-RPC error whose text names the model\'s address', () => {
  it('shows and logs neither the address nor the text, only the code', async () => {
    const raw = 'POST "https://llm.example/v1/chat" failed: Authorization: Bearer invented-token-123'
    const logged = [vi.spyOn(console, 'log').mockImplementation(() => undefined), vi.spyOn(console, 'warn').mockImplementation(() => undefined), vi.spyOn(console, 'error').mockImplementation(() => undefined)]
    const frames = await collect([{ error: { code: -32603, message: raw } }])
    expect(frames).toContainEqual({ details: '-32603', kind: 'error', message: turnFailedNotice() })
    expect(JSON.stringify(frames)).not.toContain('llm.example')
    expect(JSON.stringify(frames)).not.toContain('invented-token')
    expect(JSON.stringify(logged.flatMap((spy) => spy.mock.calls))).not.toContain('llm.example')
  })
})

describe('rateLimitNotice detection', () => {
  it.each([
    ['429 Too Many Requests. {\'status\': \'Too Many Requests\'}'],
    ['{ "error": { "code": 429, "status": "RESOURCE_EXHAUSTED" } }'],
    ['resource_exhausted: quota exceeded for the model'],
    ['The service returned 429 Too Many Requests'],
  ])('maps a rate-limit signal to the friendly notice: %s', (raw) => {
    expect(rateLimitNotice(raw)).toBe(rateLimitMessage())
  })

  it.each([
    [undefined],
    [''],
    ['Tool \'read_repo_file\' failed: repository not found (404)'],
    ['Agentiko denied the request (403) — your user is not allowed to use this agent.'],
    // A bare 429 in unrelated prose (e.g. a resource name) must NOT be treated as rate-limiting.
    ['the composition svc-429 is not Ready'],
  ])('leaves a non-rate-limit error untouched: %s', (raw) => {
    expect(rateLimitNotice(raw)).toBeNull()
  })
})

/**
 * Recovery when the stream dies before the answer. Each entry answers ONE fetch in order: `sse`
 * streams an SSE body, `json` resolves a JSON-RPC body (the `tasks/get` shape).
 */
const stubFetchSequence = (responses: { json?: unknown; ok?: boolean; sse?: unknown[] }[]) => {
  let index = 0
  vi.stubGlobal('fetch', vi.fn(() => {
    const spec = responses[Math.min(index, responses.length - 1)]
    index += 1
    if (spec.json !== undefined) {
      return Promise.resolve({ json: () => Promise.resolve(spec.json), ok: spec.ok ?? true })
    }
    const chunk = new TextEncoder().encode(sseBody(spec.sse ?? []))
    let sent = false
    const read = () => {
      if (sent) {
        return Promise.resolve({ done: true, value: undefined })
      }
      sent = true
      return Promise.resolve({ done: false, value: chunk })
    }
    return Promise.resolve({ body: { getReader: () => ({ read }) }, ok: spec.ok ?? true })
  }))
}

const collectSequence = async (responses: { json?: unknown; ok?: boolean; sse?: unknown[] }[]): Promise<AgentikoFrame[]> => {
  stubFetchSequence(responses)
  const frames: AgentikoFrame[] = []
  createKagentTransport('/autopilot').send(
    { context: '<page_context/>', sessionId: 's1', text: 'what happened?' },
    { onFrame: (frame) => frames.push(frame) },
  )
  await vi.waitFor(() => expect(frames.some((frame) => frame.kind === 'done')).toBe(true))
  return frames
}

/** Frames until the first error or done. */
const collectOrError = async (responses: { json?: unknown; ok?: boolean; sse?: unknown[] }[]): Promise<AgentikoFrame[]> => {
  stubFetchSequence(responses)
  const frames: AgentikoFrame[] = []
  createKagentTransport('/autopilot').send({ context: '<page_context/>', sessionId: 's1', text: 'what happened?' }, { onFrame: (frame) => frames.push(frame) })
  await vi.waitFor(() => expect(frames.some((frame) => frame.kind === 'done' || frame.kind === 'error')).toBe(true))
  await new Promise((resolve) => { setTimeout(resolve, 50) })

  return frames
}

/** A status-update that only carries the task id: sets the reconnect handle, emits no frame. */
const taskIdOnly = { result: { kind: 'status-update', status: { state: 'working' }, taskId: 'task-1' } }

describe('a stream that dies before the answer', () => {
  it('recovers the answer over tasks/get when resubscribe is unavailable', async () => {
    const frames = await collectSequence([
      { sse: [taskIdOnly] },
      // Some kagent builds answer tasks/resubscribe with a JSON-RPC error.
      { sse: [{ error: { code: -32603, message: 'failed to parse SSE data: cannot unmarshal object' }, id: 1, jsonrpc: '2.0' }] },
      { json: { result: { artifacts: [{ parts: [{ kind: 'text', text: 'the answer that outlived the stream' }] }] } } },
    ])
    expect(frames).toEqual([
      { delta: 'the answer that outlived the stream', kind: 'text', replace: true },
      { kind: 'done' },
    ])
  })

  it('never shows the resubscribe plumbing error in the bubble', async () => {
    const frames = await collectSequence([
      { sse: [taskIdOnly] },
      { sse: [{ error: { code: -32603, message: 'failed to parse SSE data: cannot unmarshal object' }, id: 1, jsonrpc: '2.0' }] },
      { json: { result: { artifacts: [] } } },
    ])
    expect(frames.filter((frame) => frame.kind === 'error')).toEqual([
      { kind: 'error', message: streamLostNotice() },
    ])
  })

  it('says the connection was lost rather than finalizing an empty bubble', async () => {
    // No task id ever arrived, so there is nothing to resubscribe to or fetch.
    const frames = await collectSequence([{ sse: [] }])
    expect(frames).toEqual([
      { kind: 'error', message: streamLostNotice() },
      { kind: 'done' },
    ])
  })

  it('says the answer broke off when some of it arrived and the stream ended with no way to resume', async () => {
    const partial = { id: 1, jsonrpc: '2.0', result: { kind: 'status-update', status: { message: { parts: [{ kind: 'text', text: 'I started checking the Pods and' }], role: 'agent' }, state: 'working' } } }
    const frames = await collectSequence([{ sse: [partial] }])
    expect(frames).toEqual([
      { delta: 'I started checking the Pods and', kind: 'text', replace: false },
      { brokeOff: true, kind: 'error', message: 'The answer stopped before the end. What arrived is kept above; try again for the rest.' },
      { kind: 'done' },
    ])
  })

  it('keeps a real first-attempt error, which is the turn failing rather than the stream', async () => {
    const frames = await collectSequence([
      { sse: [{ error: { code: -32000, message: 'Tool \'read_repo_file\' failed: repository not found (404)' }, id: 1, jsonrpc: '2.0' }] },
    ])
    expect(frames).toEqual([
      { details: '-32000', kind: 'error', message: turnFailedNotice() },
      { kind: 'done' },
    ])
  })
})

describe('an HTTP failure before the stream ever opens', () => {
  /** The gateway refuses the POST outright: no body, so no frames but this one. */
  const failWith = async (status: number): Promise<AgentikoFrame[]> => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ body: null, ok: false, status })))
    const frames: AgentikoFrame[] = []
    createKagentTransport('/autopilot').send(
      { context: '<page_context/>', sessionId: 's1', text: 'publish the chart' },
      { onFrame: (frame) => frames.push(frame) },
    )
    await vi.waitFor(() => expect(frames).toHaveLength(1))
    return frames
  }

  // The provider decides availability off this field. Recovering it from `message` would mean
  // reading prose for control flow — the message is written for a person and is free to change.
  it('carries the status structurally, beside the message a person reads', async () => {
    expect(await failWith(403)).toEqual([{
      details: '403',
      kind: 'error',
      message: 'Your user is not allowed to use this agent.',
      noRetry: true,
      status: 403,
    }])
  })

  it('carries a status it has no opinion about just the same', async () => {
    expect(await failWith(500)).toEqual([{ kind: 'error', message: 'Agentiko did not answer (500). Try again in a moment.', status: 500 }])
  })

  it.each([500, 502, 503, 408])('a %i can be asked again: the sentence says so and nothing marks it as final', async (status) => {
    const frames = await failWith(status)
    expect(frames[0]).toMatchObject({ kind: 'error', status })
    expect(frames[0]).not.toHaveProperty('noRetry')
  })

  it.each([400, 404, 422])('a %i gets the same answer when asked again: its own sentence, no Try again, the status behind Details', async (status) => {
    expect(await failWith(status)).toEqual([{ details: `${status}`, kind: 'error', message: 'Agentiko couldn’t take this question. If it keeps happening, ask your platform administrator.', noRetry: true, status }])
  })
})

describe('a request that never reaches Agentiko', () => {
  it('says our sentence, not the browser\'s own word for it', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))))
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const frames: AgentikoFrame[] = []
    createKagentTransport('/autopilot').send({ context: '<page_context/>', sessionId: 's1', text: 'hello' }, { onFrame: (frame) => frames.push(frame) })
    await vi.waitFor(() => expect(frames.some((frame) => frame.kind === 'error')).toBe(true))
    expect(frames).toEqual([{ kind: 'error', message: 'Agentiko could not be reached. Check your connection and ask again in a moment.' }])
  })
})

describe('a task the agent ended as FAILED (a refused model call is reported as a normal status update)', () => {
  const ADDRESS = 'https://llm.example/v1/chat/completions'
  const RAW_402 = `LLM error: STREAM_ERROR POST "${ADDRESS}": 402 Payment Required {"type":"insufficient_credits","code":"trial_exhausted"}`
  const RAW_OTHER = `LLM error: STREAM_ERROR POST "${ADDRESS}": 500 Internal Server Error {"message":"upstream exploded"}`
  const streamed = { contextId: 'c', final: false, kind: 'status-update', status: { message: { metadata: { kagent_adk_partial: true }, parts: [{ kind: 'text', text: 'Here is what I found so far.' }], role: 'agent' }, state: 'working' }, taskId: 't' }
  const failed = (text: string) => ({ id: 1, jsonrpc: '2.0', result: { contextId: 'c', final: true, kind: 'status-update', status: { message: { parts: [{ kind: 'text', text }], role: 'agent' }, state: 'failed' }, taskId: 't' } })
  const live = (event: unknown) => ({ id: 1, jsonrpc: '2.0', result: event })

  it.each([['a refused credit', RAW_402], ['another error', RAW_OTHER]])('%s: one error frame with our sentence, the text already streamed stays, no done after it, the raw text is nowhere', async (_name, raw) => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const logged = [vi.spyOn(console, 'log').mockImplementation(() => undefined), vi.spyOn(console, 'error').mockImplementation(() => undefined), log]
    stubFetchSequence([{ sse: [live(streamed), failed(raw)] }])
    const frames: AgentikoFrame[] = []
    createKagentTransport('/autopilot').send({ context: '<page_context/>', sessionId: 's1', text: 'what happened?' }, { onFrame: (frame) => frames.push(frame) })
    await vi.waitFor(() => expect(frames.some((frame) => frame.kind === 'error')).toBe(true))
    // let any trailing frame arrive
    await new Promise((resolve) => { setTimeout(resolve, 50) })
    expect(frames.filter((frame) => frame.kind === 'error')).toEqual([{ kind: 'error', message: turnFailedNotice() }])
    expect(frames.some((frame) => frame.kind === 'done')).toBe(false)
    expect(frames.some((frame) => frame.kind === 'text' && frame.delta === 'Here is what I found so far.')).toBe(true)
    expect(JSON.stringify(frames)).not.toContain('llm.example')
    expect(JSON.stringify(frames)).not.toContain('STREAM_ERROR')
    expect(JSON.stringify(logged.flatMap((spy) => spy.mock.calls))).not.toContain('llm.example')
  })

  const withState = (state: string) => ({ id: 1, jsonrpc: '2.0', result: { contextId: 'c', final: true, kind: 'status-update', status: { message: { parts: [{ kind: 'text', text: `raw text at ${ADDRESS}` }], role: 'agent' }, state }, taskId: 't' } })

  it('a rejected task is the same error as a failed one, without its raw text', async () => {
    stubFetchSequence([{ sse: [live(streamed), withState('rejected')] }])
    const frames: AgentikoFrame[] = []
    createKagentTransport('/autopilot').send({ context: '<page_context/>', sessionId: 's1', text: 'q' }, { onFrame: (frame) => frames.push(frame) })
    await vi.waitFor(() => expect(frames.some((frame) => frame.kind === 'error')).toBe(true))
    await new Promise((resolve) => { setTimeout(resolve, 50) })
    expect(frames.filter((frame) => frame.kind === 'error')).toEqual([{ kind: 'error', message: turnFailedNotice() }])
    expect(frames.some((frame) => frame.kind === 'done')).toBe(false)
    expect(JSON.stringify(frames)).not.toContain('llm.example')
  })

  it.each([[true], [false]])('an auth-required task (final: %s) ends the turn with a sentence and no Try again; what arrived stays, nothing after it is read', async (final) => {
    const authRequired = { id: 1, jsonrpc: '2.0', result: { contextId: 'c', final, kind: 'status-update', status: { message: { parts: [{ kind: 'text', text: `sign in at ${ADDRESS}` }], role: 'agent' }, state: 'auth-required' }, taskId: 't' } }
    stubFetchSequence([{ sse: [live(streamed), authRequired, live({ ...streamed, status: { ...streamed.status, message: { parts: [{ kind: 'text', text: 'late text' }], role: 'agent' } } })] }])
    const frames: AgentikoFrame[] = []
    createKagentTransport('/autopilot').send({ context: '<page_context/>', sessionId: 's1', text: 'q' }, { onFrame: (frame) => frames.push(frame) })
    await vi.waitFor(() => expect(frames.some((frame) => frame.kind === 'error')).toBe(true))
    await new Promise((resolve) => { setTimeout(resolve, 50) })
    expect(frames.filter((frame) => frame.kind === 'error')).toEqual([{ brokeOff: true, kind: 'error', message: 'This step needs a sign-in that isn’t available here yet.', noRetry: true }])
    expect(frames.some((frame) => frame.kind === 'done')).toBe(false)
    expect(frames.some((frame) => frame.kind === 'text' && frame.delta === 'Here is what I found so far.')).toBe(true)
    expect(JSON.stringify(frames)).not.toContain('llm.example')
    expect(JSON.stringify(frames)).not.toContain('late text')
  })

  it('a canceled task keeps what arrived and says it was stopped, as a break-off, without its raw text', async () => {
    stubFetchSequence([{ sse: [live(streamed), withState('canceled')] }])
    const frames: AgentikoFrame[] = []
    createKagentTransport('/autopilot').send({ context: '<page_context/>', sessionId: 's1', text: 'q' }, { onFrame: (frame) => frames.push(frame) })
    await vi.waitFor(() => expect(frames.some((frame) => frame.kind === 'error')).toBe(true))
    await new Promise((resolve) => { setTimeout(resolve, 50) })
    expect(frames.filter((frame) => frame.kind === 'error')).toEqual([{ brokeOff: true, kind: 'error', message: 'The answer was stopped before the end.' }])
    expect(frames.some((frame) => frame.kind === 'done')).toBe(false)
    expect(frames.some((frame) => frame.kind === 'text' && frame.delta === 'Here is what I found so far.')).toBe(true)
    expect(JSON.stringify(frames)).not.toContain('llm.example')
  })

  it('a failed task read back after the stream died is the same error, not the answer', async () => {
    const frames = await collectOrError([
      { sse: [taskIdOnly] },
      { sse: [{ error: { code: -32603, message: 'failed to parse SSE data' }, id: 1, jsonrpc: '2.0' }] },
      { json: { result: { artifacts: [], status: { message: { parts: [{ kind: 'text', text: RAW_402 }], role: 'agent' }, state: 'failed' } } } },
    ])
    expect(frames).toEqual([{ kind: 'error', message: turnFailedNotice() }])
  })
})
