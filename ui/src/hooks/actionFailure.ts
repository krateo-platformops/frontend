import { parseRetryAfter } from '../widgets/Form/postOutcome'

import { refusalWords } from './refusalTitle'

/**
 * How a write that did not go through ended, for a caller that shows it itself (the Form, inline above
 * its action bar) instead of the dispatcher's bottom-left toast.
 *
 * `http`: the server answered with a refusal (any status that is not a 2xx). `network`: no answer came,
 * because the connection failed or the request timed out (`timeout`); `reason` is the error's name.
 */
export type ActionFailure =
  | {
    kind: 'http'
    /** the server's own text, secrets removed; empty when it sent none */
    message: string
    /** what the action itself says in its place (`errorMessage`), when the author wrote one */
    note?: string
    /** what the action's `errorDetails` says the person can do about it; shown behind the response, ahead of the status and the server's text */
    help?: string
    /** what stands in the way, from a service's refusal (`details.causes`); shown under the sentence */
    causes?: FailureCause[]
    /** a `service` action's refusal: the `retryAfter` wait, when there is one, is said under the sentence */
    saysWhenToRetry?: boolean
    reason: string
    /** the seconds a `Retry-After` header asks to wait (a whole number above zero), when the answer has one */
    retryAfter?: number
    status: number
  }
  | { kind: 'network'; message: string; reason: string; timeout: boolean }
  /** nothing was sent: the form's own write could not be prepared without sending a secret field to the server (SecretExpressionError). `message` names the fields, never a value. */
  | { kind: 'unsent'; message: string; reason: string }

/** One thing that stands in the way of a change (a `service` action's refusal): the cause's field, its message, and where it links, if the action says so. */
export interface FailureCause {
  label: string
  message: string
  /** A path of this portal, or null when the cause is shown as text. */
  path: string | null
}

/** Errors thrown by the request itself (no response), as opposed to anything thrown after it. */
const transportErrors = new WeakSet<object>()

/** Marks `error` as the request's own failure: the connection failed, or it timed out. */
export const markTransportError = (error: unknown): unknown => {
  if (error && typeof error === 'object') { transportErrors.add(error) }
  return error
}

export const isTransportError = (error: unknown): boolean => !!error && typeof error === 'object' && transportErrors.has(error)

/** The failure a thrown transport error is: a timeout (`TimeoutError`, from fetchWithTimeout) or a lost connection. */
export const networkFailure = (error: unknown, scrub: (text: string) => string): ActionFailure => {
  const name = error instanceof Error ? error.name : 'Error'
  return { kind: 'network', message: scrub(error instanceof Error ? error.message : String(error)), reason: name, timeout: name === 'TimeoutError' }
}

/** The failure of a write that was refused before anything was sent, because it would have needed a secret field on the server. */
export const unsentFailure = (error: Error): ActionFailure => ({ kind: 'unsent', message: error.message, reason: error.name })

/** The failure of a response that was not ok; `note` is what the action's own `errorMessage` says, when it has one. */
export const httpFailure = (status: number, body: { message?: string; reason?: unknown }, scrub: (text: string) => string | undefined, note?: string, answerHeaders?: Pick<Headers, 'get'>, help?: string): ActionFailure => ({
  kind: 'http',
  message: scrub(body.message ?? '') ?? '',
  ...(note ? { note } : {}),
  ...(help?.trim() ? { help: help.trim() } : {}),
  ...(parseRetryAfter(answerHeaders?.get('Retry-After')) ? { retryAfter: parseRetryAfter(answerHeaders?.get('Retry-After')) } : {}),
  reason: refusalWords(status, body),
  status,
})
