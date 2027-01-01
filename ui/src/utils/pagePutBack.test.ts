// @vitest-environment jsdom
/** A page the browser kept whole and puts back (Back after a sign-out) is shown only to the person it was opened with. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getAccessToken, invalidateAccessTokenCache } from './getAccessToken'
import { installPagePutBack } from './pagePutBack'
import { __resetSessionResume, raiseSessionExpired, registerSessionResumeSurface, SESSION_RESTORED_EVENT } from './sessionResume'
import { adoptStoredPerson, setReloaderForTests } from './signInSession'
import { registerUnsavedWork } from './unsavedWork'

installPagePutBack()

const signIn = (username: string, accessToken = 'x') => { localStorage.setItem('K_user', JSON.stringify({ accessToken, user: { username } })) }
const passage = (type: 'pagehide' | 'pageshow', persisted: boolean) => {
  window.dispatchEvent(Object.assign(new Event(type), { persisted }))
}
const isHidden = () => {
  const { opacity, visibility } = document.documentElement.style
  // Both or neither: a tooltip shows through `visibility` alone.
  expect(opacity === '0').toBe(visibility === 'hidden')
  return visibility === 'hidden'
}
const reload = vi.fn()

beforeEach(() => {
  reload.mockClear()
  setReloaderForTests(reload)
  signIn('ada')
  adoptStoredPerson()
})
afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  document.documentElement.style.visibility = ''
  document.documentElement.style.opacity = ''
  invalidateAccessTokenCache()
  __resetSessionResume()
  adoptStoredPerson()
})

describe('a page put back by the browser', () => {
  it('is hidden while it is away, and shown again to the same person without a load', () => {
    passage('pagehide', true)
    expect(isHidden()).toBe(true)
    passage('pageshow', true)
    expect(isHidden()).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it.each([
    ['somebody else is signed in', () => { signIn('bob') }],
    ['nobody is signed in', () => { localStorage.removeItem('K_user') }],
  ])('%s: it stays hidden and is loaded again, and the tab\'s storage is left to whoever is there now', (_name, change) => {
    passage('pagehide', true)
    change()
    sessionStorage.setItem('of-the-new-person', '1')
    passage('pageshow', true)
    expect(isHidden()).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(sessionStorage.getItem('of-the-new-person')).toBe('1')
  })

  it('an ordinary load or leave changes nothing', () => {
    passage('pagehide', false)
    passage('pageshow', false)
    expect(isHidden()).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  describe('for the same person with a newer sign-in', () => {
    const restored = vi.fn()
    let unregister: (() => void)[] = []
    beforeEach(() => {
      restored.mockClear()
      invalidateAccessTokenCache()
      signIn('ada', 'token-1')
      expect(getAccessToken()).toBe('token-1')
      window.addEventListener(SESSION_RESTORED_EVENT, restored)
      const stopListening = () => { window.removeEventListener(SESSION_RESTORED_EVENT, restored) }
      unregister = [registerSessionResumeSurface(), stopListening]
    })
    afterEach(() => {
      for (const undo of unregister) { undo() }
    })

    it('nothing unsaved: it is loaded again, and is there for the person who answers the browser\'s question with Stay', () => {
      passage('pagehide', true)
      signIn('ada', 'token-2')
      passage('pageshow', true)
      expect(reload).toHaveBeenCalledTimes(1)
      expect(isHidden()).toBe(false)
      expect(getAccessToken()).toBe('token-2')
    })

    it('what is unsaved cannot be told: it is not loaded again and does not stay hidden', () => {
      const broken = () => { throw new Error('broken') }
      unregister.push(registerUnsavedWork(broken))
      passage('pagehide', true)
      signIn('ada', 'token-2')
      passage('pageshow', true)
      expect(reload).not.toHaveBeenCalled()
      expect(isHidden()).toBe(false)
      expect(getAccessToken()).toBe('token-2')
    })

    it('something unsaved: it stays, reads with the newer sign-in, and an open dialog is told', () => {
      unregister.push(registerUnsavedWork(() => true))
      void raiseSessionExpired()
      passage('pagehide', true)
      signIn('ada', 'token-2')
      passage('pageshow', true)
      expect(isHidden()).toBe(false)
      expect(reload).not.toHaveBeenCalled()
      expect(getAccessToken()).toBe('token-2')
      expect(restored).toHaveBeenCalledTimes(1)
    })

    it('something unsaved and no dialog: nothing is announced', () => {
      unregister.push(registerUnsavedWork(() => true))
      passage('pagehide', true)
      signIn('ada', 'token-2')
      passage('pageshow', true)
      expect(restored).not.toHaveBeenCalled()
      expect(isHidden()).toBe(false)
    })

    it('the sign-in it holds is still the stored one: shown as it was', () => {
      passage('pagehide', true)
      passage('pageshow', true)
      expect(isHidden()).toBe(false)
      expect(reload).not.toHaveBeenCalled()
    })

    it('an ordinary load is never loaded again, whatever is stored', () => {
      signIn('ada', 'token-2')
      passage('pageshow', false)
      expect(reload).not.toHaveBeenCalled()
    })
  })
})
