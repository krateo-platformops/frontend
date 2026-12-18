// @vitest-environment jsdom
/**
 * The draft-record autosave — the held draft, stored while the person works.
 *
 * What these pin, each a way work could be lost or a record lie:
 *   - a burst of edits is ONE write, of the last tree, after the debounce — not one per keystroke;
 *   - the first save POSTs, later saves PUT; a POST answering 409 (it exists: another tab, a resume)
 *     replaces it, and a PUT answering 404 (removed under us) creates it again;
 *   - flush writes NOW and cancels the timer (the write-ahead every preview calls);
 *   - closing the held draft writes its pending save — close is not discard — and deletes nothing;
 *   - a replaced draft's pending save is written under ITS name before the new one's timer starts;
 *   - a rendered tree's hash and a landed publish ride every later save;
 *   - no sandbox → no write, no error, status `off`;
 *   - a failed save is `error` with the reason — never silent.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { SetDispatchOptions, WriteOpResult } from '../../hooks/runRestSet'
import type { WriteOp } from '../BlastRadius/buildBlastRadius'

import { CHART_YAML_PATH } from './blueprintDraft'
import { createBlueprintDraftStore } from './blueprintDraftStore'
import type { SandboxWriter } from './blueprintRenderSandbox'
import { DRAFT_RECORD_VERSION, type DraftRecordBody, LABEL_PREVIEWED, LABEL_STATE, readDraftRecord, treeHash } from './draftRecord'
import { draftSaveStatus } from './draftSaveStatus'
import { pageDraftFiles, pageDraftWidgets } from './pageDraft'
import { recordOf, resetRecordOwners } from './previewOwner'
import { createDraftAutosave, DRAFT_AUTOSAVE_DEBOUNCE_MS } from './useDraftAutosave'
import { createBroadcastingDraftStore } from './useDraftFileBuses'

const SANDBOX = 'krateo-preview'
const NOW = new Date('2026-09-29T10:02:00Z')

const chart = (name = 'demo-chart', extra = ''): Record<string, string> => ({
  [CHART_YAML_PATH]: `apiVersion: v2\nname: ${name}\nversion: 0.1.0\n`,
  'values.yaml': `enabled: true\n${extra}`,
})

interface Call { verb: WriteOp['verb']; path: string; payload: Record<string, unknown> | undefined; options?: SetDispatchOptions }

/** A writer whose answers are scripted per call (default 201/200). */
const writerFake = (answers: number[] = []) => {
  const calls: Call[] = []
  const writer: SandboxWriter = {
    handleActionSet: vi.fn((ops: readonly WriteOp[], options?: SetDispatchOptions): Promise<WriteOpResult[] | null> => {
      const [op] = ops
      calls.push({ options, path: op.path, payload: op.payload as Record<string, unknown> | undefined, verb: op.verb })
      const status = answers.shift() ?? (op.verb === 'POST' ? 201 : 200)
      return Promise.resolve([{ index: 0, message: status < 300 ? 'OK' : `refused ${status}`, ok: status < 300, status }])
    }),
    sandboxNamespace: SANDBOX,
  }
  return { calls, writer }
}

const bodyOf = (call: Call) => readDraftRecord(call.payload)
const labelsOf = (call: Call) => (call.payload?.metadata as { labels: Record<string, string> }).labels

const setup = (answers?: number[]) => {
  const autosave = createDraftAutosave({ now: () => NOW, username: () => 'Jordan.Lee' })
  const store = createBlueprintDraftStore(autosave.onHeldChange)
  const { calls, writer } = writerFake(answers)
  autosave.setWriter(writer)
  return { autosave, calls, store, writer }
}

/** Run the debounce out and let the save chain settle. */
const elapse = async (ms = DRAFT_AUTOSAVE_DEBOUNCE_MS) => {
  await vi.advanceTimersByTimeAsync(ms)
}

