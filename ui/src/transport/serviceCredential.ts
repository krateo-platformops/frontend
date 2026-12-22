/**
 * Which token a service receives.
 *
 * An entry that names no audience receives the SESSION's token, as `/call` does. An entry that names one does NOT:
 * every platform service receives the session's token, so any of them could replay it, and a service that takes
 * changes asks for a token made for it. For such an entry the person's verified STEP-UP token goes to the sign-in
 * service only (the exchange accepts nothing else), which answers with one for that audience; THAT is what the
 * request carries, for this one request. It is never stored: not in a variable that outlives the call, not in
 * storage, not cached for the next click. The session's token is not involved at all.
 *
 * A failed exchange sends nothing. It is never answered with the session's token as a fallback.
 *
 * The exchange itself (its address, request and answer) is transport/exchangeToken.ts, INJECTED here: this module
 * decides only which token goes where.
 */
import type { ServiceCredential, ServiceEntry } from './serviceCall'

/** The sign-in service could not make the token the service asks for. Nothing was sent to the service. */
export class ServiceExchangeFailed extends Error {
  constructor(readonly audience: string, readonly reason: string = 'other', cause?: unknown) {
    super(`Could not get a token for "${audience}" (${reason})`, cause === undefined ? undefined : { cause })
    this.name = 'ServiceExchangeFailed'
  }
}

/** Trades the person's step-up token for one made for `audience`. Resolves to that token, or rejects. */
export type ExchangeToken = (audience: string, stepUpToken: string) => Promise<string>

export const createServiceCredential = (
  getSessionToken: () => string,
  exchange: ExchangeToken,
): ServiceCredential => ({
  tokenFor: async (entry: ServiceEntry, stepUpToken?: string) => {
    if (entry.audience === undefined) {
      // Read per request, so a session renewed since the last click is the one used. Throws when there is no session.
      return getSessionToken()
    }
    // No verified step-up token: ask for the code, never fall back to the session's token.
    if (!stepUpToken) { throw new ServiceExchangeFailed(entry.audience, 'stepup_missing') }
    let exchanged: string
    try {
      exchanged = await exchange(entry.audience, stepUpToken)
    } catch (thrown) {
      throw new ServiceExchangeFailed(entry.audience, (thrown as { reason?: string } | null)?.reason ?? 'other', thrown)
    }
    if (typeof exchanged !== 'string' || exchanged === '') { throw new ServiceExchangeFailed(entry.audience, 'other') }

    return exchanged
  },
})
