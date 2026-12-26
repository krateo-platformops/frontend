/**
 * The wait of an `ops` entry with `await`: it reads, checks `until`, and goes on to read again ONLY when the platform's live-refresh
 * stream says what it reads changed (or after that stream reconnected). Never on a timer, never with a time limit.
 *
 * Proves: the first read and the check; arming with the coordinates and key of the first answer; one read per signal; no read at all
 * while time passes; the trap of a first answer that carries no refresh key (one repeat straight away, then an honest "cannot
 * follow" and a check only by the person's click); a read that fails ends the wait; a stop ends it for good; a path that is not
 * `/call?…` is refused before anything is read.
 */
/* eslint-disable no-template-curly-in-string -- these tests intentionally use literal ${...} (the jq DSL). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { startAwait, type AwaitDeps, type AwaitSpec } from './awaitOp'

const PATH = '/call?apiVersion=templates.krateo.io/v1&resource=restactions&name=left&namespace=ns'
const SPEC: AwaitSpec = { path: PATH, until: '${ .read.left == 0 }' }
const KEY_HEADERS = { 'X-Snowplow-Refresh-Class': 'restactions', 'X-Snowplow-Refresh-Key': 'k1' }

type Answer = { body?: unknown; headers?: Record<string, string>; status?: number }
/** A server that answers the reads one by one, in the order given (the last one repeats). */
const server = (answers: Answer[]) => {
  const urls: string[] = []
  const fetchMock = vi.fn((url: string, _init?: RequestInit) => {
    urls.push(url)
    const [answer] = answers.slice(Math.min(urls.length - 1, answers.length - 1))
    const status = answer.status ?? 200

    return Promise.resolve({
      headers: new Headers(answer.headers ?? KEY_HEADERS),
      ok: status >= 200 && status < 300,
      status,
      text: () => Promise.resolve(JSON.stringify(answer.body ?? { left: 1 })),
    } as unknown as Response)
  })
  vi.stubGlobal('fetch', fetchMock)

  return { fetchMock, urls }
}

/** What `until` says: true only when `.read.left` is 0. */
const resolveJq = vi.fn((expression: string, input: unknown) => {
  const { read } = input as { read: { left?: number } }

  return Promise.resolve(expression.includes('left == 0') ? read.left === 0 : undefined)
})

