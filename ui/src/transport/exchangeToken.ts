/**
 * The sign-in service's token exchange (authn, `POST /exchange`; read in authn's source, internal/routes/exchange).
 *
 *   POST <AUTHN_API_BASE_URL>/exchange
 *   Authorization: Bearer <the person's step-up token>      (a token with an audience, or without the step-up, is refused)
 *   Content-Type: application/json
 *   {"audience": "<the entry's audience>"}                   (exactly one field; anything else is refused)
 *   200 {"access_token", "issued_token_type", "token_type", "expires_in"}
 *
 * A refusal is a Kubernetes Status whose `details.causes[0].reason` says why:
 *   token_missing, token_invalid (401)  the session is not good: sign in again
 *   stepup_missing, stepup_stale (403)  ask for the code (again)
 *   audience_not_allowed (403)          this installation has not enabled changes to that service
 *   invalid_request (400), exchange_failed (500) and anything else: could not be done
 *
 * The step-up token goes to the sign-in service ONLY, and the answer is handed back and not kept. `redirect: 'error'`
 * and `credentials: 'omit'`: a redirect never carries a token along, and no cookie is involved.
 */
import type { ExchangeToken } from './serviceCredential'

/** Why the sign-in service refused, in its own vocabulary, so the caller can tell "ask for the code" from "not set up". */
export type ExchangeRefusal = 'audience_not_allowed' | 'other' | 'stepup_missing' | 'stepup_stale' | 'token_invalid'

/** The exchange did not give a token. `reason` is what the caller acts on. */
export class ExchangeRefused extends Error {
  constructor(readonly reason: ExchangeRefusal, readonly status?: number) {
    super(`the token exchange was refused (${reason})`)
    this.name = 'ExchangeRefused'
  }
}

const refusalOf = (status: number, body: unknown): ExchangeRefusal => {
  const causes = (body as { details?: { causes?: unknown } } | null)?.details?.causes
  const reason = Array.isArray(causes) ? (causes[0] as { reason?: unknown } | undefined)?.reason : undefined
  if (reason === 'stepup_missing' || reason === 'stepup_stale' || reason === 'audience_not_allowed') { return reason }
  if (reason === 'token_invalid' || reason === 'token_missing' || status === 401) { return 'token_invalid' }

  return 'other'
}

export const createExchangeToken = (authnBaseUrl: string, fetchImpl: typeof fetch = (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init)): ExchangeToken =>
  async (audience, stepUpToken) => {
    const response = await fetchImpl(`${authnBaseUrl}/exchange`, {
      body: JSON.stringify({ audience }),
      credentials: 'omit',
      headers: { Accept: 'application/json', Authorization: `Bearer ${stepUpToken}`, 'Content-Type': 'application/json' },
      method: 'POST',
      redirect: 'error',
    })
    const answer: unknown = await response.json().catch(() => null)
    if (!response.ok) { throw new ExchangeRefused(refusalOf(response.status, answer), response.status) }
    const token = typeof answer === 'object' && answer !== null ? (answer as { access_token?: unknown }).access_token : undefined
    if (typeof token !== 'string' || token === '') { throw new ExchangeRefused('other', response.status) }

    return token
  }
