import { describe, expect, it } from 'vitest'

import { verificationTooOld } from './credentialAge'

const jwt = (claims: Record<string, unknown>) => `h.${btoa(JSON.stringify(claims)).replace(/=+$/, '')}.s`
const NOW = 1_700_000_000_000

describe('how old a verification is', () => {
  it('is fine inside the maximum age and too old past it', () => {
    expect(verificationTooOld(jwt({ auth_time: NOW / 1000 - 60 }), 300, NOW)).toBe(false)
    expect(verificationTooOld(jwt({ auth_time: NOW / 1000 - 301 }), 300, NOW)).toBe(true)
  })

  it.each([['no auth_time', jwt({})], ['a text auth_time', jwt({ auth_time: 'now' })], ['not a token', 'garbage'], ['broken base64', 'h.%%%.s'], ['empty', '']])(
    'an age that cannot be known (%s) is too old',
    (_name, token) => { expect(verificationTooOld(token, 300, NOW)).toBe(true) },
  )
})