const makeDeps = () => {
  const watches: Array<{ coords: unknown; key: string; refetch: () => void; stopped: boolean }> = []
  const deps: AwaitDeps = {
    apiBaseUrl: 'http://sp',
    getAccessToken: () => 'tok',
    resolveJq,
    watch: (coords, key, refetch) => {
      const entry = { coords, key, refetch, stopped: false }
      watches.push(entry)

      return () => { entry.stopped = true }
    },
  }

  return { deps, watches }
}
/** Lets the promises that are ready run. */
const settle = async () => {
  for (let i = 0; i < 20; i++) {
    // eslint-disable-next-line no-await-in-loop -- one turn of the promise queue at a time
    await Promise.resolve()
  }
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('an await entry', () => {
  it('reads once with the person\'s token and is done when `until` holds, without arming anything', async () => {
    const { fetchMock, urls } = server([{ body: { left: 0 } }])
    const { deps, watches } = makeDeps()
    const wait = startAwait(SPEC, {}, deps, {})
    expect(await wait.outcome).toEqual({ kind: 'done', read: { left: 0 } })
    expect(urls).toEqual([`http://sp${PATH}`])
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ headers: { Authorization: 'Bearer tok' }, method: 'GET' })
    expect(watches).toHaveLength(0)
  })

  it('when `until` does not hold it arms the stream with the coordinates and the key of that answer', async () => {
    server([{ body: { left: 2 } }])
    const { deps, watches } = makeDeps()
    const wait = startAwait(SPEC, {}, deps, {})
    await settle()
    expect(watches).toHaveLength(1)
    expect(watches[0].key).toBe('k1')
    expect(watches[0].coords).toEqual({ class: 'restactions', group: 'templates.krateo.io', name: 'left', namespace: 'ns', resource: 'restactions', version: 'v1' })
    wait.stop()
    await wait.outcome
  })

  it('reads again once per signal and is done when the answer to that read satisfies `until`; the stream is let go of then', async () => {
    const { urls } = server([{ body: { left: 2 } }, { body: { left: 1 } }, { body: { left: 0 } }])
    const { deps, watches } = makeDeps()
    const seen: unknown[] = []
    const wait = startAwait(SPEC, {}, deps, { onRead: (read) => seen.push(read) })
    await settle()
    watches[0].refetch()
    await settle()
    expect(urls).toHaveLength(2)
    expect(watches[0].stopped).toBe(false)
    watches[0].refetch()
    expect(await wait.outcome).toEqual({ kind: 'done', read: { left: 0 } })
    expect(urls).toHaveLength(3)
    expect(watches[0].stopped).toBe(true)
    expect(seen).toEqual([{ left: 2 }, { left: 1 }, { left: 0 }])
  })

  it('never reads on a timer: ten minutes pass and the only reads are the first one', async () => {
    const { urls } = server([{ body: { left: 2 } }])
    const { deps } = makeDeps()
    const wait = startAwait(SPEC, {}, deps, {})
    await settle()
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000)
    expect(urls).toHaveLength(1)
    wait.stop()
    await wait.outcome
  })

  it('a check that does not give exactly `true` keeps the wait going, and an expression that cannot be evaluated does the same', async () => {
    server([{ body: { left: 5 } }])
    const { deps, watches } = makeDeps()
    const failing: AwaitDeps = { ...deps, resolveJq: () => Promise.reject(new Error('jq')) }
    const wait = startAwait(SPEC, {}, failing, {})
    await settle()
    expect(watches).toHaveLength(1)
    wait.stop()
    expect(await wait.outcome).toEqual({ kind: 'stopped', read: { left: 5 } })
  })

  it('a read that does not answer 2xx ends the wait with nothing further read and the stream let go of', async () => {
    const { urls } = server([{ body: { left: 2 } }, { status: 500 }])
    const { deps, watches } = makeDeps()
    const wait = startAwait(SPEC, {}, deps, {})
    await settle()
    watches[0].refetch()
    expect(await wait.outcome).toEqual({ kind: 'read-failed' })
    expect(watches[0].stopped).toBe(true)
    watches[0].refetch()
    await settle()
    expect(urls).toHaveLength(2)
  })

  it('a stop ends it for good: a signal after it reads nothing', async () => {
    const { urls } = server([{ body: { left: 2 } }])
    const { deps, watches } = makeDeps()
    const wait = startAwait(SPEC, {}, deps, {})
    await settle()
    wait.stop()
    expect(await wait.outcome).toEqual({ kind: 'stopped', read: { left: 2 } })
    expect(watches[0].stopped).toBe(true)
    watches[0].refetch()
    await settle()
    expect(urls).toHaveLength(1)
  })

  it('a path that is not /call? is refused before anything is read', async () => {
    const { urls } = server([{ body: { left: 0 } }])
    const { deps } = makeDeps()
    const wait = startAwait({ ...SPEC, path: '/api/v1/pods' }, {}, deps, {})
    expect(await wait.outcome).toEqual({ kind: 'bad-setup' })
    expect(urls).toHaveLength(0)
  })

  it('a path given as a ${…} jq expression is worked out over the submitted values', async () => {
    const { urls } = server([{ body: { left: 0 } }])
    const { deps } = makeDeps()
    const jq: AwaitDeps = { ...deps, resolveJq: vi.fn((expression: string, input: unknown) => Promise.resolve(expression.startsWith('${ "/call') ? `/call?name=${(input as { json: { n: string } }).json.n}` : true)) }
    const wait = startAwait({ ...SPEC, path: '${ "/call?name=" + .n }', until: '${ true }' }, { n: 'x' }, jq, {})
    expect((await wait.outcome).kind).toBe('done')
    expect(urls).toEqual(['http://sp/call?name=x'])
  })
})

