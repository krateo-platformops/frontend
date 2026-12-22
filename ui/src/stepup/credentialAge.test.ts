import { describe, expect, it } from 'vitest'

import { verificationTooOld } from './credentialAge'

const jwt = (claims: Record<string, unknown>) => `h.${btoa(JSON.stringify(claims)).replace(/=+$/, '')}.s`
const NOW = 1_700_000_000_000

describe('how old a verification is', () => {
  it('is fine inside the maximum age and too old past it', () => {
    expect(verificationTooOld(jwt({ iat: NOW / 1000 - 60 }), 300, NOW)).toBe(false)
    expect(verificationTooOld(jwt({ iat: NOW / 1000 - 301 }), 300, NOW)).toBe(true)
  })

  it.each([['no iat', jwt({})], ['a text iat', jwt({ iat: 'now' })], ['not a token', 'garbage'], ['broken base64', 'h.%%%.s'], ['empty', '']])(
    'an age that cannot be known (%s) is too old',
    (_name, token) => { expect(verificationTooOld(token, 300, NOW)).toBe(true) },
  )
})
