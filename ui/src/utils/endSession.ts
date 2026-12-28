/**
 * Ends the person's session on every device: `POST <authn>/logout` with their own token and no body (authn#282).
 *
 * The answers, and what the portal does with each (the sign-out itself always goes on, locally, whatever this says):
 *   200 (ended true or false) ... done; `ended`
 *   401 (TokenExpired, MissingBearer, TokenInvalid), 403 (NotAPerson), 404 (an older authn without the route) ... nothing is known to
 *       have ended on other devices: `unconfirmed`
 *   503 SessionEndFailed with `Retry-After` ... partly done and the same call finishes it: one retry after the wait, then `unconfirmed`
 *   no answer, or an answer this does not know ... `unconfirmed`
 * The whole of it is limited to five seconds. `unconfirmed` is when the portal cannot say that the other devices are signed out, and says
 * so (pages/Login). `local` is only when there is no token to send. The token sent is the person's session token, never the replay token (that one is refused 403 NotAPerson).
 */
import { parseRetryAfter } from './retryAfter'

export type EndOutcome = 'ended' | 'local' | 'unconfirmed'

/** The longest the sign-out waits for authn, in all, and the wait before the retry when authn names none. */
export const END_BUDGET_MS = 5000
const DEFAULT_RETRY_MS = 1000

export interface EndDeps {
  fetch: typeof fetch
  /** The session token to send; null when there is none. */
  token: () => string | null
  wait: (ms: number) => Promise<void>
}

export const storedToken = (): string | null => {
  try {
    const raw = localStorage.getItem('K_user')
    const token = raw ? (JSON.parse(raw) as { accessToken?: unknown }).accessToken : undefined

    return typeof token === 'string' && token !== '' ? token : null
  } catch {
    return null
  }
}

const REAL: EndDeps = {
  fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
  token: storedToken,
  wait: (ms) => new Promise((resolve) => { setTimeout(resolve, ms) }),
}

type Answer = { status: number; retryAfter?: number } | 'no-answer'

export const endSessionEverywhere = async (authnBase: string | null, deps: EndDeps = REAL, budgetMs: number = END_BUDGET_MS): Promise<EndOutcome> => {
  const token = deps.token()
  if (!token) { return 'local' }
  // A session and no address to end it at: nothing can be confirmed.
  if (authnBase === null) { return 'unconfirmed' }
  const controller = new AbortController()
  const startedAt = Date.now()
  const timer = setTimeout(() => { controller.abort() }, budgetMs)
  const call = async (): Promise<Answer> => {
    try {
      const response = await deps.fetch(`${authnBase}/logout`, { headers: { Authorization: `Bearer ${token}` }, method: 'POST', signal: controller.signal })

      return { retryAfter: parseRetryAfter(response.headers.get('Retry-After')), status: response.status }
    } catch {
      return 'no-answer'
    }
  }
  const read = (answer: Answer): EndOutcome | 'again' => {
    if (answer === 'no-answer') { return 'unconfirmed' }
    if (answer.status === 200) { return 'ended' }
    return answer.status === 503 ? 'again' : 'unconfirmed'
  }
  try {
    const first = await call()
    const outcome = read(first)
    if (outcome !== 'again') { return outcome }
    // 503 SessionEndFailed: the same call finishes it, once, after the wait authn names (1 s when it names none) and inside the five seconds.
    const retryMs = first !== 'no-answer' && first.retryAfter ? first.retryAfter * 1000 : DEFAULT_RETRY_MS
    if (Date.now() - startedAt + retryMs >= budgetMs) { return 'unconfirmed' }
    await deps.wait(retryMs)
    const second = read(await call())

    return second === 'again' ? 'unconfirmed' : second
  } finally {
    clearTimeout(timer)
  }
}