beforeEach(() => {
  vi.useFakeTimers()
  draftSaveStatus.reset()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('debounce', () => {
  it('a burst of edits is ONE write, of the last tree, after the window', async () => {
    const { calls, store } = setup()
    store.set(chart(), 'blueprint')
    store.updateFile('values.yaml', 'enabled: false\n')
    store.updateFile('values.yaml', 'enabled: true\nreplicas: 2\n')
    await elapse(DRAFT_AUTOSAVE_DEBOUNCE_MS - 1)
    expect(calls).toHaveLength(0)
    await elapse(1)
    expect(calls).toHaveLength(1)
    expect(calls[0].verb).toBe('POST')
    expect(calls[0].path).toBe(`/call?apiVersion=v1&resource=configmaps&name=-&namespace=${SANDBOX}`)
    const body = bodyOf(calls[0])
    expect(body?.files['values.yaml']).toBe('enabled: true\nreplicas: 2\n')
    expect(body).toMatchObject({ kind: 'blueprint', name: 'demo-chart', state: 'open', updatedAt: NOW.toISOString() })
    expect((calls[0].payload?.metadata as { name: string }).name).toBe('draft-blueprint-jordan-lee-demo-chart')
    // Through the audited sandbox path, silent, and refetching nothing on screen.
    expect(calls[0].options).toEqual({ silent: true, skipConfirmForSandbox: SANDBOX, skipRevalidate: true })
  })

  it('later saves REPLACE the record (PUT, by name) and an unchanged tree is not written again', async () => {
    const { autosave, calls, store } = setup()
    store.set(chart(), 'blueprint')
    await elapse()
    store.updateFile('values.yaml', 'enabled: false\n')
    await elapse()
    expect(calls.map((call) => call.verb)).toEqual(['POST', 'PUT'])
    expect(calls[1].path).toBe(`/call?apiVersion=v1&resource=configmaps&name=draft-blueprint-jordan-lee-demo-chart&namespace=${SANDBOX}`)
    await autosave.flush()
    expect(calls).toHaveLength(2)
  })
})

describe('agent builds', () => {
  it('a build saves into its OWN record, and its edits keep saving there', async () => {
    const { calls, store } = setup()
    store.set(chart(), 'blueprint', 'eab8712bac8f4092')
    await elapse()
    store.updateFile('values.yaml', 'enabled: false\n')
    await elapse()
    expect(calls.map((call) => call.verb)).toEqual(['POST', 'PUT'])
    expect((calls[0].payload?.metadata as { name: string }).name).toBe('draft-blueprint-jordan-lee-demo-chart-eab8712b')
    expect(calls[1].path).toContain('name=draft-blueprint-jordan-lee-demo-chart-eab8712b&')
    expect(bodyOf(calls[1])).toMatchObject({ build: 'eab8712bac8f4092', name: 'demo-chart' })
  })

  it('a second build of the same chart is a second record, not a replacement', async () => {
    const { calls, store } = setup()
    store.set(chart(), 'blueprint', 'eab8712bac8f4092')
    await elapse()
    store.set(chart('demo-chart', 'replicas: 2\n'), 'blueprint', '47042cba17a4a8a2')
    await elapse()
    expect(calls.map((call) => call.verb)).toEqual(['POST', 'POST'])
    expect((calls[1].payload?.metadata as { name: string }).name).toBe('draft-blueprint-jordan-lee-demo-chart-47042cba')
  })
})

describe('create or replace', () => {
  it('a POST answering 409 (the record exists) falls back to PUT', async () => {
    const { calls, store } = setup([409])
    store.set(chart(), 'blueprint')
    await elapse()
    expect(calls.map((call) => call.verb)).toEqual(['POST', 'PUT'])
    expect(draftSaveStatus.get()).toMatchObject({ kind: 'blueprint', phase: 'saved' })
    // …and the record now counts as created: the next save is a PUT straight away.
    store.updateFile('values.yaml', 'x: 1\n')
    await elapse()
    expect(calls.map((call) => call.verb)).toEqual(['POST', 'PUT', 'PUT'])
  })

  it('a PUT answering 404 (removed while held) creates it again', async () => {
    const { calls, store } = setup([201, 404])
    store.set(chart(), 'blueprint')
    await elapse()
    store.updateFile('values.yaml', 'x: 1\n')
    await elapse()
    expect(calls.map((call) => call.verb)).toEqual(['POST', 'PUT', 'POST'])
  })

  it('a save that fails says so, with the reason — never silent', async () => {
    const { store } = setup([403])
    store.set(chart(), 'blueprint')
    await elapse()
    expect(draftSaveStatus.get()).toEqual({ kind: 'blueprint', phase: 'error', reason: 'refused 403' })
  })

  it('is `saving` while the write is on the wire', async () => {
    const { store, writer } = setup()
    let release: (value: WriteOpResult[]) => void = () => undefined
    vi.mocked(writer.handleActionSet).mockReturnValueOnce(new Promise((resolve) => { release = resolve }))
    store.set(chart(), 'blueprint')
    await elapse()
    expect(draftSaveStatus.get()).toEqual({ kind: 'blueprint', phase: 'saving' })
    release([{ index: 0, message: 'OK', ok: true, status: 201 }])
    await elapse(0)
    expect(draftSaveStatus.get()).toEqual({ kind: 'blueprint', phase: 'saved', savedAt: NOW.toISOString() })
  })
})

describe('write-ahead and lifecycle', () => {
  it('flush writes NOW and cancels the pending timer', async () => {
    const { autosave, calls, store } = setup()
    store.set(chart(), 'blueprint')
    await autosave.flush()
    expect(calls).toHaveLength(1)
    await elapse()
    expect(calls).toHaveLength(1)
  })

  it('CLOSE IS NOT DISCARD: a close writes the pending save, and nothing is ever deleted', async () => {
    const { calls, store } = setup()
    store.set(chart(), 'blueprint')
    store.updateFile('values.yaml', 'last: edit\n')
    store.clear()
    await elapse(0)
    expect(calls).toHaveLength(1)
    expect(bodyOf(calls[0])?.files['values.yaml']).toBe('last: edit\n')
    await elapse()
    expect(calls.every((call) => call.verb !== 'DELETE')).toBe(true)
  })

  it('a REPLACED draft\'s pending save is written under its own name first', async () => {
    const { calls, store } = setup()
    store.set(chart('first'), 'blueprint')
    store.set(chart('second'), 'blueprint')
    await elapse()
    expect(calls.map((call) => bodyOf(call)?.name)).toEqual(['first', 'second'])
  })

  it('a rendered tree\'s hash rides the record, and the previewed label says whether it still matches', async () => {
    const { autosave, calls, store } = setup()
    store.set(chart(), 'blueprint')
    await autosave.markRendered(store.get())
    expect(bodyOf(calls[0])?.renderedHash).toBe(treeHash(chart()))
    expect(labelsOf(calls[0])[LABEL_PREVIEWED]).toBe('true')
    store.updateFile('values.yaml', 'edited: after-preview\n')
    await elapse()
    expect(bodyOf(calls[1])?.renderedHash).toBe(treeHash(chart()))
    expect(labelsOf(calls[1])[LABEL_PREVIEWED]).toBe('false')
  })

  it('a landed publish marks the record published, with where it went', async () => {
    const { autosave, calls, store } = setup()
    store.set(chart(), 'blueprint')
    await autosave.markPublished(store.get()!, { target: { owner: 'acme', repo: 'demo-chart' } }, 'https://github.com/acme/demo-chart/pull/1')
    expect(bodyOf(calls[0])).toMatchObject({ publish: { prUrl: 'https://github.com/acme/demo-chart/pull/1', repo: 'acme/demo-chart' }, state: 'published' })
    expect(labelsOf(calls[0])[LABEL_STATE]).toBe('published')
  })

  it('the record says "publishing" until every file is committed, then "awaiting-merge"; the claim coordinates ride along', async () => {
    const { autosave, calls, store } = setup()
    store.set(chart(), 'blueprint')
    const held = store.get()!
    const target = { branch: 'builder/demo-chart', owner: 'acme', repo: 'demo-chart' }
    await autosave.markPublished(held, { apiVersion: 'composition.krateo.io/v1-9-1', namespace: 'krateo-system', paths: ['Chart.yaml'], publishName: 'publish-demo-chart', resource: 'builderpublishes', target }, null)
    expect(bodyOf(calls[0])?.publish).toMatchObject({ claim: { namespace: 'krateo-system', paths: ['Chart.yaml'], publishName: 'publish-demo-chart', target }, status: 'publishing' })
    await autosave.markPublishCommitted(held)
    expect(bodyOf(calls[1])?.publish).toMatchObject({ status: 'awaiting-merge' })
    expect(bodyOf(calls[1])?.state).toBe('published')
  })

  it('markPublishCommitted on a draft that was never published changes nothing', async () => {
    const { autosave, calls, store } = setup()
    store.set(chart(), 'blueprint')
    await autosave.markPublishCommitted(store.get()!)
    expect(calls).toHaveLength(0)
  })

  it('the Agentiko thread that first changed the draft is kept', async () => {
    const { autosave, calls, store } = setup()
    autosave.setThreadId('thread-a')
    autosave.noteAgentChange()
    store.set(chart(), 'blueprint')
    await elapse()
    autosave.setThreadId('thread-b')
    store.updateFile('values.yaml', 'x: 1\n')
    await elapse()
    expect(calls.map((call) => bodyOf(call)?.threadId)).toEqual(['thread-a', 'thread-a'])
  })

  it('a draft composed by hand names no thread, though the rail has one open (E2E on the demo cluster)', async () => {
    const { autosave, calls, store } = setup()
    autosave.setThreadId('thread-open-in-the-rail')
    store.set(chart(), 'blueprint')
    await elapse()
    store.updateFile('values.yaml', 'x: 1\n')
    await elapse()
    expect(calls.map((call) => bodyOf(call)?.threadId)).toEqual([undefined, undefined])
  })

  it('an agent change later in a hand-composed draft attributes it from then on', async () => {
    const { autosave, calls, store } = setup()
    autosave.setThreadId('thread-a')
    store.set(chart(), 'blueprint')
    await elapse()
    autosave.noteAgentChange()
    store.updateFile('values.yaml', 'x: 1\n')
    await elapse()
    store.updateFile('values.yaml', 'x: 2\n')
    await elapse()
    expect(calls.map((call) => bodyOf(call)?.threadId)).toEqual([undefined, 'thread-a', 'thread-a'])
  })

  it('a page is filed under its slug', async () => {
    const { calls, store } = setup()
    store.set({ 'templates/flex.page-orders.yaml': 'kind: Flex\nmetadata:\n  name: page-orders\n' }, 'page')
    await elapse()
    expect((calls[0].payload?.metadata as { name: string }).name).toBe('draft-page-jordan-lee-orders')
  })
})

describe('resume — seedFromRecord', () => {
  const stored = (): DraftRecordBody => ({
    files: chart(),
    kind: 'blueprint',
    name: 'demo-chart',
    publish: { prUrl: 'https://github.com/acme/demo-chart/pull/1', repo: 'acme/demo-chart' },
    renderedHash: treeHash(chart()),
    state: 'published',
    threadId: 'thread-original',
    updatedAt: '2026-09-28T09:00:00Z',
    version: DRAFT_RECORD_VERSION,
  })

  it('seeded then edited: ONE PUT (no POST, no 409) that keeps state, publish and threadId, and recomputes previewed', async () => {
    const { autosave, calls, store } = setup()
    autosave.setThreadId('thread-now')
    autosave.seedFromRecord(stored())
    store.set(chart(), 'blueprint')
    await elapse()
    // Holding exactly what the record stores is not a change: nothing is written.
    expect(calls).toHaveLength(0)
    store.updateFile('values.yaml', 'edited: after-resume\n')
    await elapse()
    expect(calls.map((call) => call.verb)).toEqual(['PUT'])
    expect(bodyOf(calls[0])).toMatchObject({
      publish: { prUrl: 'https://github.com/acme/demo-chart/pull/1', repo: 'acme/demo-chart' },
      renderedHash: treeHash(chart()),
      state: 'published',
      threadId: 'thread-original',
    })
    expect(labelsOf(calls[0])[LABEL_PREVIEWED]).toBe('false')
    // Undo back to the rendered tree: previewed again.
    store.set(chart(), 'blueprint')
    await elapse()
    expect(labelsOf(calls[1])[LABEL_PREVIEWED]).toBe('true')
  })
})

describe('page live preview — markPageApplied', () => {
  const pageWidgets = (): Record<string, unknown>[] => [
    { apiVersion: 'widgets.templates.krateo.io/v1beta1', kind: 'Flex', metadata: { name: 'page-orders' }, spec: { widgetData: { items: [] } } },
  ]

  it('the HELD page applied (a person\'s draft): its record is saved now, previewed', async () => {
    const { autosave, calls, store } = setup()
    const files = pageDraftFiles(pageWidgets())!
    store.set({ ...files, 'Chart.yaml': 'apiVersion: v2\nname: orders\nversion: 0.0.0\n' }, 'page')
    await autosave.markPageApplied(pageDraftWidgets(store.get()!.files))
    expect(calls).toHaveLength(1)
    expect(bodyOf(calls[0])?.renderedHash).toBe(treeHash(store.get()!.files))
    expect(labelsOf(calls[0])[LABEL_PREVIEWED]).toBe('true')
  })

  it('an agent\'s page applied BEFORE it is held: the hash waits, and the save of the held page carries it', async () => {
    const { autosave, calls, store } = setup()
    await autosave.markPageApplied(pageWidgets())
    expect(calls).toHaveLength(0)
    store.set(pageDraftFiles(pageWidgets())!, 'page')
    await elapse()
    expect(labelsOf(calls[0])[LABEL_PREVIEWED]).toBe('true')
  })

  it('an agent\'s page applied BEFORE it is held under its build: the record named for the build starts previewed', async () => {
    const { autosave, calls, store } = setup()
    await autosave.markPageApplied(pageWidgets())
    store.set(pageDraftFiles(pageWidgets())!, 'page', '7c0309f3359ca502')
    await elapse()
    expect((calls[0].payload?.metadata as { name: string }).name).toBe('draft-page-jordan-lee-orders-7c0309f3')
    expect(labelsOf(calls[0])[LABEL_PREVIEWED]).toBe('true')
  })

  it('the held page of a build, applied again: saved now, into its own record', async () => {
    const { autosave, calls, store } = setup()
    store.set(pageDraftFiles(pageWidgets())!, 'page', '7c0309f3359ca502')
    await elapse()
    store.updateFile(Object.keys(store.get()!.files).find((path) => path.includes('page-orders'))!, `${Object.values(store.get()!.files).find((content) => content.includes('page-orders'))!}# edited\n`)
    await autosave.markPageApplied(pageDraftWidgets(store.get()!.files))
    expect(calls.at(-1)!.path).toContain('-7c0309f3')
    expect(labelsOf(calls.at(-1)!)[LABEL_PREVIEWED]).toBe('true')
  })
})

describe('resume of a page build', () => {
  it('names the record with its build, which the preview objects are owned by', () => {
    resetRecordOwners()
    const { autosave } = setup()
    const files = pageDraftFiles([{ apiVersion: 'widgets.templates.krateo.io/v1beta1', kind: 'Flex', metadata: { name: 'page-orders' }, spec: {} }])!
    autosave.seedFromRecord({ build: '7c0309f3359ca502', files, kind: 'page', name: 'orders', state: 'open', uid: 'u-1', updatedAt: '2026-09-28T09:00:00Z', version: DRAFT_RECORD_VERSION })
    expect(recordOf('orders')).toEqual({ name: 'draft-page-jordan-lee-orders-7c0309f3', uid: 'u-1' })
  })
})

describe('the seam', () => {
  it('the provider\'s broadcasting store hands every held-draft change to the autosave', () => {
    const seen: (string | null)[] = []
    const store = createBroadcastingDraftStore(undefined, (held) => { seen.push(held?.kind ?? null) })
    store.set(chart(), 'blueprint')
    store.updateFile('values.yaml', 'x: 1\n')
    store.clear()
    expect(seen).toEqual(['blueprint', 'blueprint', null])
  })
})

describe('no sandbox', () => {
  it('is off: no write, no error, and flush resolves', async () => {
    const autosave = createDraftAutosave({ now: () => NOW, username: () => 'jordan' })
    const store = createBlueprintDraftStore(autosave.onHeldChange)
    autosave.setWriter(undefined)
    store.set(chart(), 'blueprint')
    await elapse()
    await expect(autosave.flush()).resolves.toBeUndefined()
    await expect(autosave.markRendered(store.get())).resolves.toBeUndefined()
    expect(draftSaveStatus.get()).toEqual({ phase: 'off' })
  })

  it('a sandbox that arrives after the draft was held saves it', async () => {
    const autosave = createDraftAutosave({ now: () => NOW, username: () => 'jordan' })
    const store = createBlueprintDraftStore(autosave.onHeldChange)
    store.set(chart(), 'blueprint')
    const { calls, writer } = writerFake()
    autosave.setWriter(writer)
    await elapse()
    expect(calls).toHaveLength(1)
  })
})
