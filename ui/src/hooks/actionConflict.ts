import { cloneDeep, set } from 'lodash'

import type { ResourcesRefs, WidgetAction } from '../types/Widget'
import type { RestApiResponse } from '../utils/types'
import { getResourceRef } from '../utils/utils'

import { fetchWithTimeout, parseJsonResponse } from './actionFetch'
import { verifyPassed } from './actionVerify'
import type { BlastRadius, BlastRadiusSet } from './blastRadius.types'
import { withoutProvenanceHeader } from './callProvenance'
import { beginWriteProvenance, type WriteProvenance, type WriteProvenanceContext } from './provenance'

/**
 * `onConflict` on a rest action: what to do when the server refuses the write with 409.
 *
 * The object changed since the page read it. The action reads it again (`reread`), asks the chart's own comparison
 * (`unchanged`, a jq expression over what the page showed and what is there now) whether anything the page showed has
 * changed, and only when the answer is exactly `true` sends the same write once more, with the new `resourceVersion`.
 * Everything else stops with the error: an object that cannot be read, nothing shown to compare with, a comparison that
 * fails, a second 409. Nothing is repeated on a guess, and never more than once.
 *
 * The repeat is a write, so an action that reads first (`readFirst`) is checked again right before it: `beforeSend` runs after the
 * comparison and before the send, and a repeat it does not allow is not sent (`withheld`): the check has said why.
 */
