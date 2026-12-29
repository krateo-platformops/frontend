// @vitest-environment jsdom
/**
 * A stored thread's contextId belongs to the assistant that assigned it, and an assistant is named
 * by its namespace too: the same name in another namespace is another assistant.
 *
 * The stored records are literals in the shape a browser holds (see conversationStore.agent.test.ts).
 */
import { beforeEach, describe, expect, it } from 'vitest'

import { createConversationStore } from './conversationStore'

const CURRENT = 'krateo.agentiko.current.v1'

const messages = [
  { createdAt: 1, id: 'u1', role: 'user' as const, text: 'why is it not ready?' },
  { createdAt: 2, id: 'a1', role: 'assistant' as const, text: 'Its provider is paused.' },
]

const stored = (extra: Record<string, unknown>) =>
  localStorage.setItem(CURRENT, JSON.stringify({ agent: 'agentiko', contextId: 'ctx-1', messages, sessionId: 's_1', title: 'why is it not ready?', updatedAt: 1762300000000, ...extra }))

const record = () => JSON.parse(localStorage.getItem(CURRENT) ?? '{}') as Record<string, unknown>

beforeEach(() => {
  localStorage.clear()
})

describe('a thread and the namespace of its assistant', () => {
  it('stored with namespace A, addressed in namespace B: no contextId, the text stays', () => {
    stored({ agentNamespace: 'krateo-system' })
    const store = createConversationStore()

    store.bindToAgent('agentiko', 'krateo-assistants')

    expect(store.getSnapshot().contextId).toBeUndefined()
    expect(store.getSnapshot().messages.map((message) => message.text)).toEqual(['why is it not ready?', 'Its provider is paused.'])
    expect(store.getSnapshot().sessionId).toBe('s_1')
    expect(record().contextId).toBeUndefined()
    expect(record().agentNamespace).toBeUndefined()
  })

  it('stored with the namespace the address names: the contextId is kept', () => {
    stored({ agentNamespace: 'krateo-assistants' })
    const store = createConversationStore()

    store.bindToAgent('agentiko', 'krateo-assistants')

    expect(store.getSnapshot().contextId).toBe('ctx-1')
  })

  it('stored without a namespace: the contextId is sent, and the namespace is recorded on the next answer', () => {
    stored({})
    const store = createConversationStore()

    store.bindToAgent('agentiko', 'krateo-assistants')
    expect(store.getSnapshot().contextId).toBe('ctx-1')

    store.setContextId('ctx-1', 'agentiko', 'krateo-assistants')

    expect(record().agentNamespace).toBe('krateo-assistants')
    store.bindToAgent('agentiko', 'other')
    expect(store.getSnapshot().contextId).toBeUndefined()
  })

  it('an address that names no namespace (the same-origin path) keeps the thread', () => {
    stored({ agentNamespace: 'krateo-assistants' })
    const store = createConversationStore()

    store.bindToAgent('agentiko')

    expect(store.getSnapshot().contextId).toBe('ctx-1')
  })

  it('a stored namespace that is not a string matches no namespace', () => {
    stored({ agentNamespace: 7 })
    const store = createConversationStore()

    store.bindToAgent('agentiko', 'krateo-assistants')

    expect(store.getSnapshot().contextId).toBeUndefined()
  })
})
