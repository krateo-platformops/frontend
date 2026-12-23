// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'

import { carryNextThroughProvider, SESSION_RESUME_NEXT_FOR_KEY, startAgainTarget, takeCarriedNext } from './carriedNext'
import { clearClientSession } from './logout'
import { SESSION_RESUME_NEXT_KEY } from './nextPath'

const signedInAs = (username: string) => localStorage.setItem('K_user', JSON.stringify({ accessToken: 't', user: { username } }))

describe('the page somebody wanted, carried through a provider sign-in', () => {
  afterEach(() => {
    localStorage.clear()
  })

  it('an address of this portal is written, for whoever was signed in', () => {
    signedInAs('ada')
    carryNextThroughProvider(`?next=${encodeURIComponent('/profile?tab=2')}`)
    expect(localStorage.getItem(SESSION_RESUME_NEXT_KEY)).toBe('/profile?tab=2')
    expect(localStorage.getItem(SESSION_RESUME_NEXT_FOR_KEY)).toBe('ada')
  })

  it('only an address inside this portal: another site, a protocol-relative address and a data address are not written', () => {
    for (const raw of ['https://evil.test/x', '//evil.test', '/\\evil.test', 'data:text/html,x', '%E0%A4%A']) {
      carryNextThroughProvider(`?next=${encodeURIComponent(raw)}`)
      expect(localStorage.getItem(SESSION_RESUME_NEXT_KEY), raw).toBeNull()
    }
  })

  it('the home page, or no next at all, writes nothing', () => {
    carryNextThroughProvider('?next=%2F')
    carryNextThroughProvider('')
    expect(localStorage.getItem(SESSION_RESUME_NEXT_KEY)).toBeNull()
  })

  it('only for the same person: another person who finishes the sign-in does not get the earlier person’s page', () => {
    signedInAs('ada')
    carryNextThroughProvider('?next=%2Fprofile')
    expect(takeCarriedNext('bob')).toBeNull()
  })

  it('the same person gets it, and for nobody in particular anyone does', () => {
    signedInAs('ada')
    carryNextThroughProvider('?next=%2Fprofile')
    expect(takeCarriedNext('ada')).toBe('/profile')
    localStorage.clear()
    carryNextThroughProvider('?next=%2Fprofile')
    expect(takeCarriedNext('bob')).toBe('/profile')
  })

  it('once: taking it removes it, also when it was not for this person', () => {
    signedInAs('ada')
    carryNextThroughProvider('?next=%2Fprofile')
    takeCarriedNext('bob')
    expect(localStorage.getItem(SESSION_RESUME_NEXT_KEY)).toBeNull()
    expect(localStorage.getItem(SESSION_RESUME_NEXT_FOR_KEY)).toBeNull()
    carryNextThroughProvider('?next=%2Fprofile')
    expect(takeCarriedNext('ada')).toBe('/profile')
    expect(takeCarriedNext('ada')).toBeNull()
  })

  it('start the sign-in again keeps the page wanted in ?next=, and only a safe one', () => {
    expect(startAgainTarget()).toBe('/login')
    localStorage.setItem(SESSION_RESUME_NEXT_KEY, '/profile?tab=2')
    expect(startAgainTarget()).toBe(`/login?next=${encodeURIComponent('/profile?tab=2')}`)
    localStorage.setItem(SESSION_RESUME_NEXT_KEY, 'https://evil.test')
    expect(startAgainTarget()).toBe('/login')
  })

  it('signing out clears it, so the next person never lands on somebody else’s page', async () => {
    signedInAs('ada')
    carryNextThroughProvider('?next=%2Fprofile')
    await clearClientSession()
    expect(localStorage.getItem(SESSION_RESUME_NEXT_KEY)).toBeNull()
    expect(localStorage.getItem(SESSION_RESUME_NEXT_FOR_KEY)).toBeNull()
    expect(takeCarriedNext('bob')).toBeNull()
  })
})