export interface OnConflict {
  reread: string
  shown: Record<string, string>
  unchanged: string
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** The `metadata.resourceVersion` the write carries, when it carries one. Without it a 409 is not known to be a conflict (it may be "already exists"). */
export const resourceVersionOf = (payload: unknown): string | undefined => {
  const metadata = isObject(payload) ? payload.metadata : undefined
  const version = isObject(metadata) ? metadata.resourceVersion : undefined
  return typeof version === 'string' && version !== '' ? version : undefined
}

/** The payload with ONLY `metadata.resourceVersion` replaced; the input is not touched. */
export const withResourceVersion = <T>(payload: T, version: string): T => set(cloneDeep(payload) as object, ['metadata', 'resourceVersion'], version) as T

/** Whether the action may repeat its write on a 409 at all: it asked for it and the write carries a resourceVersion. */
export const conflictApplies = (onConflict: OnConflict | undefined, status: number, payload: unknown): onConflict is OnConflict =>
  onConflict !== undefined && status === 409 && resourceVersionOf(payload) !== undefined

/** What `repeatOnConflict` needs, all of it handed in: it opens no connection of its own. */
export interface ConflictDeps<T> {
  onConflict: OnConflict
  payload: unknown
  /** Reads the object again: the answer, or null when it could not be read (refused, not found, not an object, network). */
  readCurrent: () => Promise<unknown>
  /** Evaluates a `${…}` expression over `.json`/`.response` and the extra values given. */
  evaluate: (expression: string, extra: Record<string, unknown>) => Promise<unknown>
  /** Sends the write once more with this payload and says how it ended. */
  send: (payload: unknown) => Promise<T>
  /** Asked right before the repeat is sent; false withholds it (the one asking has already said why). */
  beforeSend?: () => Promise<boolean>
}

export type ConflictResult<T> =
  | { kind: 'sent'; sent: T }
  | { kind: 'stopped'; current: unknown; shown: Record<string, string> }
  | { kind: 'withheld' }

/** The one repeat. See `OnConflict`. */
export const repeatOnConflict = async <T>({ beforeSend, evaluate, onConflict, payload, readCurrent, send }: ConflictDeps<T>): Promise<ConflictResult<T>> => {
  const { shown } = onConflict
  const stopped = (current: unknown): ConflictResult<T> => ({ current, kind: 'stopped', shown })
  const version = resourceVersionOf(payload)
  const current = await readCurrent().catch(() => null)
  if (!isObject(current) || !isObject(shown) || Object.keys(shown).length === 0) { return stopped(current) }
  const newVersion = isObject(current.metadata) ? current.metadata.resourceVersion : undefined
  if (typeof newVersion !== 'string' || newVersion === '' || version === undefined) { return stopped(current) }
  if (!await verifyPassed(onConflict.unchanged, (expression) => evaluate(expression, { current, shown }))) { return stopped(current) }
  if (beforeSend && !(await beforeSend())) { return { kind: 'withheld' } }
  return { kind: 'sent', sent: await send(withResourceVersion(payload, newVersion)) }
}

/** What a write's answer is, as `runRest` reads it. */
export interface WriteAnswer { jsonResponse: RestApiResponse; res: Response }

/** Everything the repeat needs from the write that was refused, handed in by `runRest`. */
export interface ConflictRun {
  /** Asked right before the repeat is sent; false withholds it. */
  beforeSend?: () => Promise<boolean>
  evaluate: (expression: string, extra: Record<string, unknown>) => Promise<unknown>
  onConflict: OnConflict
  payload: unknown
  /** The address of the `reread` GET, when its ref exists and is allowed. */
  readUrl: string | undefined
  /** The refused write's own request, so the repeat is the same request. `headers` carry no provenance header: the repeat gets its own. */
  request: { headers: Record<string, string>; method: string; url: string }
  /** A fresh provenance record for the repeat (its own entry in the audit log); the write was confirmed once, the repeat is not asked again. */
  provenanceFor: () => Promise<WriteProvenance | undefined>
  /** Settles the repeat's record from its answer, scrubbed the way the first one is. */
  settle: (provenance: WriteProvenance | undefined, answer: WriteAnswer) => void
  token: string
}

export const readObject = async (url: string, token: string): Promise<unknown> => {
  const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` }, method: 'GET' })
  return res.ok ? parseJsonResponse(await res.text()) : null
}

/** The whole of `onConflict`: read again, compare, send once more. A read that cannot be made or parsed stops, it never throws. */
export const runConflict = ({ beforeSend, evaluate, onConflict, payload, provenanceFor, readUrl, request, settle, token }: ConflictRun): Promise<ConflictResult<WriteAnswer>> =>
  repeatOnConflict<WriteAnswer>({
    beforeSend,
    evaluate,
    onConflict,
    payload,
    readCurrent: () => (readUrl ? readObject(readUrl, token) : Promise.resolve(null)),
    send: async (body) => {
      const provenance = await provenanceFor()
      const res = await fetchWithTimeout(request.url, { body: JSON.stringify(body), headers: { ...request.headers, ...provenance?.headerFor(0) }, method: request.method })
      const answer = { jsonResponse: parseJsonResponse(await res.text()), res }
      settle(provenance, answer)
      return answer
    },
  })

/** The address of the `reread` GET, when its ref exists and is a GET. */
export const readUrlOf = (onConflict: OnConflict, refs: ResourcesRefs, base: string): string | undefined => {
  const ref = getResourceRef(onConflict.reread, refs)
  return ref?.verb === 'GET' ? base + ref.path : undefined
}

/** What the audit record says of a write's answer; the text is scrubbed when the write carried secrets. */
export const outcomeOf = ({ jsonResponse, res }: WriteAnswer, secrets: readonly string[] | undefined, scrub: (text: string) => string) =>
  ({ message: secrets ? scrub(jsonResponse.reason ?? `HTTP ${res.status}`) : jsonResponse.message ?? '', ok: res.ok, status: res.status })

/** A stop because something changed: the page's widgets read again, as after a write. */
const stopOnChange = async (ctx: { invalidateQueries: () => Promise<unknown> }, run: Promise<ConflictResult<WriteAnswer>>): Promise<ConflictResult<WriteAnswer>> => {
  const result = await run
  if (result.kind === 'stopped') { await ctx.invalidateQueries() }
  return result
}

/** What `runRest` knows when the write was refused. */
export interface ConflictStepInput {
  action: WidgetAction & { type: 'rest' }
  /** The check an action that reads first makes again right before the repeat (readFirst's `recheckBeforeSend`); false withholds the repeat. */
  beforeRepeat?: () => Promise<boolean>
  ctx: WriteProvenanceContext & { apiBaseUrl: string; invalidateQueries: () => Promise<unknown> }
  evaluate: (expression: string, extra: Record<string, unknown>) => Promise<unknown>
  payload: unknown
  radius: BlastRadius | BlastRadiusSet | undefined
  requestedAt: string
  runtime: { origin?: Parameters<typeof beginWriteProvenance>[1]; resourcesRefs: ResourcesRefs }
  scrub: (text: string) => string
  secrets: readonly string[] | undefined
  status: number
}

/** `runRest`'s one call: undefined when `onConflict` does not apply to this answer, else the repeat's outcome. */
export const conflictStep = (input: ConflictStepInput, request: { headers: Record<string, string>; method: string; token: string; url: string }, confirmed: boolean): Promise<ConflictResult<WriteAnswer> | undefined> => {
  const { action, beforeRepeat, ctx, evaluate, payload, radius, requestedAt, runtime, scrub, secrets, status } = input
  const { onConflict } = action
  if (!radius || !conflictApplies(onConflict, status, payload)) { return Promise.resolve(undefined) }
  return stopOnChange(ctx, runConflict({
    beforeSend: beforeRepeat,
    evaluate,
    onConflict,
    payload,
    provenanceFor: () => beginWriteProvenance(ctx, runtime.origin, radius, { confirmed, requestedAt }),
    readUrl: readUrlOf(onConflict, runtime.resourcesRefs, ctx.apiBaseUrl),
    request: { headers: withoutProvenanceHeader(request.headers), method: request.method, url: request.url },
    settle: (repeated, answer) => { repeated?.settle(outcomeOf(answer, secrets, scrub)) },
    token: request.token,
  }))
}
