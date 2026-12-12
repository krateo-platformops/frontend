// @vitest-environment jsdom
/**
 * Which token a rail request carries: the step-up credential while a valid one is held, in the same header; a turn
 * is not STARTED with one that has under three minutes left; after expiry or a session change, the session token.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { clearStepUpCredentials, holdCredential, stepUpClaimsOf } from '../../stepup/stepUpCredential'
import { signIn, stepUpToken } from '../../stepup/testSupport'
import { invalidateAccessTokenCache } from '../../utils/getAccessToken'

import { a2aAuthHeader, railToken, STEP_UP_TURN_MIN_MS } from './transport'

const NOW = Date.UTC(2026, 11, 12, 10, 0, 0)

const hold = (username: string, ttlMs: number, acr = 'gold') => {
  const token = stepUpToken(username, ttlMs, NOW)
  const claims = stepUpClaimsOf(token)
  if (claims === null) { throw new Error('bad test token') }
  holdCredential({ acr, expiresAt: claims.expiresAt, token, username })
  return token
}

beforeEach(() => {
  clearStepUpCredentials()
  localStorage.clear()
  signIn('admin@example.com')
  invalidateAccessTokenCache()
})
afterEach(() => { clearStepUpCredentials() })

describe('railToken', () => {
  it('no credential: the session token', () => {
    expect(railToken({ now: NOW })).toBe('session-token')
    expect(railToken({ now: NOW, startingTurn: true })).toBe('session-token')
  })

  it('a valid credential replaces the session token, on a turn start and on any other request', () => {
    const token = hold('admin@example.com', 15 * 60_000)
    expect(railToken({ now: NOW, startingTurn: true })).toBe(token)
    expect(railToken({ now: NOW })).toBe(token)
  })

  it('a turn is not started with a credential that has under 3 minutes left; a request inside a turn still carries it', () => {
    const token = hold('admin@example.com', STEP_UP_TURN_MIN_MS - 1000)
    expect(railToken({ now: NOW, startingTurn: true })).toBe('session-token')
    expect(railToken({ now: NOW })).toBe(token)
  })

  it('exactly 3 minutes left still starts a turn', () => {
    const token = hold('admin@example.com', STEP_UP_TURN_MIN_MS)
    expect(railToken({ now: NOW, startingTurn: true })).toBe(token)
  })

  it('after expiry the session token', () => {
    hold('admin@example.com', 60_000)
    expect(railToken({ now: NOW + 61_000 })).toBe('session-token')
    expect(railToken({ now: NOW + 61_000, startingTurn: true })).toBe('session-token')
  })

  it('a session change drops it: another person\'s credential is never sent', () => {
    hold('admin@example.com', 15 * 60_000)
    signIn('someone-else@example.com')
    invalidateAccessTokenCache()
    expect(railToken({ now: NOW })).toBe('session-token')
  })

  it('the header is the same Authorization Bearer', () => {
    const token = hold('admin@example.com', 15 * 60_000)
    expect(a2aAuthHeader({ now: NOW })).toEqual({ Authorization: `Bearer ${token}` })
  })

  it('the longest-lived credential of any level is the one sent', () => {
    hold('admin@example.com', 5 * 60_000, 'silver')
    const longer = hold('admin@example.com', 15 * 60_000, 'gold')
    expect(railToken({ now: NOW })).toBe(longer)
  })
})
