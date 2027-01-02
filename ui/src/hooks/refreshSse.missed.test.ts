// @vitest-environment jsdom
/**
 * NOTHING A PAGE SHOWS IS LEFT BEHIND although each part is read only once: what changes before the stream lists a part, after the part
 * came back, or while the stream was dead is read, and never answered with what the page shows already.
 */
/* eslint-disable no-template-curly-in-string -- these tests intentionally use literal ${...} (the jq DSL). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { startAwait } from './awaitOp'
import { __resetRefreshEntries, getRefreshEntry, olderResponseSeconds, recordRefreshHeaders, refreshManager as manager } from './refreshSse'
import { CRED, event, params, type Sent, streamAnswer, WORD } from './refreshSse.wireFixture'

const KEY = 'a'.repeat(64)
const PATH = '/call?apiVersion=templates.krateo.io/v1&resource=restactions&name=left&namespace=ns'
const lists: Sent[][] = []
const reads: string[] = []
const older: boolean[] = []
const disarms = new Map<string, () => void>()
/** What the awaited RESTAction answers now, and whether snowplow stores it. */
let left: number
let digests: boolean
let calls: number
/** What happens in the cluster while the list is on its way to `/refreshes`. */
let onSubscribe: () => void
/** The streams that are opened send no keepalive. */
let silent: boolean
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)

const answer = (name: string, stored: boolean, askedAt = Date.now()) => {
  const headers: Record<string, string> = stored ? { 'X-Snowplow-Refresh-Class': 'widgets', 'X-Snowplow-Refresh-Digest': `v1.${name}`, 'X-Snowplow-Refresh-Key': `key-${name}` } : {}
  recordRefreshHeaders(name, params(name), new Headers({ ...WORD, ...headers }), undefined, askedAt)
}
const arm = (name: string, stored: boolean) => {
  const entry = getRefreshEntry(name)!
  disarms.set(name, manager.arm(name, entry.coords, entry.key, () => {
    reads.push(name)
    older.push(manager.takeOlderResponse(name))
    answer(name, stored)
    return Promise.resolve()
  }, entry.bodyOnly, undefined, entry.quiet))
}
const mount = async (name: string, stored: boolean) => {
  answer(name, stored)
  arm(name, stored)
  await pass(500)
}

