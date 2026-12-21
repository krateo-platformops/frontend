/**
 * Which token a service receives.
 *
 * An entry that names no audience receives the SESSION's token, as `/call` does. An entry that names one does NOT:
 * every platform service receives the session's token, so any of them could replay it, and a service that takes
 * changes asks for a token made for it. For such an entry the session's token goes to the sign-in service only,
 * which answers with one for that audience; THAT is what the request carries, for this one request. It is never
 * stored: not in a variable that outlives the call, not in storage, not cached for the next click.
 *
 * A failed exchange sends nothing. The person is told the exchange failed (`ServiceExchangeFailed`), never handed
 * the session's token as a fallback.
 *
 * The exchange itself (its address, request and answer) is the sign-in service's, so it is INJECTED: this module
 * decides only which token goes where.
 */
import type { ServiceCredential, ServiceEntry } from './serviceCall'

/** The sign-in service could not make the token the service asks for. Nothing was sent to the service. */
export class ServiceExchangeFailed extends Error {
  constructor(readonly audience: string, cause?: unknown) {
    super(`Could not get a token for "${audience}"`, cause === undefined ? undefined : { cause })
    this.name = 'ServiceExchangeFailed'
  }
}

/** Trades the session's token for one made for `audience`. Resolves to that token, or rejects. */
export type ExchangeToken = (audience: string, sessionToken: string) => Promise<string>

export const createServiceCredential = (
  getSessionToken: () => string,
  exchange: ExchangeToken,
): ServiceCredential => ({
  tokenFor: async (entry: ServiceEntry) => {
    // Read per request, so a session renewed since the last click is the one used. Throws when there is no session.
    const session = getSessionToken()
    if (entry.audience === undefined) { return session }
    let exchanged: string
    try {
      exchanged = await exchange(entry.audience, session)
    } catch (thrown) {
      throw new ServiceExchangeFailed(entry.audience, thrown)
    }
    if (typeof exchanged !== 'string' || exchanged === '') { throw new ServiceExchangeFailed(entry.audience) }
    return exchanged
  },
})
