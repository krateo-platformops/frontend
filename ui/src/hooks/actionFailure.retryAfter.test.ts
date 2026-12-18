import { describe, expect, it } from 'vitest'

import { httpFailure } from './actionFailure'

const scrub = (text: string) => text
const headers = (value: string | null) => ({ get: () => value })

describe('httpFailure: Retry-After', () => {
  it('carries the seconds a Retry-After header asks, as a whole number above zero', () => {
    expect(httpFailure(429, {}, scrub, undefined, headers('45'))).toMatchObject({ retryAfter: 45, status: 429 })
  })

  it('CONTROL: no header, a date, zero or garbage carry none, and an answer without headers is fine', () => {
    for (const value of [null, 'Wed, 21 Oct 2026 07:28:00 GMT', '0', 'soon']) {
      expect(httpFailure(429, {}, scrub, undefined, headers(value))).not.toHaveProperty('retryAfter')
    }
    expect(httpFailure(429, {}, scrub)).not.toHaveProperty('retryAfter')
  })
})
