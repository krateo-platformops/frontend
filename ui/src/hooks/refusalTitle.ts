import { displayText } from '../utils/jq-expression'

import { refusalCaseMessage, type RefusalCase } from './refusalCases'
import { causesOf } from './refusalCauses'

/**
 * The title of a refused write's error toast: "<HTTP status> - <words>".
 *
 * Not `${body.status} - ${body.reason}`: a Kubernetes Status's `status` is the word "Failure", not
 * the code, and `reason` may be absent. Both would read "Failure - undefined" there.
 *
 * Number: the HTTP status the response carried (snowplow /call writes the upstream Status with its
 * code as the HTTP status — plumbing http/response.Encode). Words: the body's `reason` when it is
 * a non-empty string, else the standard phrase for that code. `res.statusText` is empty over
 * HTTP/2, so a fixed map stands in for it.
 */
const PHRASES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  406: 'Not Acceptable',
  408: 'Request Timeout',
  409: 'Conflict',
  410: 'Gone',
  413: 'Request Entity Too Large',
  415: 'Unsupported Media Type',
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  501: 'Not Implemented',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
}

/** The words of a refusal: the body's `reason`, else the standard phrase for the status. */
export const refusalWords = (httpStatus: number, body: { reason?: unknown }): string => {
  const reason = typeof body.reason === 'string' ? body.reason.trim() : ''

  return reason || PHRASES[httpStatus] || (httpStatus >= 500 ? 'Server Error' : 'Request Refused')
}

const WRITE_VERBS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export type RefusalKind = 'not-accepted' | 'forbidden' | 'not-found' | 'name-taken' | 'changed' | 'other'

/** What of a refused write's answer can be decided on: its Kubernetes Status fields, never the wording of its message. */
export interface RefusalAnswer {
  code?: unknown
  details?: unknown
  kind?: unknown
  reason?: unknown
}

/**
 * The cluster did not take the request as it was sent: a Kubernetes Status answering 400, or 422 that names no field. A
 * policy's denial, an admission webhook's and a wrong request can all answer this way and cannot be told apart by code
 * and reason, so one sentence that is true of each is said, and none that asks to try again. A 422 that names its fields
 * is the form's, and a proxy's page is not a Status.
 */
export const isNotAccepted = (httpStatus: number, body: RefusalAnswer): boolean =>
  body.kind === 'Status' && (httpStatus === 400 || (httpStatus === 422 && causesOf(body).length === 0))

/**
 * What happened, from the status, the reason and the verb sent. A 404 is about the object for a delete or a change, not for a
 * create (there it is a kind or a namespace that is not there). A 409 is a name already taken only for a create answered
 * `AlreadyExists`; any other is somebody else's change.
 */
export const refusalKind = (httpStatus: number, body: RefusalAnswer, verb?: string): RefusalKind => {
  if (isNotAccepted(httpStatus, body)) { return 'not-accepted' }
  if (httpStatus === 401 || httpStatus === 403) { return 'forbidden' }
  const sent = verb?.toUpperCase() ?? ''
  if (!WRITE_VERBS.has(sent)) { return 'other' }
  if (httpStatus === 404 && sent !== 'POST') { return 'not-found' }
  if (httpStatus === 409) { return sent === 'POST' && body.reason === 'AlreadyExists' ? 'name-taken' : 'changed' }

  return 'other'
}

export const refusalTitle = (httpStatus: number, body: { reason?: unknown }): string => `${httpStatus} - ${refusalWords(httpStatus, body)}`

/**
 * The error toast of a refused write: the description is the sentence the action words for this
 * refusal, if it does (one of its `errorMessageCases`, chosen from the refusal now, else its
 * `errorMessage`: a literal, or a `${…}` jq expression `evaluate` resolves), else the body's
 * `message` (scrubbed); the title is `refusalTitle`. `own` says the sentence is the action's.
 */
export const refusalNotice = async (
  httpStatus: number,
  body: { message?: string; reason?: unknown },
  scrub: (text: string) => string,
  errorMessage: string | undefined,
  evaluate: (expression: string) => Promise<unknown>,
  cases?: readonly RefusalCase[],
): Promise<{ description: string; message: string; own: boolean }> => {
  const chosen = (await refusalCaseMessage(cases, httpStatus, evaluate, 'a refused action')) ?? errorMessage
  const own = scrub(body.message as string)
  let description = own
  if (chosen) {
    description = chosen.startsWith('${') ? await displayText(() => evaluate(chosen), own) : chosen
  }

  return { description, message: refusalTitle(httpStatus, body), own: Boolean(chosen) }
}
