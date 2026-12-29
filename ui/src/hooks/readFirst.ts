import { isEqual } from 'lodash'

import { resolveRowMessageKeys, t } from '../i18n'
import { displayText } from '../utils/jq-expression'
import { SessionEndedError, sessionEndedOf } from '../utils/sessionEndedError'

import { fetchWithTimeout } from './actionFetch'
import type { ActionContext } from './useHandleActions'

/**
 * `readFirst` on a rest action: read what the action depends on right before it writes, and write only if it still holds.
 *
 * The page a person acts on was loaded some time ago; what it shows can be out of date by the time they press the button
 * (the object they picked was replaced, a version stopped being served). `readFirst` makes the action read again, with the
 * person's own sign-in, and build what it sends from THAT answer.
 *
 * The order (each runner calls these in this order, see `runRest`, `runRestOps`, `runRestFanOut`):
 *   1. `runReadFirst(..., 'first')`  the reads, then `mustHold`. Fails: nothing is built, nothing is asked, nothing is sent.
 *   2. the runner builds the payloads from `.read`, the confirmation shows them, the second factor is asked if needed.
 *   3. `recheckBeforeSend`            the reads run AGAIN, what will be sent is built again from the new answers, and only if
 *      `mustHold` still holds and the requests are identical to the ones the person confirmed is anything sent. The `when` of an
 *      `ops` entry is part of that: it is decided again from the new answers.
 *   4. a set that stopped part-way for a verification makes the same look again before it goes on (`looksOfSet`), for the writes still to
 *      be sent. The set's own writes are there by then: a check that holds only without them ends the set.
 *
 * ALL OR NOTHING: any read that is not 2xx, an answer that is not JSON, a path that cannot be made, or a `mustHold` that is
 * not exactly `true` stops the action. There is no fallback to the values the page was loaded with, anywhere.
 */

export interface ReadFirstRead {
  /** `.read.<name>`. */
  name: string
  /** The GET's path (text, or a `${…}` jq over `{json, read}`); it must begin with `/call?`. */
  path: string
  /** Name of an array field of the submitted values: one GET per element, in order; `.read.<name>` is then a list. A field that is not among the values has no elements. */
  each?: string
}

/** One check: it holds only when `that` is exactly `true`; its own words are what the person is told when it does not. */
export interface ReadFirstCheck {
  /** A `${…}` jq over `{json, read}`. */
  that: string
  message?: string
  /** Still here only when `messageParams` holds a `${…}` (see i18n/resolveKeys.ts, 'draw'): worked out when the check fails. */
  messageKey?: string
  messageParams?: Record<string, number | string>
}

export interface ReadFirstSpec {
  reads: ReadFirstRead[]
  /** Checked in order; the first that is not exactly `true` stops the action and says its own words. */
  mustHold?: ReadFirstCheck[]
}

/** The answers, by name: one parsed JSON value, or a list of them (in the order of the picked values) for a read with `each`. */
export type ReadAnswers = Record<string, unknown>

export type StopReason = 'bad-setup' | 'changed' | 'must-hold' | 'read-failed'

export type ReadFirstOutcome =
  | { ok: true; read: ReadAnswers }
  | { ok: false; reason: StopReason; sentence: string }

type Deps = Pick<ActionContext, 'apiBaseUrl' | 'getAccessToken' | 'resolveJq'>

const NAME = /^[a-z][A-Za-z0-9]*$/
/** The one door the portal reads through. */
const CALL_PREFIX = '/call?'

type ReadStop = Exclude<StopReason, 'must-hold'>
type One = { ok: true; value: unknown } | { ok: false; reason: ReadStop }

