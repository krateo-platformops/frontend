/**
 * The answer of a turn that writes text, calls a tool and then writes more text, from raw A2A events through the transport and the
 * turn's pieces (turnText.ts): a text that replaces replaces only the piece since the last tool call, so the answer written before a
 * tool call is still there after the closing line.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { createKagentTransport } from './transport'
import { emptyTurnText, turnTextOf, withFrame } from './turnText'
import type { AgentikoFrame } from './types'

const sse = (events: unknown[]): string => events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('')
const stubFetch = (body: string) => {
  const chunk = new TextEncoder().encode(body)
  let sent = false
  const read = () => {
    if (sent) { return Promise.resolve({ done: true, value: undefined }) }
    sent = true
    return Promise.resolve({ done: false, value: chunk })
  }
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ body: { getReader: () => ({ read }) }, ok: true })))
}
afterEach(() => vi.unstubAllGlobals())

const text = (value: string) => ({ kind: 'text', text: value })
const call = (name: string) => ({ data: { args: {}, id: `call-${name}`, name }, kind: 'data', metadata: { adk_type: 'function_call' } })
const result = (name: string) => ({ data: { id: `call-${name}`, name, response: { output: 'ok' } }, kind: 'data', metadata: { adk_type: 'function_response' } })
/** A finished message (kagent_adk_partial false) or one streamed chunk (true). */
const message = (parts: unknown[], partial = false) => ({
  result: { kind: 'status-update', status: { message: { metadata: { kagent_adk_partial: partial }, parts, role: 'agent' }, state: 'working' }, taskId: 't1' },
})
const artifact = (parts: unknown[]) => ({ result: { artifact: { parts }, kind: 'artifact-update', taskId: 't1' } })
const done = { result: { final: true, kind: 'status-update', status: { state: 'completed' } } }

/** What the person reads at the end of the turn: the frames the transport sends, folded as the provider folds them. */
const answerOf = async (events: unknown[]): Promise<string> => {
  stubFetch(sse([...events, done]))
  const frames: AgentikoFrame[] = []
  createKagentTransport('/autopilot').send({ context: '<c/>', sessionId: 's1', text: 'q' }, { onFrame: (frame) => frames.push(frame) })
  await vi.waitFor(() => expect(frames.some((frame) => frame.kind === 'done')).toBe(true))
  return turnTextOf(frames.reduce(withFrame, emptyTurnText()))
}

const ANSWER = 'Two incidents are open.\n\n- a\n- b'
const CLOSING = 'The list is on its way.'

describe('an answer, a tool call, a closing line', () => {
  it('keeps the answer, with the closing line under it', async () => {
    expect(await answerOf([
      message([text(ANSWER), call('suggestFollowups')]),
      message([result('suggestFollowups')]),
      message([text(CLOSING)]),
    ])).toBe(`${ANSWER}\n\n${CLOSING}`)
  })
  it('the text before a call in the same message stays before it (the call does not split the closing line from its piece)', async () => {
    expect(await answerOf([
      message([text('One.'), call('navigate'), text('Two.')]),
    ])).toBe('One.\n\nTwo.')
  })
  it('two tool calls in one message', async () => {
    expect(await answerOf([
      message([text(ANSWER), call('navigate'), call('suggestFollowups')]),
      message([text(CLOSING)]),
    ])).toBe(`${ANSWER}\n\n${CLOSING}`)
  })
  it('a short first piece before the first tool call stays on screen, and is not filtered', async () => {
    expect(await answerOf([
      message([text("I'll check."), call('k8s_get_resources')]),
      message([result('k8s_get_resources')]),
      message([text(ANSWER), call('suggestFollowups')]),
      message([text(CLOSING)]),
    ])).toBe(`I'll check.\n\n${ANSWER}\n\n${CLOSING}`)
  })
})

describe('the turn\'s artifact, which is its definitive output', () => {
  it('an answer that comes only as an artifact is the answer (no text before it)', async () => {
    expect(await answerOf([artifact([text(ANSWER)])])).toBe(ANSWER)
  })
  it('an artifact that equals the last piece changes nothing', async () => {
    expect(await answerOf([
      message([text(ANSWER), call('suggestFollowups')]),
      message([text(CLOSING)]),
      artifact([text(CLOSING)]),
    ])).toBe(`${ANSWER}\n\n${CLOSING}`)
  })
  it('an artifact that is the whole turn is not said twice', async () => {
    expect(await answerOf([
      message([text(ANSWER), call('suggestFollowups')]),
      message([text(CLOSING)]),
      artifact([text(`${ANSWER}\n\n${CLOSING}`)]),
    ])).toBe(`${ANSWER}\n\n${CLOSING}`)
  })
  it('an artifact that is only a part of what is there changes nothing', async () => {
    expect(await answerOf([
      message([text(ANSWER), call('suggestFollowups')]),
      message([text(CLOSING)]),
      artifact([text('Two incidents are open.')]),
    ])).toBe(`${ANSWER}\n\n${CLOSING}`)
  })
  it('an artifact that holds the pieces and more replaces them all', async () => {
    expect(await answerOf([
      message([text(ANSWER), call('suggestFollowups')]),
      message([text(CLOSING)]),
      artifact([text(`${ANSWER}\n\n${CLOSING}\n\nAnd one more thing.`)]),
    ])).toBe(`${ANSWER}\n\n${CLOSING}\n\nAnd one more thing.`)
  })
  it('an artifact that is something entirely new is a piece of its own', async () => {
    expect(await answerOf([message([text('Draft')], true), artifact([text('Something else')])])).toBe('Draft\n\nSomething else')
  })
  it('the same text with other whitespace is the same text', async () => {
    expect(await answerOf([
      message([text(ANSWER), call('suggestFollowups')]),
      message([text(CLOSING)]),
      artifact([text(`${ANSWER}\n${CLOSING}`.replace(/\n+/g, '\n  '))]),
    ])).toBe(`${ANSWER}\n\n${CLOSING}`)
  })
})

describe('streamed chunks', () => {
  it('chunks are appended to the piece, then the full text replaces that piece', async () => {
    expect(await answerOf([
      message([text('Two incid')], true),
      message([text('ents are open.')], true),
      message([text('Two incidents are open.')]),
    ])).toBe('Two incidents are open.')
  })
  it('chunks across a tool call: the first piece stays, the chunks after it are a new piece', async () => {
    expect(await answerOf([
      message([text(ANSWER)], true),
      message([text(ANSWER)]),
      message([call('suggestFollowups')]),
      message([text('The list ')], true),
      message([text('is on its way.')], true),
      message([text(CLOSING)]),
    ])).toBe(`${ANSWER}\n\n${CLOSING}`)
  })
})

describe('recorded turns (DeepSeek and Qwen): every step with its text and its tool calls', () => {
  const turns = JSON.parse(readFileSync(join(process.cwd(), 'src/components/Agentiko/fixtures/answer-before-tool-call-turns.json'), 'utf8')) as Record<string, { text: string; tool_calls: { name: string }[] }[]>
  for (const [name, steps] of Object.entries(turns)) {
    it(`${name}: every step's text is on screen, in order`, async () => {
      const events = steps.flatMap((step) => [
        message([...(step.text ? [text(step.text)] : []), ...step.tool_calls.map((tool) => call(tool.name))]),
        ...step.tool_calls.map((tool) => message([result(tool.name)])),
      ])
      expect(await answerOf(events)).toBe(steps.map((step) => step.text).filter((piece) => piece.trim() !== '').join('\n\n'))
    })
  }
})
