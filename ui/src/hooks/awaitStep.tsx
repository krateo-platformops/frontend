/**
 * One `await` entry of a set, carried out: the wait itself (awaitOp.ts) and the window that shows it (awaitWindow.tsx).
 *
 * The window opens only when a read says `until` does not hold yet (a wait that is over at the first read shows nothing). It says the entry's title,
 * its sentence (worked out again at each read), the list it gives and, below, how to stop. The window belongs to the SET: it stays up
 * while the write after the wait is sent, and the set closes it on success or turns it into the report of a refusal.
 */
import { getLocale, resolveRowMessageKeys, t } from '../i18n'
import { displayText } from '../utils/jq-expression'

import { startAwait, type AwaitFacts, type AwaitHandle, type AwaitSpec } from './awaitOp'
import type { AwaitView, AwaitViewEntry, AwaitWindow } from './awaitWindow'
import type { ActionContext } from './useHandleActions'

type Words = 'doneLabel' | 'keepOpenMessage' | 'message' | 'newMessage' | 'note' | 'otherLabel' | 'progress' | 'refusedTitle' | 'stopLabel' | 'stoppedMessage' | 'stoppedNote' | 'stoppedTitle' | 'title' | 'waitingLabel'

/** The entry of `ops` as the schema gives it: what it reads, when it is over, and every text it says (each with its catalog key). */
export type AwaitStepSpec = AwaitSpec & { entries?: string } & Partial<Record<Words, string>> & Partial<Record<`${Words}Key`, string>> & Partial<Record<`${Words}Params`, Record<string, number | string>>>

export interface AwaitStep {
  /** What the set read right before its first write (the list as it was when the person confirmed), for a wait over a list. */
  before?: unknown
  /** `.json` of every `${…}` of the entry: the submitted values, or the action's own payload. */
  json: Record<string, unknown>
  spec: AwaitStepSpec
}

type StepContext = Pick<ActionContext, 'apiBaseUrl' | 'getAccessToken' | 'resolveJq'> & Partial<Pick<ActionContext, 'waitWindow'>>

/** What the set keeps of the waits it has carried out: the window (one for the whole set) and what was last read, to turn into a report. */
export interface AwaitSession {
  json: Record<string, unknown>
  last?: unknown
  lastFacts?: AwaitFacts
  lastEntries: AwaitViewEntry[]
  spec: AwaitStepSpec
  window?: AwaitWindow
}

export type AwaitStepResult =
  | { kind: 'done'; session: AwaitSession }
  | { kind: 'failed'; sentence: string; session: AwaitSession }
  | { kind: 'stopped'; sentence: string; session: AwaitSession }

const TIME = { hour: '2-digit', minute: '2-digit' } as const

/** A text of the entry in the viewer's language: its catalog message (parameters that are a `${…}` are worked out now), else its literal; a `${…}` text is worked out now. */
const wordOf = async (spec: AwaitStepSpec, field: Words, ctx: StepContext, input: Record<string, unknown>, extraParams: Record<string, string> = {}): Promise<string> => {
  const key = spec[`${field}Key`]
  const params: Record<string, number | string> = { ...extraParams }
  if (key) {
    for (const [name, value] of Object.entries(spec[`${field}Params`] ?? {})) {
      // eslint-disable-next-line no-await-in-loop -- few parameters, in order
      params[name] = typeof value === 'string' && value.trim().startsWith('${') ? String(await displayText(() => ctx.resolveJq(value, input), '')) : value
    }
  }
  const held = { [field]: spec[field], ...(key ? { [`${field}Key`]: key, [`${field}Params`]: params } : {}) }
  const resolved = (resolveRowMessageKeys(held) as Record<string, unknown>)[field]
  const text = typeof resolved === 'string' ? resolved : ''
  const withSince = extraParams.since && !key ? text.replace('{since}', extraParams.since) : text

  return withSince.startsWith('${') ? displayText(() => ctx.resolveJq(withSince, input), '') : withSince
}

const entriesOf = async (spec: AwaitStepSpec, ctx: StepContext, input: Record<string, unknown>): Promise<AwaitViewEntry[]> => {
  if (!spec.entries) { return [] }
  let listed: unknown
  try {
    listed = await ctx.resolveJq(spec.entries, input)
  } catch (error) {
    console.error('[await] the list could not be worked out:', error)

    return []
  }
  if (!Array.isArray(listed)) { return [] }
  const entries: AwaitViewEntry[] = []
  for (const item of listed as Array<{ name?: unknown; namespace?: unknown; since?: unknown; state?: unknown }>) {
    const state = item.state === 'done' || item.state === 'other' ? item.state : 'waiting'
    const since = typeof item.since === 'string' ? item.since : undefined
    const at = since ? new Date(since) : undefined
    const shown = at && !Number.isNaN(at.getTime()) ? at.toLocaleTimeString(getLocale(), TIME) : ''
    const field = ({ done: 'doneLabel', other: 'otherLabel', waiting: 'waitingLabel' } as const)[state]
    // eslint-disable-next-line no-await-in-loop -- a list of a few, in order
    const label = await wordOf(spec, field, ctx, input, shown ? { since: shown } : {})
    entries.push({ label, name: typeof item.name === 'string' ? item.name : '', ...(typeof item.namespace === 'string' && item.namespace ? { namespace: item.namespace } : {}), state, ...(since ? { since } : {}) })
  }

  return entries
}

