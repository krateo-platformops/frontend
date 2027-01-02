import { fetchWithTimeout } from './actionFetch'
import { buildRefreshCoords, forgetPart, recordRefreshHeaders, REFRESH_HEADER_CLASS, REFRESH_HEADER_KEY, refreshManager, type RefreshCoords } from './refreshSse'
import type { ActionContext } from './useHandleActions'

/**
 * The wait of an `ops` entry with `await`: the set goes on only when what the entry reads satisfies `until`.
 *
 * It reads with the person's own token through `/call?` (the one door the portal reads through), checks `until`, and, when it
 * does not hold yet, asks the platform's live-refresh stream to tell it when what it read changed. It reads AGAIN only
 *   - when that stream signals a change, and
 *   - after the stream reconnected (the refresh manager re-reads what is armed then).
 * It NEVER reads on a timer and has no time limit: it ends when `until` holds, when the person stops it, or when a read fails.
 *
 * A first answer that carries no refresh key (a cold address is not stamped yet) is read once more straight away, tied to the
 * missing key and not to a clock. If the key is still missing the page cannot follow: that is said (`onCannotFollow`) and
 * only the person's own click (`checkNow`) reads from then on.
 *
 * Over a LIST (`expected`, `seen`, `listed`) it is over only when every expected id was seen when the person confirmed and is missing from
 * a later complete read. An id that was never seen is never gone (that wait says it cannot follow and stays open), and a failed, refused
 * or unreadable list never counts as gone: it ends the wait as a failed read. An id in a complete read that was not in the confirmed list (a new entry, or one that came
 * back under a new id) ends it as `new`: the set must not go on. Ids are compared as the chart gives them: a uid where the read has one,
 * else namespace/name.
 */

export interface AwaitSpec {
  /** A `${…}` jq over `{json, before}`: the ids of the entries the set means to see go. */
  expected?: string
  /** A `${…}` jq over `{json, read}` of ONE complete read: the ids that list holds now; anything but an array is an unreadable list. */
  listed?: string
  /** The path of the GET: text, or a `${…}` jq over `.json`; it must begin with `/call?`. */
  path: string
  /** A `${…}` jq over `{json, before}`: the ids that the list held when the person confirmed (what the set read before its first write). */
  seen?: string
  /** A `${…}` jq over `{json, read, …facts}`; the wait ends only when it gives exactly `true`. Alone, or together with the list wait (then both must hold). */
  until?: string
}

/**
 * What a wait over a list knows (`expected`, `seen`, `listed`): `gone` are the expected ids that were seen at the confirm and are
 * missing from the last complete read; `left` the expected ids that are not gone. An id that was never seen is never gone.
 */
export interface AwaitFacts {
  before?: unknown
  expected?: string[]
  /** The ids of a complete read that were not in the confirmed list. */
  fresh?: string[]
  gone?: string[]
  left?: string[]
}

export type AwaitOutcome =
  | { kind: 'bad-setup' }
  | { kind: 'done'; read: unknown }
  /** A complete read lists an entry that was not in the confirmed list (or one that came back under a new id): the set must not go on. */
  | { kind: 'new'; read: unknown }
  | { kind: 'read-failed' }
  | { kind: 'stopped'; read: unknown }

export interface AwaitDeps extends Pick<ActionContext, 'apiBaseUrl' | 'getAccessToken' | 'resolveJq'> {
  /** What the set read right before its first write: the list as it was when the person confirmed. */
  before?: unknown
  /** Asks to be told when what was read changes: `refetch` is called on each signal. Returns what lets go of it. */
  watch?: (coords: RefreshCoords, key: string, refetch: () => unknown) => () => void
}

export interface AwaitHooks {
  /** Each answer that was read, in order. */
  onRead?: (read: unknown, facts: AwaitFacts) => void
  /** An answer after which the wait is not over yet: it goes on (called before it is armed). */
  onNotYet?: (read: unknown, facts: AwaitFacts) => void
  /** The page cannot follow what is read: only `checkNow` reads from here on. */
  onCannotFollow?: () => void
}

export interface AwaitHandle {
  /** One read now, by the person's own click. */
  checkNow: () => void
  outcome: Promise<AwaitOutcome>
  /** Ends the wait; what was sent before it is not undone. */
  stop: () => void
}

const CALL_PREFIX = '/call?'
let counter = 0

type Answered = { cls: string | null; headers: Headers; key: string | null; ok: true; path: string; value: unknown }
type Failed = { ok: false; reason: 'bad-setup' | 'read-failed' }

