// @vitest-environment jsdom
/**
 * The time of the person's previous sign-in lives with the session and follows the rules of utils/previousLogin.
 */
import { beforeEach, describe, expect, it } from 'vitest'

import { getPreviousLogin, validPreviousLogin } from './previousLogin'
import { adoptStoredPerson, setReloaderForTests, writeSignIn } from './signInSession'

const answer = (username: string, previousLogin?: unknown) => ({
  accessToken: `token-of-${username}`,
  groups: [],
  user: { avatarURL: '', displayName: username, username },
  ...(previousLogin === undefined ? {} : { previousLogin }),
})

const FIRST = '2026-12-20T08:15:00Z'
const LATER = '2026-12-24T09:30:00Z'
const OTHER = '2026-12-01T10:00:00Z'

describe('previousLogin kept with the session', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    adoptStoredPerson()
    setReloaderForTests(() => undefined)
  })

  it('only a valid time counts', () => {
    expect(validPreviousLogin(FIRST)).toBe(FIRST)
    expect(validPreviousLogin('2026-12-20T08:15:00+01:00')).toBe('2026-12-20T08:15:00+01:00')
    ;['', 'yesterday', '2026-12-20', '2026-13-40T99:99:99Z', 12, null, {}, undefined].forEach((bad) => {
      expect(validPreviousLogin(bad)).toBeUndefined()
    })
  })

  it('a first sign-in with the field keeps it; one without leaves none', () => {
    writeSignIn(answer('ada', FIRST))
    expect(getPreviousLogin()).toBe(FIRST)
    localStorage.clear()
    adoptStoredPerson()
    writeSignIn(answer('ada'))
    expect(getPreviousLogin()).toBeUndefined()
  })

  it('a value that is no time is not kept', () => {
    writeSignIn(answer('ada', 'last tuesday'))
    expect(getPreviousLogin()).toBeUndefined()
    expect(localStorage.getItem('K_user')).not.toContain('last tuesday')
  })

  it('a real sign-in of the same person takes the new value', () => {
    writeSignIn(answer('ada', FIRST))
    writeSignIn(answer('ada', LATER))
    expect(getPreviousLogin()).toBe(LATER)
  })

  it('a real sign-in WITHOUT the field clears it (no stale time)', () => {
    writeSignIn(answer('ada', FIRST))
    writeSignIn(answer('ada'))
    expect(getPreviousLogin()).toBeUndefined()
  })

  it('a silent renewal of the same person keeps the OLD value although the answer brings a newer one', () => {
    writeSignIn(answer('ada', FIRST))
    writeSignIn(answer('ada', LATER), { renewal: true })
    expect(getPreviousLogin()).toBe(FIRST)
    // and it is the NEW session that is stored
    expect(JSON.parse(localStorage.getItem('K_user') ?? '{}')).toMatchObject({ accessToken: 'token-of-ada' })
  })

  it('a silent renewal with no answer field keeps the old value too', () => {
    writeSignIn(answer('ada', FIRST))
    writeSignIn(answer('ada'), { renewal: true })
    expect(getPreviousLogin()).toBe(FIRST)
  })

  it('a silent renewal with nothing held before takes none (the answer then only means the last renewal)', () => {
    writeSignIn(answer('ada'))
    writeSignIn(answer('ada', LATER), { renewal: true })
    expect(getPreviousLogin()).toBeUndefined()
  })

  it('another person never sees the first one’s time: their own, or none', () => {
    writeSignIn(answer('ada', FIRST))
    writeSignIn(answer('grace', OTHER), { renewal: true })
    expect(getPreviousLogin()).toBe(OTHER)
    localStorage.clear()
    adoptStoredPerson()
    writeSignIn(answer('ada', FIRST))
    writeSignIn(answer('grace'))
    expect(getPreviousLogin()).toBeUndefined()
    expect(localStorage.getItem('K_user')).not.toContain(FIRST)
  })

  it('a sign-in with no account name is not the same person, so a renewal does not carry the time over', () => {
    writeSignIn(answer('ada', FIRST))
    writeSignIn({ accessToken: 't', groups: [], previousLogin: LATER, user: null }, { renewal: true })
    expect(getPreviousLogin()).toBe(LATER)
  })

  it('sign-out takes it away with the session', () => {
    writeSignIn(answer('ada', FIRST))
    localStorage.removeItem('K_user')
    expect(getPreviousLogin()).toBeUndefined()
  })
})