/** The set is over: the window goes. */
export const closeAwaitSession = (session: AwaitSession | undefined): void => { session?.window?.close() }

/** The set was refused after the wait: the window says so, with the refused write's own words and the list as it was last read. */
export const refuseAwaitSession = async (session: AwaitSession, ctx: StepContext, message: string): Promise<void> => {
  const title = await wordOf(session.spec, 'refusedTitle', ctx, { json: session.json, read: session.last, ...session.lastFacts })
  session.window?.update({ entries: session.lastEntries, message, phase: 'ended', stopLabel: '', title, tone: 'error' })
}

export const runAwaitStep = async (step: AwaitStep, ctx: StepContext, previous?: AwaitSession): Promise<AwaitStepResult> => {
  const { before, json, spec } = step
  const session: AwaitSession = { json, lastEntries: [], spec, ...(previous?.window ? { window: previous.window } : {}) }
  let sequence = 0
  const control: { handle?: AwaitHandle } = {}
  let cannotFollow: AwaitView['cannotFollow']

  const viewOf = async (read: unknown): Promise<AwaitView> => {
    const input = { json, read, ...session.lastFacts }
    // eslint-disable-next-line require-atomic-updates -- one view at a time per wait: `sequence` drops the answer of an older one
    session.lastEntries = await entriesOf(spec, ctx, input)

    return {
      cannotFollow,
      entries: session.lastEntries,
      keepOpen: await wordOf(spec, 'keepOpenMessage', ctx, input) || undefined,
      message: await wordOf(spec, 'message', ctx, input) || undefined,
      note: await wordOf(spec, 'note', ctx, input) || undefined,
      phase: 'waiting',
      progress: await wordOf(spec, 'progress', ctx, input) || undefined,
      stopLabel: await wordOf(spec, 'stopLabel', ctx, input) || t('app.common.actions.await.stop'),
      title: await wordOf(spec, 'title', ctx, input),
      tone: 'info',
    }
  }
  const show = async (read: unknown): Promise<void> => {
    sequence += 1
    const mine = sequence
    const view = await viewOf(read)
    if (mine !== sequence) { return }
    if (session.window) {
      session.window.update(view)
    } else if (ctx.waitWindow) {
      session.window = ctx.waitWindow(view, { onCheckNow: () => control.handle?.checkNow(), onStop: () => control.handle?.stop() })
    }
  }

  control.handle = startAwait(spec, json, { apiBaseUrl: ctx.apiBaseUrl, before, getAccessToken: ctx.getAccessToken, resolveJq: ctx.resolveJq }, {
    onCannotFollow: () => {
      cannotFollow = { checkLabel: t('app.common.actions.await.check-now'), sentence: t('app.common.actions.await.cannot-follow') }
      void show(session.last)
    },
    onNotYet: (read, facts) => {
      session.last = read
      session.lastFacts = facts
      void show(read)
    },
    onRead: (read, facts) => {
      session.last = read
      session.lastFacts = facts
    },
  })
  const outcome = await control.handle.outcome

  if (outcome.kind === 'done') { return { kind: 'done', session } }
  if (outcome.kind === 'stopped') {
    const input = { json, read: outcome.read, ...session.lastFacts }
    const sentence = await wordOf(spec, 'stoppedMessage', ctx, input)
    sequence += 1
    const title = await wordOf(spec, 'stoppedTitle', ctx, input)
    const note = await wordOf(spec, 'stoppedNote', ctx, input)
    session.window?.update({ entries: session.lastEntries, message: sentence, ...(note ? { note } : {}), phase: 'ended', stopLabel: '', title, tone: 'warning' })

    return { kind: 'stopped', sentence, session }
  }
  if (outcome.kind === 'new') {
    // An entry that was not in the confirmed list: the set does not go on, and the window says so as a refusal.
    const input = { json, read: outcome.read, ...session.lastFacts }
    const sentence = await wordOf(spec, 'newMessage', ctx, input) || t('app.common.actions.await.new-entry')
    sequence += 1
    // eslint-disable-next-line require-atomic-updates -- the wait is over: nothing else writes the list now
    session.lastEntries = await entriesOf(spec, ctx, input)
    const title = await wordOf(spec, 'refusedTitle', ctx, input)
    session.window?.update({ entries: session.lastEntries, message: sentence, phase: 'ended', stopLabel: '', title, tone: 'error' })

    return { kind: 'stopped', sentence, session }
  }
  closeAwaitSession(session)

  return { kind: 'failed', sentence: outcome.kind === 'bad-setup' ? t('app.common.actions.await.bad-setup') : t('app.common.actions.await.read-failed'), session }
}