export const startAwait = (spec: AwaitSpec, values: Record<string, unknown>, deps: AwaitDeps, hooks: AwaitHooks): AwaitHandle => {
  counter += 1
  const part = `await:${counter}`
  const watch = deps.watch ?? ((coords: RefreshCoords, key: string, refetch: () => unknown) => refreshManager.arm(part, coords, key, refetch))
  let finished = false
  let lastRead: unknown
  let release: (() => void) | undefined
  let busy = false
  let again = false
  let resolveOutcome: (outcome: AwaitOutcome) => void = () => undefined
  const outcome = new Promise<AwaitOutcome>((resolve) => { resolveOutcome = resolve })

  const isOver = (): boolean => finished
  const listWait = spec.expected !== undefined || spec.listed !== undefined || spec.seen !== undefined
  const complete = spec.expected !== undefined && spec.listed !== undefined && spec.seen !== undefined
  let facts: AwaitFacts = { before: deps.before }
  let expected: string[] | undefined
  let seen: string[] | undefined
  let unseenExpected = false
  let cannotFollow = false

  const finish = (result: AwaitOutcome): void => {
    if (finished) { return }
    finished = true
    release?.()
    release = undefined
    forgetPart(part)
    resolveOutcome(result)
  }

  const readOnce = async (): Promise<Answered | Failed> => {
    let resolved: unknown = spec.path
    if (spec.path.trim().startsWith('${')) {
      try {
        resolved = await deps.resolveJq(spec.path, { json: values })
      } catch (error) {
        console.error('[await] a path could not be worked out:', error)

        return { ok: false, reason: 'read-failed' }
      }
    }
    if (typeof resolved !== 'string' || !resolved.startsWith(CALL_PREFIX)) { return { ok: false, reason: 'bad-setup' } }
    try {
      const res = await fetchWithTimeout(deps.apiBaseUrl + resolved, {
        headers: { Accept: 'application/json', Authorization: `Bearer ${deps.getAccessToken()}` },
        method: 'GET',
      })
      if (!res.ok) { return { ok: false, reason: 'read-failed' } }

      return { cls: res.headers.get(REFRESH_HEADER_CLASS), headers: res.headers, key: res.headers.get(REFRESH_HEADER_KEY), ok: true, path: resolved, value: JSON.parse(await res.text()) as unknown }
    } catch (error) {
      console.error('[await] a read failed:', error)

      return { ok: false, reason: 'read-failed' }
    }
  }

  const idsOf = async (expression: string, input: Record<string, unknown>): Promise<string[] | undefined> => {
    try {
      const value = await deps.resolveJq(expression, input)

      return Array.isArray(value) && value.every((id) => typeof id === 'string') ? value : undefined
    } catch (error) {
      console.error('[await] a list of ids could not be worked out:', error)

      return undefined
    }
  }

  /** The list wait's facts from one complete read; `null` when the list is unreadable (never "gone"). */
  const factsOf = async (read: unknown): Promise<AwaitFacts | null> => {
    const present = await idsOf(spec.listed ?? '', { json: values, read })
    if (!present || !expected || !seen) { return null }
    const gone = expected.filter((id) => seen?.includes(id) && !present.includes(id))

    return { before: deps.before, expected, fresh: present.filter((id) => !seen?.includes(id)), gone, left: expected.filter((id) => !gone.includes(id)) }
  }

  const untilHolds = async (read: unknown): Promise<boolean> => {
    if (!spec.until?.trim().startsWith('${')) { return false }
    try {
      return (await deps.resolveJq(spec.until, { json: values, read, ...facts })) === true
    } catch (error) {
      console.error('[await] `until` could not be evaluated, so it does not hold:', error)

      return false
    }
  }

  /** One read and the check. `null` when the wait ended (or it is over), else what was answered. */
  const step = async (): Promise<Answered | null> => {
    const answer = await readOnce()
    if (finished) { return null }
    if (!answer.ok) {
      finish({ kind: answer.reason })

      return null
    }
    lastRead = answer.value
    // What this wait has seen, for the live list: snowplow compares it, so a change between this read and the opening of the stream is told.
    recordRefreshHeaders(part, new URL(`http://x${answer.path}`).searchParams, answer.headers)
    let holds = true
    if (listWait) {
      const known = await factsOf(answer.value)
      if (finished) { return null }
      if (!known) {
        finish({ kind: 'read-failed' })

        return null
      }
      facts = known
      if (known.fresh?.length) {
        hooks.onRead?.(answer.value, facts)
        finish({ kind: 'new', read: answer.value })

        return null
      }
      holds = !unseenExpected && known.left?.length === 0
    }
    hooks.onRead?.(answer.value, facts)
    if (spec.until !== undefined) {
      holds = holds && await untilHolds(answer.value)
    }
    if (finished) { return null }
    if (holds) {
      finish({ kind: 'done', read: answer.value })

      return null
    }
    hooks.onNotYet?.(answer.value, facts)

    return answer
  }

  /** One read per signal (or click); one that arrives during a read is read once more after it, never lost. */
  const refresh = async (): Promise<void> => {
    if (finished) { return }
    if (busy) {
      again = true

      return
    }
    busy = true
    do {
      again = false
      // eslint-disable-next-line no-await-in-loop -- reads run one after the other
      await step()
    } while (again && !isOver())
    // eslint-disable-next-line require-atomic-updates -- `busy` only says that a read is running; a signal that came during it is `again`
    busy = false
  }

  const arm = (answer: Answered): boolean => {
    if (!answer.key || (answer.cls !== 'widgets' && answer.cls !== 'widgetContent' && answer.cls !== 'restactions')) { return false }
    const coords = buildRefreshCoords(new URL(`http://x${answer.path}`).searchParams, answer.cls)
    if (!coords) { return false }
    release = watch(coords, answer.key, () => refresh())

    return true
  }

  void (async () => {
    busy = true
    if ((listWait && !complete) || (!listWait && spec.until === undefined)) {
      finish({ kind: 'bad-setup' })

      return
    }
    if (listWait) {
      expected = await idsOf(spec.expected ?? '', { before: deps.before, json: values })
      seen = await idsOf(spec.seen ?? '', { before: deps.before, json: values })
      if (!expected || !seen || expected.length === 0) {
        finish({ kind: 'bad-setup' })

        return
      }
      unseenExpected = expected.some((id) => !seen?.includes(id))
    }
    let answer = await step()
    if (answer && !arm(answer)) {
      // No refresh key: one more read straight away, tied to the missing key, not to a clock.
      answer = await step()
      if (answer && !arm(answer)) {
        cannotFollow = true
        hooks.onCannotFollow?.()
      }
    }
    if (answer && unseenExpected && !cannotFollow) { hooks.onCannotFollow?.() }
    busy = false
    if (again && !isOver()) { void refresh() }
  })()

  return {
    checkNow: () => { void refresh() },
    outcome,
    stop: () => { finish({ kind: 'stopped', read: lastRead }) },
  }
}
