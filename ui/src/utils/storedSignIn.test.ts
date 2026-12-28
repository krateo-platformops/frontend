// @vitest-environment jsdom
/** What of a sign-in the browser keeps: the listed fields, however the answer came and whatever an earlier version stored. */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { exchangeStepUpCode } from '../stepup/stepUpFlow'

import { adoptStoredPerson, writeSignIn } from './signInSession'
import { storedSignInOf, trimStoredSignIn } from './storedSignIn'

const MARKERS = /MARKER-(NESTED|EXTRA)/
const unlisted = { list: [{ value: 'MARKER-NESTED' }], nested: { deeper: 'MARKER-NESTED' } }
const kept = { accessToken: 'token', groups: ['devs'], previousLogin: '2026-12-25T10:00:00Z', strategy: { kind: 'oidc', name: 'keycloak' }, user: { avatarURL: '', displayName: 'Bob Builder', username: 'bob' } }
const answered = { ...kept, newField: 'MARKER-EXTRA', unlisted, user: { ...kept.user, other: 'MARKER-NESTED' } }
const stored = (): unknown => JSON.parse(localStorage.getItem('K_user') ?? 'null')

afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  adoptStoredPerson()
})

describe('writeSignIn keeps the listed fields only', () => {
  it('a field the portal does not know is not kept', () => {
    writeSignIn(answered)
    expect(stored()).toEqual(kept)
    expect(JSON.stringify({ ...localStorage })).not.toMatch(MARKERS)
  })

  it('an answer with the listed fields only is kept as it is', () => {
    writeSignIn(kept)
    expect(stored()).toEqual(kept)
  })

  it('keeps what is absent absent, and a null user as null', () => {
    expect(storedSignInOf({ accessToken: 't', user: null })).toEqual({ accessToken: 't', user: null })
  })
})

describe('a sign-in stored by an earlier version', () => {
  it('is trimmed at the first load, still signed in', () => {
    localStorage.setItem('K_user', JSON.stringify(answered))
    trimStoredSignIn()
    expect(stored()).toEqual(kept)
  })

  it('is left alone when there is nothing more in it', () => {
    localStorage.setItem('K_user', JSON.stringify(kept))
    const write = vi.spyOn(Storage.prototype, 'setItem')
    trimStoredSignIn()
    expect(write).not.toHaveBeenCalled()
  })

  it.each(['{not json', '"a text"', 'null'])('is left alone when it cannot be read as a sign-in (%s)', (raw) => {
    localStorage.setItem('K_user', raw)
    trimStoredSignIn()
    expect(localStorage.getItem('K_user')).toBe(raw)
  })
})

describe('the step-up exchange', () => {
  it('stores nothing of its answer', async () => {
    const claims = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 600, groups: ['krateo:step-up'], username: 'bob' }))
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ accessToken: `h.${claims}.s`, unlisted }), { status: 200 }))))
    await exchangeStepUpCode({ acr: 'gold', authnBase: 'http://authn.test', code: 'c', offer: { name: 'keycloak', path: '/oidc/stepup' } as never, sessionUsername: 'bob', verifier: null })
    expect(JSON.stringify([{ ...localStorage }, { ...sessionStorage }])).not.toMatch(MARKERS)
  })
})
