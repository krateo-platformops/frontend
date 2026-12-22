import { describe, expect, it, vi } from 'vitest'

import { createExchangeToken, ExchangeRefused } from './exchangeToken'

const status = (code: number, reason?: string) => new Response(JSON.stringify({ details: { causes: reason ? [{ reason }] : [] }, kind: 'Status' }), { status: code })

describe('the token exchange, as the sign-in service takes it', () => {
  it('sends the step-up token as the bearer and exactly {audience}, with no cookie and no redirect, and returns access_token', async () => {
    const fetchImpl = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(new Response(JSON.stringify({ access_token: 'AUD-TOKEN', expires_in: 300, issued_token_type: 'x', token_type: 'Bearer' }))))
    expect(await createExchangeToken('https://authn.test', fetchImpl)('groups', 'STEPUP')).toBe('AUD-TOKEN')
    const [[url, init]] = fetchImpl.mock.calls
    expect(url).toBe('https://authn.test/exchange')
    expect(init?.method).toBe('POST')
    expect(init?.body).toBe('{"audience":"groups"}')
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer STEPUP', 'Content-Type': 'application/json' })
    expect(init?.credentials).toBe('omit')
    expect(init?.redirect).toBe('error')
  })

  it.each([
    [403, 'stepup_missing', 'stepup_missing'],
    [403, 'stepup_stale', 'stepup_stale'],
    [403, 'audience_not_allowed', 'audience_not_allowed'],
    [401, 'token_invalid', 'token_invalid'],
    [401, 'token_missing', 'token_invalid'],
    [401, undefined, 'token_invalid'],
    [400, 'invalid_request', 'other'],
    [500, 'exchange_failed', 'other'],
    [502, undefined, 'other'],
  ])('a %i refusal naming %s reads as %s', async (code, reason, expected) => {
    const exchange = createExchangeToken('https://authn.test', () => Promise.resolve(status(code, reason)))
    await expect(exchange('groups', 'S')).rejects.toMatchObject({ reason: expected })
    await expect(exchange('groups', 'S')).rejects.toBeInstanceOf(ExchangeRefused)
  })

  it('an answer with no token is a failure', async () => {
    await expect(createExchangeToken('https://authn.test', () => Promise.resolve(new Response('{}')))('g', 'S')).rejects.toMatchObject({ reason: 'other' })
  })
})
