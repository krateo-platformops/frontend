import { resolveMessage, type MessageParams } from '../i18n/resolve'

/** One entry of an action's `errorMessageCases` (src/schemas/actions.schema.json). */
export interface RefusalCase {
  fallback?: string
  key: string
  params?: Record<string, number | string>
  status?: string
  when?: string
}

/** Does `status` ("409", "4xx") name this HTTP status? */
const statusMatches = (status: string, httpStatus: number): boolean => {
  const wanted = status.trim().toLowerCase()
  if (/^[1-5]xx$/.test(wanted)) { return Math.floor(httpStatus / 100) === Number(wanted[0]) }
  return Number(wanted) === httpStatus
}

/** A jq result as an ICU argument; nothing for a result with no value, so the message falls to its fallback. */
const scalar = (value: unknown): string | number | boolean | undefined => {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') { return value }
  return value === null || value === undefined ? undefined : JSON.stringify(value)
}

/**
 * What a refused write says, chosen NOW, from the refusal: the first case whose `status` and `when`
 * both hold names a catalog message, filled with its `params`. `evaluate` runs a `${…}` jq expression
 * over the refusal (the caller's resolveJq, with the response as `.response`).
 *
 * `undefined` means "nothing here": no case matched, or the matching one has neither a catalog entry
 * nor a `fallback`, and the caller shows what the action says without cases. A raw key is never the
 * answer. A `when` that cannot be evaluated is a case that did not match: a refusal must always
 * reach the person, and a bad expression must not swallow it.
 */
/* eslint-disable no-await-in-loop -- the first matching case wins, so they are tried in order, one at a time */
export const refusalCaseMessage = async (
  cases: readonly RefusalCase[] | undefined,
  httpStatus: number,
  evaluate: (expression: string) => Promise<unknown>,
  source: string,
): Promise<string | undefined> => {
  for (const candidate of cases ?? []) {
    if (candidate.status !== undefined && !statusMatches(candidate.status, httpStatus)) { continue }
    if (candidate.when !== undefined) {
      try {
        if ((await evaluate(candidate.when)) !== true) { continue }
      } catch {
        continue
      }
    }

    const params: MessageParams = {}
    for (const [name, value] of Object.entries(candidate.params ?? {})) {
      try {
        const resolved = typeof value === 'string' && value.trim().startsWith('${') ? scalar(await evaluate(value)) : value
        if (resolved !== undefined) { params[name] = resolved }
      } catch {
        // left out: the message that needs it falls to its fallback
      }
    }

    const text = resolveMessage(candidate.key, { literal: candidate.fallback ?? '', params, source })
    // The first match is the answer, even when it is empty (the caller then shows the standard sentence).
    return text === '' ? undefined : text
  }
  return undefined
}
