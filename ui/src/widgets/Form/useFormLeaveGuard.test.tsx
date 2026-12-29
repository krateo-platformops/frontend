// @vitest-environment jsdom
/**
 * The browser's "Leave this page?" and a change of person. The same person leaving a changed form is asked, as ever. When ANOTHER person
 * signed in and the page is being loaded again for them, no question may hold that load back: "Stay" would leave the first person's
 * filled form in front of the second, to be sent under their sign-in.
 */
import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { __resetSessionEnding, beginSessionEnding } from '../../utils/sessionEnding'
import { adoptStoredPerson, isLeaving, writeSignIn } from '../../utils/signInSession'

import { useFormLeaveGuard } from './useFormLeaveGuard'

const person = (username: string) => ({ accessToken: `${username}-token`, groups: [], user: { avatarURL: '', displayName: username, username } })
const held = { changed: () => 1, count: 1, name: () => 'orders', saveDraft: undefined, scope: 'page' as const, verb: () => 'create' as const }
const closing = (): boolean => {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)

  return event.defaultPrevented
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  localStorage.setItem('K_user', JSON.stringify(person('ada')))
  adoptStoredPerson()
})
afterEach(() => {
  __resetSessionEnding()
  localStorage.clear()
  adoptStoredPerson()
})

describe('useFormLeaveGuard and a change of person', () => {
  it('the same person with changes held: the browser asks', () => {
    renderHook(() => { useFormLeaveGuard(held) })
    expect(isLeaving()).toBe(false)
    expect(closing()).toBe(true)
    // the same person signing in again changes nothing
    expect(writeSignIn(person('ada'))).toBe(false)
    expect(isLeaving()).toBe(false)
    expect(closing()).toBe(true)
  })

  it('another person signs in: the tab is leaving and the browser asks nothing', () => {
    renderHook(() => { useFormLeaveGuard(held) })
    expect(writeSignIn(person('grace'))).toBe(true)
    expect(isLeaving()).toBe(true)
    expect(closing()).toBe(false)
  })

  it('the person signs out: the browser asks nothing once the session is ending', () => {
    renderHook(() => { useFormLeaveGuard(held) })
    expect(closing()).toBe(true)
    beginSessionEnding()
    expect(closing()).toBe(false)
  })
})
