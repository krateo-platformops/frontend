import { afterEach, describe, expect, it, vi } from 'vitest'

import { failureTitleOf, type LoginFlow, loginFailureCauseOf } from './loginFailureCause'

const statusOf = (reason: string, message = 'text of the service') => ({ code: 503, details: { causes: [{ message, reason }] }, kind: 'Status', message, status: 'Failure' })

const LIMIT = 'Too many people are signing in right now. Try again in a few seconds.'
const TIMEOUT = 'The platform couldn’t finish your sign-in in time. It’s not because of anything you did. Try again in a few seconds.'

describe('a busy sign-in service', () => {
  afterEach(() => { vi.restoreAllMocks() })

  it.each<[string, string, LoginFlow]>([
    ['SignInLimitReached', LIMIT, 'password'],
    ['SignInLimitReached', LIMIT, 'redirect'],
    ['SignerTimeout', TIMEOUT, 'password'],
    ['SignerTimeout', TIMEOUT, 'redirect'],
  ])('%s says so in its own sentence, on the %# th flow', (reason, text, flow) => {
    const cause = loginFailureCauseOf(503, statusOf(reason), flow)
    expect(cause).toEqual({ action: 'busy', reason, text })
    expect(failureTitleOf(cause)).toBe('Sign-in not completed')
  })

  it('a certificate that did not come in time is not told as too many people', () => {
    expect(loginFailureCauseOf(503, statusOf('SignerTimeout'), 'password').text).not.toMatch(/too many/i)
  })

  it('is read by the reason, never by the wording: the same words under another reason are the ordinary failure, and no server text is shown', () => {
    const busyWords = 'too many sign-ins at the moment, SignInLimitReached'
    const other = loginFailureCauseOf(503, statusOf('SomethingElse', busyWords), 'password')
    expect(other.action).toBe('escalate')
    expect(other.text).not.toContain(busyWords)
    const reworded = loginFailureCauseOf(503, statusOf('SignInLimitReached', 'quite another sentence'), 'password')
    expect(reworded.text).toBe(LIMIT)
  })

  it('a 503 with no reason stays what it was', () => {
    expect(loginFailureCauseOf(503, null, 'password', { retryAfter: 5 })).toMatchObject({ action: 'escalate', reason: null })
  })

  it('carries when a new attempt may start only when the service named a wait', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const before = Date.now()
    const { retryAt } = loginFailureCauseOf(503, statusOf('SignInLimitReached'), 'redirect', { retryAfter: 5 })
    expect(retryAt).toBeGreaterThanOrEqual(before + 5000)
    expect(retryAt).toBeLessThanOrEqual(Date.now() + 5000)
    expect(loginFailureCauseOf(503, statusOf('SignInLimitReached'), 'redirect', {})).not.toHaveProperty('retryAt')
  })
})
