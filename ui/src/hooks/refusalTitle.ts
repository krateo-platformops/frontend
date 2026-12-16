import { displayText } from '../utils/jq-expression'

import { refusalCaseMessage, type RefusalCase } from './refusalCases'

/**
 * The title of a refused write's error toast: "<HTTP status> - <words>".
 *
 * Not `${body.status} - ${body.reason}`: a Kubernetes Status's `status` is the word "Failure", not
 * the code, and `reason` is absent from some apiserver refusals (an admission-webhook denial, e.g.
 * a Kyverno policy, is a 400 with no `reason`). Both read "Failure - undefined" there.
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