const readOne = async (path: string, json: Record<string, unknown>, read: ReadAnswers, deps: Deps): Promise<One> => {
  let resolved: unknown = path
  if (path.trim().startsWith('${')) {
    try {
      resolved = await deps.resolveJq(path, { json, read })
    } catch (error) {
      if (sessionEndedOf(error)) { throw error }
      console.error('[readFirst] a path could not be worked out:', error)

      return { ok: false, reason: 'read-failed' }
    }
  }
  if (typeof resolved !== 'string' || !resolved.startsWith(CALL_PREFIX)) { return { ok: false, reason: 'bad-setup' } }
  try {
    const res = await fetchWithTimeout(deps.apiBaseUrl + resolved, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${deps.getAccessToken()}` },
      method: 'GET',
    })
    if (res.status === 401) { throw new SessionEndedError(await res.json().catch(() => null)) }
    // Not there any more is a change, and trying again in a moment would not bring it back.
    if (res.status === 404) { return { ok: false, reason: 'changed' } }
    if (!res.ok) { return { ok: false, reason: 'read-failed' } }

    return { ok: true, value: JSON.parse(await res.text()) as unknown }
  } catch (error) {
    if (sessionEndedOf(error)) { throw error }
    console.error('[readFirst] a read failed:', error)

    return { ok: false, reason: 'read-failed' }
  }
}

/** A read list that cannot work as written. Checked before anything is sent anywhere. */
const wrongSetup = (spec: ReadFirstSpec, values: Record<string, unknown>): boolean => {
  if (!Array.isArray(spec.reads) || spec.reads.length === 0) { return true }
  const seen = new Set<string>()
  for (const read of spec.reads) {
    if (!NAME.test(read.name) || seen.has(read.name) || typeof read.path !== 'string') { return true }
    seen.add(read.name)
    // A field that was not submitted picks nothing; one that holds something else than a list is a mistake in the action.
    if (read.each !== undefined && values[read.each] !== undefined && !Array.isArray(values[read.each])) { return true }
  }

  return false
}

/** The reads, in the order they are listed (each may use the ones before it). `null` + the reason when one fails. */
const performReads = async (spec: ReadFirstSpec, values: Record<string, unknown>, deps: Deps): Promise<{ read: ReadAnswers } | { reason: ReadStop }> => {
  const read: ReadAnswers = {}
  for (const entry of spec.reads) {
    const elements: unknown[] = entry.each === undefined ? [undefined] : ((values[entry.each] ?? []) as unknown[])
    // eslint-disable-next-line no-await-in-loop -- reads run in the listed order: a later path may use an earlier answer
    const answers = await Promise.all(elements.map((element) => readOne(
      entry.path,
      entry.each === undefined ? values : { ...values, [entry.each]: element },
      read,
      deps,
    )))
    for (const answer of answers) {
      if (!answer.ok) { return { reason: answer.reason } }
    }
    read[entry.name] = entry.each === undefined ? (answers[0] as { value: unknown }).value : answers.map((answer) => (answer as { value: unknown }).value)
  }

  return { read }
}

/** The first check that does not hold (its place in the list), or -1 when they all do. Text that is not an expression is a check that could never fail: it stops the action instead. */
const firstFailing = async (spec: ReadFirstSpec, values: Record<string, unknown>, read: ReadAnswers, deps: Deps): Promise<number> => {
  for (const [index, check] of (spec.mustHold ?? []).entries()) {
    let holds = false
    if (check.that.trim().startsWith('${')) {
      try {
        // eslint-disable-next-line no-await-in-loop -- checked in order: the first that fails speaks
        holds = (await deps.resolveJq(check.that, { json: values, read })) === true
      } catch (error) {
        if (sessionEndedOf(error)) { throw error }
        console.error('[readFirst] a check could not be evaluated, so it does not hold:', error)
      }
    }
    if (!holds) { return index }
  }

  return -1
}

/** The words of one check that did not hold: its `message` (a `${…}` is rendered like `successMessage`; a key whose parameters hold a `${…}` is resolved now), else the generic sentence. */
const wordsOf = async (check: ReadFirstCheck, values: Record<string, unknown>, read: ReadAnswers, deps: Deps): Promise<string> => {
  const generic = t('app.common.actions.read-first.must-hold')
  const input = { json: values, read }
  const render = (expression: string) => deps.resolveJq(expression, input)
  let held: ReadFirstCheck = check
  if (check.messageKey && check.messageParams) {
    const params: Record<string, number | string> = {}
    for (const [name, value] of Object.entries(check.messageParams)) {
      // eslint-disable-next-line no-await-in-loop -- few parameters, in order
      params[name] = typeof value === 'string' && value.trim().startsWith('${') ? String(await displayText(() => render(value), '')) : value
    }
    held = { ...check, messageParams: params }
  }
  const resolved = resolveRowMessageKeys(held)
  const text = resolved.message
  if (!text) { return generic }

  return text.startsWith('${') ? displayText(() => render(text), generic) : text
}

const sentenceFor = (reason: Exclude<StopReason, 'must-hold'>): string => {
  switch (reason) {
    case 'bad-setup': return t('app.common.actions.read-first.bad-setup')
    case 'changed': return t('app.common.actions.read-first.changed')
    case 'read-failed': return t('app.common.actions.read-first.read-failed')
  }
}

/** Shows a stop: one sentence, nothing was sent. */
export const stopWith = (ctx: Pick<ActionContext, 'message' | 'notification' | 'setLoading'>, sentence: string): void => {
  ctx.message.destroy()
  ctx.notification.error({ description: sentence, message: t('app.common.actions.error-title') })
  ctx.setLoading(false)
}

/**
 * The reads and `mustHold`. 'first' is before anything is built; 'again' is right before the first write, where a `mustHold` that
 * no longer holds is a change since the person confirmed, and says so.
 */
export const runReadFirst = async (spec: ReadFirstSpec, values: Record<string, unknown>, deps: Deps, phase: 'again' | 'first'): Promise<ReadFirstOutcome> => {
  if (wrongSetup(spec, values)) { return { ok: false, reason: 'bad-setup', sentence: sentenceFor('bad-setup') } }
  const done = await performReads(spec, values, deps)
  if (!('read' in done)) {
    // Before the confirmation nobody was confirming yet: what changed, changed since the page was opened.
    const sentence = done.reason === 'changed' && phase === 'first' ? t('app.common.actions.read-first.must-hold') : sentenceFor(done.reason)

    return { ok: false, reason: done.reason, sentence }
  }
  const failing = await firstFailing(spec, values, done.read, deps)
  if (failing >= 0) {
    // Before the confirmation the check speaks with its own words; after it, what failed is a change since the person confirmed.
    return phase === 'first'
      ? { ok: false, reason: 'must-hold', sentence: await wordsOf((spec.mustHold ?? [])[failing], values, done.read, deps) }
      : { ok: false, reason: 'changed', sentence: sentenceFor('changed') }
  }

  return { ok: true, read: done.read }
}

/**
 * The first look of an action, before anything is built: `{}` when the action has no `readFirst`, `{ read }` with the answers, or
 * `null` when it stopped (a sentence is already shown, nothing is sent). An awaited-event navigation is single-resource by design and is refused.
 */
export const firstLook = async (
  action: { onEventNavigateTo?: unknown; readFirst?: ReadFirstSpec },
  values: Record<string, unknown>,
  ctx: Pick<ActionContext, 'apiBaseUrl' | 'getAccessToken' | 'message' | 'notification' | 'resolveJq' | 'setLoading'>,
): Promise<{ read?: ReadAnswers } | null> => {
  if (!action.readFirst) { return {} }
  if (action.onEventNavigateTo) {
    stopWith(ctx, t('app.common.actions.read-first.bad-setup'))

    return null
  }
  const first = await runReadFirst(action.readFirst, values, ctx, 'first')
  if (!first.ok) {
    stopWith(ctx, first.sentence)

    return null
  }

  return { read: first.read }
}

type LookDeps = Pick<ActionContext, 'apiBaseUrl' | 'getAccessToken' | 'message' | 'notification' | 'resolveJq' | 'setLoading'>

/**
 * Read again, build again, compare. `build` makes what would be sent from a set of answers (verb, path, body of every request, in
 * order); `confirmed` is what the person confirmed. Shows nothing and sends nothing, so it can be repeated: why it does not hold, or undefined.
 */
const compareAgain = async (spec: ReadFirstSpec, values: Record<string, unknown>, ctx: LookDeps, build: (read: ReadAnswers) => Promise<unknown>, confirmed: unknown): Promise<StopReason | undefined> => {
  const again = await runReadFirst(spec, values, ctx, 'again')
  if (!again.ok) { return again.reason }
  try {
    return isEqual(await build(again.read), confirmed) ? undefined : 'changed'
  } catch (error) {
    if (sessionEndedOf(error)) { throw error }
    console.error('[readFirst] what to send could not be built again:', error)

    return 'changed'
  }
}

/** Right before the first write (compareAgain). True = go on. False = a sentence was shown and nothing is sent. */
export const recheckBeforeSend = async (
  spec: ReadFirstSpec,
  values: Record<string, unknown>,
  ctx: LookDeps,
  build: (read: ReadAnswers) => Promise<unknown>,
  confirmed: unknown,
): Promise<boolean> => {
  const stopped = await compareAgain(spec, values, ctx, build, confirmed)
  if (stopped === undefined) { return true }
  // After the confirmation a check that no longer holds IS a change (runReadFirst 'again' reports it as one).
  stopWith(ctx, sentenceFor(stopped === 'must-hold' ? 'changed' : stopped))

  return false
}

/**
 * The two looks of a write set (SetDispatchOptions): before its first write, and again in the middle of it, after the pause of a
 * verification. The second compares only the writes still to be sent (those before them are made), and leaves the words to the set,
 * which knows what is done: "nothing was sent" would be untrue there. `{}` for an action that reads nothing first.
 */
export const looksOfSet = (
  spec: ReadFirstSpec | undefined,
  read: ReadAnswers | undefined,
  values: Record<string, unknown>,
  ctx: LookDeps,
  /** `from`: the place of the first write still to be sent. */
  build: (read: ReadAnswers, from: number) => Promise<readonly unknown[] | null>,
  confirmed: readonly unknown[],
): { beforeSend?: () => Promise<boolean>; lookAgain?: (from: number) => Promise<StopReason | undefined> } => {
  if (!spec || read === undefined) { return {} }

  return {
    beforeSend: () => recheckBeforeSend(spec, values, ctx, (again) => build(again, 0), confirmed),
    lookAgain: (from) => compareAgain(spec, values, ctx, async (again) => (await build(again, from))?.slice(from) ?? null, confirmed.slice(from)),
  }
}