describe('the first answer carries no refresh key (a cold address)', () => {
  it('reads once more straight away, not on a timer, and arms with the key of the second answer', async () => {
    const { urls } = server([{ body: { left: 2 }, headers: {} }, { body: { left: 2 } }])
    const { deps, watches } = makeDeps()
    const wait = startAwait(SPEC, {}, deps, {})
    await settle()
    expect(urls).toHaveLength(2)
    expect(watches).toHaveLength(1)
    expect(watches[0].key).toBe('k1')
    wait.stop()
    await wait.outcome
  })

  it('with no key the second time either, it says the page cannot follow, arms nothing, reads nothing more by itself', async () => {
    const { urls } = server([{ body: { left: 2 }, headers: {} }])
    const { deps, watches } = makeDeps()
    const cannotFollow = vi.fn()
    const wait = startAwait(SPEC, {}, deps, { onCannotFollow: cannotFollow })
    await settle()
    expect(cannotFollow).toHaveBeenCalledTimes(1)
    expect(urls).toHaveLength(2)
    expect(watches).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000)
    expect(urls).toHaveLength(2)
    wait.stop()
    await wait.outcome
  })

  it('then only the person\'s own click reads: one read per click, and the wait ends when `until` holds', async () => {
    const { urls } = server([{ body: { left: 2 }, headers: {} }, { body: { left: 2 }, headers: {} }, { body: { left: 1 }, headers: {} }, { body: { left: 0 }, headers: {} }])
    const { deps } = makeDeps()
    const wait = startAwait(SPEC, {}, deps, {})
    await settle()
    expect(urls).toHaveLength(2)
    wait.checkNow()
    await settle()
    expect(urls).toHaveLength(3)
    wait.checkNow()
    expect(await wait.outcome).toEqual({ kind: 'done', read: { left: 0 } })
    expect(urls).toHaveLength(4)
  })
})

/**
 * A wait over a LIST (`expected`, `seen`, `listed`): the set means to see some entries go. It is over only when each of them
 * was seen in the list as it was when the person confirmed (`seen`) and is missing from a later COMPLETE read (`listed`).
 * An entry that was never seen, an error, a refused or an unreadable list never counts as gone, and a list that is empty from the
 * start while entries are expected is "cannot follow", never done.
 */
const LIST: AwaitSpec = { expected: '${ EXPECTED }', listed: '${ LISTED }', path: PATH, seen: '${ SEEN }' }
const names = (ids: string[]) => ({ items: ids.map((name) => ({ name })) })
const listJq = vi.fn((expression: string, input: unknown) => {
  const { before, read } = input as { before?: { expected?: string[]; seen?: string[] }; read?: { items?: unknown } }
  if (expression.includes('EXPECTED')) { return Promise.resolve(before?.expected) }
  if (expression.includes('SEEN')) { return Promise.resolve(before?.seen) }
  if (expression.includes('LISTED')) { return Promise.resolve(Array.isArray(read?.items) ? (read.items as Array<{ name: string }>).map((i) => i.name) : null) }

  return Promise.resolve(undefined)
})
const listDeps = (before: { expected: string[]; seen: string[] }) => {
  const made = makeDeps()

  return { ...made, deps: { ...made.deps, before, resolveJq: listJq } as AwaitDeps }
}

describe('a wait over a list: an entry that comes back, or a new one', () => {
  it('a new entry that was not in the confirmed list ends the wait as "new": nothing more is sent', async () => {
    server([{ body: names(['a', 'z']) }])
    const { deps } = listDeps({ expected: ['a'], seen: ['a'] })
    expect(await startAwait(LIST, {}, deps, {}).outcome).toMatchObject({ kind: 'new' })
  })

  it('an entry that disappears and comes back under the same name with a new uid is "new", neither still there nor gone', async () => {
    server([{ body: names(['uid-1']) }, { body: names(['uid-2']) }])
    const { deps, watches } = listDeps({ expected: ['uid-1'], seen: ['uid-1'] })
    const wait = startAwait(LIST, {}, deps, {})
    await settle()
    watches[0].refetch()
    expect(await wait.outcome).toMatchObject({ kind: 'new' })
  })

  it('a list that gives not an array (more pages left, a stage that failed) is not a complete read: a failed read, never gone', async () => {
    server([{ body: { items: [], more: true } }])
    const { deps } = listDeps({ expected: ['a'], seen: ['a'] })
    const jq = vi.fn((expression: string, input: unknown) => (expression.includes('LISTED') ? Promise.resolve(null) : listJq(expression, input)))
    expect(await startAwait(LIST, {}, { ...deps, resolveJq: jq }, {}).outcome).toEqual({ kind: 'read-failed' })
  })
})

