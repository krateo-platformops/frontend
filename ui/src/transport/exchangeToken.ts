/**
 * The sign-in service's token exchange: the session's token in, a token made for one audience out.
 *
 * PROVISIONAL. The exact request and answer belong to the sign-in service's maintainers and were not final when
 * this was written; what is assumed is a `POST <AUTHN_API_BASE_URL>/exchange` carrying `{ audience }` with the
 * session's token as the bearer, answering `{ accessToken }`. Everything else in the service call is independent
 * of it (the exchange is injected, transport/serviceCredential.ts); only this file changes when the contract is
 * settled.
 *
 * The session's token goes to the sign-in service ONLY, the one party that already holds it, and the answer is
 * returned to the caller and not kept.
 */
import type { ExchangeToken } from './serviceCredential'

export const createExchangeToken = (authnBaseUrl: string, fetchImpl: typeof fetch = (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init)): ExchangeToken =>
  async (audience, sessionToken) => {
    const response = await fetchImpl(`${authnBaseUrl}/exchange`, {
      body: JSON.stringify({ audience }),
      credentials: 'omit',
      headers: { Accept: 'application/json', Authorization: `Bearer ${sessionToken}`, 'Content-Type': 'application/json' },
      method: 'POST',
    })
    if (!response.ok) { throw new Error(`the exchange answered ${response.status}`) }
    const answer: unknown = await response.json().catch(() => null)
    const token = typeof answer === 'object' && answer !== null ? (answer as { accessToken?: unknown }).accessToken : undefined
    if (typeof token !== 'string' || token === '') { throw new Error('the exchange answered no token') }
    return token
  }
