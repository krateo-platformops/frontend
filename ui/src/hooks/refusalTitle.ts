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
 * The error toast of a refused write: the description is the body's `message` (scrubbed), or the
 * action's `errorMessage` when it sets one (a literal, or a `${…}` jq expression `render`
 * resolves); the title is `refusalTitle`.
 */
export const refusalNotice = async (
  httpStatus: number,
  body: { message?: string; reason?: unknown },
  scrub: (text: string) => string,
  errorMessage: string | undefined,
  render: (expression: string) => Promise<string>,
): Promise<{ description: string; message: string }> => {
  let description = scrub(body.message as string)
  if (errorMessage) {
    description = errorMessage.startsWith('${') ? await render(errorMessage) : errorMessage
  }

  return { description, message: refusalTitle(httpStatus, body) }
}
