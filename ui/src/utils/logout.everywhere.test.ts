// @vitest-environment jsdom
/**
 * Sign out ends the session on every device (authn `POST /logout`), BEFORE the wipe takes the token, and this tab alone says so on the
 * page it lands on when authn could not confirm it. What these tests fix:
 *  - the order at the click: the end begins (streams close), the call carries the person's token, the wipe comes after;
 *  - 401/403/404 and 200 leave no note; a 503 that the retry finishes leaves none; no answer leaves ONE;
 *  - the note holds nothing of the person, and it is not there for whoever signs in next on the same computer;
 *  - no name or username of the person is left in either storage.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { __resetLogoutGuards, signOut } from './logout'
import { __resetSessionEnding, isSessionEnding, onSessionEnding } from './sessionEnding'
import { clearSignedOut, peekSignedOutHere, SIGNED_OUT_HERE_KEY, takeSignedOutHere } from './signedOutMark'

const ADA = { accessToken: 'ada-token', groups: [], user: { avatarURL: '', displayName: 'Ada Lovelace', username: 'ada' } }
let replaced: string[] = []
const reply = (status: number, headers: Record<string, string> = {}) => new Response('{}', { headers, status })

beforeEach(() => {
  replaced = []
  __resetLogoutGuards()
  localStorage.clear()
  sessionStorage.clear()
  localStorage.setItem('K_user', JSON.stringify(ADA))
  sessionStorage.setItem('adaDraft', 'something Ada typed')
  vi.stubGlobal('location', { ...window.location, origin: 'https://portal.test', pathname: '/', replace: (to: string) => { replaced.push(to) } })
})
afterEach(() => {
  __resetSessionEnding()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const everyStoredText = (): string => {
  const parts: string[] = []
  for (const store of [localStorage, sessionStorage]) {
    for (let at = 0; at < store.length; at += 1) {
      const key = store.key(at) ?? ''
      parts.push(key, store.getItem(key) ?? '')
    }
  }

  return parts.join('\n')
}

describe('signOut with the sign-in service named', () => {
  it('begins the end first, calls with the person’s own token before the wipe, then wipes and leaves', async () => {
    const seen: string[] = []
    onSessionEnding(() => { seen.push('streams closed') })
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => {
      seen.push(`call ${(init.headers as Record<string, string>).Authorization} while K_user ${localStorage.getItem('K_user') ? 'is there' : 'is gone'}`)

      return Promise.resolve(reply(200))
    }))
    await signOut('/login', undefined, { authnBase: 'https://authn.test' })
    expect(seen).toEqual(['streams closed', 'call Bearer ada-token while K_user is there'])
    expect(localStorage.getItem('K_user')).toBeNull()
    expect(replaced).toEqual(['/login'])
    expect(isSessionEnding()).toBe(true)
  })

  it.each([200, 401, 403, 404])('authn %i: this device is signed out and no note is left', async (status) => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(reply(status))))
    await signOut('/login', undefined, { authnBase: 'https://authn.test' })
    expect(peekSignedOutHere()).toBe(false)
    expect(replaced).toEqual(['/login'])
  })

  it('503 finished by the one retry: no note', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(reply(503, { 'Retry-After': '1' }))
      .mockResolvedValueOnce(reply(200))
    vi.stubGlobal('fetch', fetchMock)
    vi.useFakeTimers()
    try {
      const done = signOut('/login', undefined, { authnBase: 'https://authn.test' })
      await vi.advanceTimersByTimeAsync(1500)
      await done
    } finally {
      vi.useRealTimers()
    }
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(peekSignedOutHere()).toBe(false)
  })

  it('no answer: signed out here, and ONE note for the sign-in page, holding nothing of the person', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('network'))))
    await signOut('/login', undefined, { authnBase: 'https://authn.test' })
    expect(replaced).toEqual(['/login'])
    expect(sessionStorage.getItem(SIGNED_OUT_HERE_KEY)).toBe('1')
    // (b) no name, username or token of the person is left in either storage
    expect(everyStoredText()).not.toMatch(/ada|lovelace|something Ada typed/i)
    // (a) shown once ...
    expect(takeSignedOutHere()).toBe(true)
    expect(takeSignedOutHere()).toBe(false)
  })

  it('the note is not for whoever signs in next: any sign-in removes it, and it is never in the shared storage', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('network'))))
    await signOut('/login', undefined, { authnBase: 'https://authn.test' })
    expect(localStorage.getItem(SIGNED_OUT_HERE_KEY)).toBeNull()
    // The next person starts a sign-in on this computer before the note was read (a second tab, a reload): it is gone for them.
    clearSignedOut()
    expect(peekSignedOutHere()).toBe(false)
  })

  it('without an authn address (the recovery routes): nothing is called and nothing is said', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await signOut('/login')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(peekSignedOutHere()).toBe(false)
  })
})