beforeEach(() => {
  vi.useFakeTimers()
  __resetRefreshEntries()
  manager.reset()
  for (const list of [lists, reads, older]) { list.length = 0 }
  disarms.clear()
  left = 1
  digests = true
  calls = 0
  onSubscribe = () => undefined
  silent = false
  manager.configure('https://snowplow.example', CRED)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
    if (url.includes('/call')) {
      calls += 1
      const headers = { ...WORD, 'X-Snowplow-Refresh-Class': 'restactions', 'X-Snowplow-Refresh-Key': KEY, ...(digests ? { 'X-Snowplow-Refresh-Digest': `v1.${left}` } : {}) }
      return Promise.resolve(new Response(JSON.stringify({ left }), { headers }))
    }
    const list = JSON.parse(init?.body as string) as Sent[]
    lists.push(list)
    onSubscribe()
    // As snowplow does: what is held is compared; without it a part brings an event only if its key is another one by now.
    const behind = ({ held, key, name }: Sent) => {
      if (held !== undefined) { return key === KEY && held !== `v1.${left}` }
      return key !== KEY && key !== `derived-${name}`
    }
    const first = list.filter(behind).map(({ key, name }) => event(`${key} ${key === KEY ? KEY : `derived-${name}`}`)).join('')
    return Promise.resolve(streamAnswer(WORD, first, () => undefined, silent))
  }))
})
afterEach(() => {
  manager.reset()
  __resetRefreshEntries()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('an action that waits for something (await)', () => {
  const wait = () => {
    const result = { ended: '' }
    const handle = startAwait({ path: PATH, until: '${ .read.left == 0 }' }, {}, {
      apiBaseUrl: 'https://snowplow.example',
      getAccessToken: () => 'test-token',
      resolveJq: (_expression: string, input: unknown) => Promise.resolve((input as { read: { left: number } }).read.left === 0),
    }, {})
    void handle.outcome.then(({ kind }) => { result.ended = kind })
    return { handle, result }
  }

  it.each([true, false])('what it waits for happens between its first read and the opening of the stream (answer stored: %s)', async (stored) => {
    digests = stored
    // The page is open and its stream is connected, as it is when somebody confirms.
    await mount('other', true)
    onSubscribe = () => { left = 0 }
    const { result } = wait()
    await pass(600_000)
    expect(lists.at(-1)?.find(({ key }) => key === KEY)?.held).toBe(stored ? 'v1.1' : undefined)
    expect({ calls, ended: result.ended }).toEqual({ calls: 2, ended: 'done' })
  })

  it('it has happened before the first read: the wait ends at once', async () => {
    left = 0
    const { result } = wait()
    await pass(1000)
    expect({ calls, ended: result.ended }).toEqual({ calls: 1, ended: 'done' })
  })

  it('nothing happens: it is read once, however often the stream opens, and nothing of it is kept when it is stopped', async () => {
    await mount('other', true)
    const { handle, result } = wait()
    await pass(1000)
    await mount('third', true)
    await pass(600_000)
    expect(calls).toBe(1)
    // The waits are numbered: this is the one that has a record.
    const part = Array.from({ length: 50 }, (_unused, number) => `await:${number}`).find((id) => getRefreshEntry(id)) ?? ''
    expect(getRefreshEntry(part)).toBeDefined()
    handle.stop()
    await pass(0)
    expect(result.ended).toBe('stopped')
    expect(getRefreshEntry(part)).toBeUndefined()
  })
})

describe('a part without a digest', () => {
  it('comes back to the page: its read is not content with what is on the page already', async () => {
    await mount('outside', false)
    await mount('other', true)
    expect(older).toEqual([true])
    disarms.get('outside')!()
    await pass(20_000)
    reads.splice(0)
    older.splice(0)
    arm('outside', false)
    await pass(1000)
    expect({ older, reads }).toEqual({ older: [false], reads: ['outside'] })
  })

  it('is read anew when the open stream was silent for an hour and the next one opens', async () => {
    silent = true
    await mount('outside', false)
    await mount('other', true)
    await pass(3_600_000)
    reads.splice(0)
    older.splice(0)
    await mount('third', true)
    await pass(1000)
    expect({ older, reads }).toEqual({ older: [false], reads: ['outside'] })
  })

  it('is not read when the open stream brought its keepalives all that time', async () => {
    await mount('outside', false)
    await mount('other', true)
    await pass(3_600_000)
    reads.splice(0)
    await mount('third', true)
    await pass(1000)
    expect(reads).toEqual([])
  })

  describe('with a stage that fails', () => {
    /** A read is answered only by `finish`; otherwise at once. */
    let hold: boolean
    let finish: () => void
    let works: boolean
    const record = () => {
      const failed: Record<string, string> = works ? {} : { 'X-Snowplow-Stage-Outcomes': JSON.stringify([{ name: 'rows', ok: false, reason: 'Timeout' }]) }
      recordRefreshHeaders('failing', params('failing'), new Headers({ ...WORD, ...failed }), undefined, Date.now())
    }
    beforeEach(() => {
      hold = false
      works = false
      finish = () => undefined
      record()
      const entry = getRefreshEntry('failing')!
      manager.arm('failing', entry.coords, entry.key, () => {
        reads.push('failing')
        older.push(manager.takeOlderResponse('failing'))
        if (!hold) {
          record()
          return Promise.resolve()
        }
        return new Promise<void>((resolve) => {
          finish = () => {
            record()
            resolve()
          }
        })
      }, entry.bodyOnly, undefined, entry.quiet)
    })

    it('is read at each opening that happens anyway, never by the clock, until an answer is whole', async () => {
      await pass(3_600_000)
      expect(reads).toEqual(['failing'])
      await mount('drawer', true)
      await pass(3_600_000)
      expect(reads).toEqual(['failing', 'failing'])
      works = true
      await mount('tab', true)
      await mount('another tab', true)
      await pass(3_600_000)
      expect(reads).toEqual(['failing', 'failing', 'failing'])
      expect(older).toEqual([false, false, false])
    })

    it('20 openings while one slow read of it runs: no other read is asked for', async () => {
      hold = true
      await pass(500)
      expect(reads).toEqual(['failing'])
      for (let number = 0; number < 20; number += 1) {
        // eslint-disable-next-line no-await-in-loop -- one after the other is the point
        await mount(`part-${number}`, true)
      }
      expect(lists).toHaveLength(21)
      finish()
      await pass(60_000)
      expect(reads).toEqual(['failing'])
      hold = false
      await mount('drawer', true)
      expect(reads).toEqual(['failing', 'failing'])
    })
  })

  it('a read that somebody asks for while the stream\'s own one runs gets a new answer', async () => {
    answer('outside', false)
    const entry = getRefreshEntry('outside')!
    manager.arm('outside', entry.coords, entry.key, () => {
      older.push(manager.takeOlderResponse('outside'), manager.takeOlderResponse('outside'))
    }, entry.bodyOnly, undefined, entry.quiet)
    expect(manager.takeOlderResponse('outside')).toBe(false)
    await pass(1000)
    expect(older).toEqual([true, false])
  })
})

describe('how old the response of an outside service may be', () => {
  const since = (ms: number, age?: string) => {
    recordRefreshHeaders('a', params('a'), new Headers(age ? { Age: age } : {}), undefined, Date.now() - ms)
    return olderResponseSeconds('a')
  }

  it('is never older than what the page shows, not by a part of a second, and never more than a minute', () => {
    expect(since(3999)).toBe(3)
    expect(since(3200, '10')).toBe(13)
    expect(since(50_000, '30')).toBe(60)
  })

  it('is nothing where the page shows no answer, or one that was asked for less than a second ago', () => {
    expect(olderResponseSeconds('never read')).toBeUndefined()
    expect(since(999)).toBeUndefined()
  })
})