describe('a wait over a list', () => {
  it('is over only when every expected entry was seen at the confirm and is missing from a later complete read', async () => {
    server([{ body: names(['a']) }, { body: names([]) }])
    const { deps, watches } = listDeps({ expected: ['a', 'b'], seen: ['a', 'b'] })
    const facts: unknown[] = []
    const wait = startAwait(LIST, {}, deps, { onNotYet: (_read, known) => facts.push(known) })
    await settle()
    expect(facts).toMatchObject([{ gone: ['b'], left: ['a'] }])
    watches[0].refetch()
    expect(await wait.outcome).toMatchObject({ kind: 'done' })
  })

  it('an entry that was never seen at the confirm is not gone when it is missing: the wait is not over and says it cannot follow', async () => {
    server([{ body: names([]) }])
    const { deps } = listDeps({ expected: ['a', 'c'], seen: ['a'] })
    const cannot = vi.fn()
    const done = vi.fn()
    const wait = startAwait(LIST, {}, deps, { onCannotFollow: cannot })
    void wait.outcome.then(done)
    await settle()
    expect(done).not.toHaveBeenCalled()
    expect(cannot).toHaveBeenCalledTimes(1)
  })

  it('an error, a refused or an unreadable list never counts as gone', async () => {
    for (const answer of [{ status: 500 }, { status: 403 }, { body: { items: 'nope' } }, { body: { other: 1 } }]) {
      server([answer])
      const { deps } = listDeps({ expected: ['a'], seen: ['a'] })
      // eslint-disable-next-line no-await-in-loop -- one answer at a time
      expect(await startAwait(LIST, {}, deps, {}).outcome).toEqual({ kind: 'read-failed' })
      vi.unstubAllGlobals()
    }
  })

  it('a list that is empty from the start while entries are expected is "cannot follow", not done', async () => {
    server([{ body: names([]) }])
    const { deps } = listDeps({ expected: ['x'], seen: [] })
    const cannot = vi.fn()
    const done = vi.fn()
    const wait = startAwait(LIST, {}, deps, { onCannotFollow: cannot })
    void wait.outcome.then(done)
    await settle()
    expect(done).not.toHaveBeenCalled()
    expect(cannot).toHaveBeenCalledTimes(1)
  })

  it('with nothing expected there is nothing to wait for: a wrong set-up, not done', async () => {
    server([{ body: names([]) }])
    const { deps } = listDeps({ expected: [], seen: [] })
    expect(await startAwait(LIST, {}, deps, {}).outcome).toEqual({ kind: 'bad-setup' })
  })

  it('a list wait given neither `until` nor the three expressions is a wrong set-up', async () => {
    server([{ body: names([]) }])
    const { deps } = listDeps({ expected: ['a'], seen: ['a'] })
    expect(await startAwait({ path: PATH }, {}, deps, {}).outcome).toEqual({ kind: 'bad-setup' })
    expect(await startAwait({ expected: '${ EXPECTED }', path: PATH }, {}, deps, {}).outcome).toEqual({ kind: 'bad-setup' })
  })
})

/** Measured against a real snowplow (check c): what a delete looks like to a wait. */
describe('what a delete looks like to the wait (measured)', () => {
  it('a deleted composition arrives as a signal on the list that was read: that read omits it and the wait is over', async () => {
    server([{ body: names(['a']) }, { body: names([]) }])
    const { deps, watches } = listDeps({ expected: ['a'], seen: ['a'] })
    const wait = startAwait(LIST, {}, deps, {})
    await settle()
    expect(watches).toHaveLength(1)
    watches[0].refetch()
    expect(await wait.outcome).toMatchObject({ kind: 'done' })
  })

  it('a deletion that never ends gives no signal: the wait stays open and reads nothing by itself', async () => {
    const { urls } = server([{ body: names(['a']) }])
    const { deps } = listDeps({ expected: ['a'], seen: ['a'] })
    const done = vi.fn()
    void startAwait(LIST, {}, deps, {}).outcome.then(done)
    await settle()
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000)
    expect(done).not.toHaveBeenCalled()
    expect(urls).toHaveLength(1)
  })

  it('a read of a single object that is gone answers 404: a failed read, never "gone"; and with no key it cannot follow', async () => {
    server([{ status: 404 }])
    const { deps } = makeDeps()
    expect(await startAwait(SPEC, {}, deps, {}).outcome).toEqual({ kind: 'read-failed' })
    server([{ body: { left: 1 }, headers: {} }])
    const cannot = vi.fn()
    startAwait(SPEC, {}, makeDeps().deps, { onCannotFollow: cannot })
    await settle()
    expect(cannot).toHaveBeenCalledTimes(1)
  })
})
