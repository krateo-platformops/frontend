import type { RestApiResponse } from '../utils/types'

/**
 * fetch with an abort-based timeout so an action request can't hang forever
 * (no native fetch timeout). Aborts after `ms` with a `TimeoutError` reason, which
 * fetch rejects with and which propagates to the caller's catch. The timer is always
 * cleared, including when fetch rejects.
 *
 * WHY A `TimeoutError` AND NOT THE DEFAULT `AbortError`: browser telemetry drops an
 * ABORTED request (the page withdrew it) but exports a timed-out one as a failure
 * (otel/spanContract.ts `wasAborted`). A bare `abort()` would make a 30s write timeout
 * indistinguishable from a cancellation, and it would vanish from the error rate.
 * `AbortSignal.timeout()` rejects with the same name.
 */
export const fetchWithTimeout = async (input: string, init: RequestInit, ms = 30000): Promise<Response> => {
  const controller = new AbortController()
  const timer = setTimeout(() => { controller.abort(new DOMException('The request timed out', 'TimeoutError')) }, ms)
  try {
    return await fetch(input, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Parse an action response body that may be empty. A successful DELETE (or any
 * 204) carries no body, so res.json() would throw on empty input; treat an
 * empty/whitespace body as {} (a valid, all-optional RestApiResponse).
 */
export const parseJsonResponse = (text: string): RestApiResponse => {
  return text.trim() ? (JSON.parse(text) as RestApiResponse) : {}
}
