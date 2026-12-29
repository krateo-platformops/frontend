// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { invalidateAccessTokenCache, onAccessTokenInvalidated } from '../utils/getAccessToken'

import {
  clearStepUpCredentials, clockTime, credentialStatus, dropCredential, dropOnSessionChange, EXPIRY_MARGIN_MS, holdCredential, STEP_UP_GROUP, stepUpClaimsOf,
} from './stepUpCredential'
import { jwtOf, stepUpToken } from './testSupport'

const NOW = Date.UTC(2026, 11, 9, 14, 0, 0)
const cred = (over = {}) => ({ acr: 'gold', expiresAt: NOW + 15 * 60_000, token: 'step-up-token', username: 'admin@example.com', ...over })

describe('the step-up credential store', () => {
  beforeEach(() => { clearStepUpCredentials() })
  afterEach(() => { clearStepUpCredentials() })

  it('is valid until its end, with a margin so a request does not arrive too late', () => {
    holdCredential(cred())
    expect(credentialStatus('gold', 'admin@example.com', NOW).state).toBe('valid')
    expect(credentialStatus('gold', 'admin@example.com', NOW + 15 * 60_000 - EXPIRY_MARGIN_MS - 1).state).toBe('valid')
  })

  it('once ended it is gone, with its token, and remembers only WHEN it ran out', () => {
    holdCredential(cred())
    const status = credentialStatus('gold', 'admin@example.com', NOW + 15 * 60_000)
    expect(status).toEqual({ expiredAt: NOW + 15 * 60_000, state: 'expired' })
    expect(JSON.stringify(status)).not.toContain('step-up-token')
    expect(credentialStatus('gold', 'admin@example.com', NOW).state).toBe('expired')
  })

  it('is per acr', () => {
    holdCredential(cred())
    expect(credentialStatus('silver', 'admin@example.com', NOW)).toEqual({ state: 'none' })
  })

  it('is never used for another person', () => {
    holdCredential(cred())
    expect(credentialStatus('gold', 'someone.else@example.com', NOW)).toEqual({ state: 'none' })
    expect(credentialStatus('gold', 'admin@example.com', NOW)).toEqual({ state: 'none' })
  })

  it('a refused credential is dropped and reads as ran out', () => {
    holdCredential(cred())
    dropCredential(cred(), NOW + 1000)
    expect(credentialStatus('gold', 'admin@example.com', NOW + 1000).state).toBe('expired')
  })

  it('only the credential that was refused is dropped: one held since for the same level stays', () => {
    const newer = cred({ token: 'newer-token' })
    holdCredential(newer)
    dropCredential(cred(), NOW + 1000)
    expect(credentialStatus('gold', 'admin@example.com', NOW + 1000)).toEqual({ credential: newer, state: 'valid' })
  })

  it('a new session credential drops everything', () => {
    dropOnSessionChange(onAccessTokenInvalidated)
    holdCredential(cred())
    invalidateAccessTokenCache()
    expect(credentialStatus('gold', 'admin@example.com', NOW)).toEqual({ state: 'none' })
  })

  it('is held in memory only: neither storage ever sees the token', () => {
    holdCredential(cred())
    expect(JSON.stringify({ ...localStorage })).not.toContain('step-up-token')
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('step-up-token')
  })
})

describe('stepUpClaimsOf', () => {
  it('reads username, groups and exp (seconds to ms) from the JWT', () => {
    const claims = stepUpClaimsOf(stepUpToken('admin@example.com', 15 * 60_000, NOW))
    expect(claims).toEqual({ expiresAt: Math.floor((NOW + 15 * 60_000) / 1000) * 1000, groups: [STEP_UP_GROUP], username: 'admin@example.com' })
  })

  it.each([['no dots', 'abc'], ['not base64 JSON', 'a.@@@.c'], ['no exp', jwtOf({ username: 'u' })], ['no username', jwtOf({ exp: 1 })]])('%s is unusable', (_name, token) => {
    expect(stepUpClaimsOf(token)).toBeNull()
  })
})

describe('clockTime', () => {
  it('is HH:MM', () => { expect(clockTime(NOW, 'en-GB')).toMatch(/^\d{2}:\d{2}$/) })
})
