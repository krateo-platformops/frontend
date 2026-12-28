import { describe, expect, it } from 'vitest'

import type { ActionFailure } from '../../hooks/actionFailure'

import { failureText, forbiddenTarget } from './submitFailure'

const http = (status: number, reason: string, message = '', note?: string): ActionFailure => ({ kind: 'http', message, ...(note ? { note } : {}), reason, status })

describe('forbiddenTarget', () => {
  it('reads the resource and namespace out of the apiserver\'s 403', () => {
    expect(forbiddenTarget('postgresclusters.composition.krateo.io is forbidden: User "ada" cannot create resource "postgresclusters" in API group "composition.krateo.io" in the namespace "team-payments"'))
      .toEqual({ namespace: 'team-payments', plural: 'postgresclusters', verb: 'create' })
  })
  it('is null for a message that does not name them, or a verb we do not word', () => {
    expect(forbiddenTarget('forbidden')).toBeNull()
    expect(forbiddenTarget('User "a" cannot get resource "pods" in the namespace "x"')).toBeNull()
  })
})

describe('failureText', () => {
  it('an accepted write whose confirmation did not come: its own title, the real time limit, no try again, nothing to quote', () => {
    const text = failureText({ kind: 'unconfirmed', message: 'the awaited event did not come in time', seconds: 30 })
    expect(text.title).toBe('Sent, but not confirmed yet')
    expect(text.advice).toBe('It was accepted, but no confirmation arrived within 30 seconds. It may still be getting ready: check its page before sending it again.')
    expect(text).toMatchObject({ raw: '', retry: false, says: 'kept', tone: 'info' })
  })
  it('the action\u2019s own words replace the sentence, the title stays', () => {
    const text = failureText({ kind: 'unconfirmed', message: 'm', note: 'Still preparing.', seconds: 30 })
    expect(text.advice).toBe('Still preparing.')
    expect(text.title).toBe('Sent, but not confirmed yet')
  })
  it('403 without a target: "You can’t do this here"', () => {
    expect(failureText(http(403, 'Forbidden', 'forbidden')).title).toBe('You can’t do this here')
  })
  it('403 naming a resource and a namespace: "You can’t create <plural> in <namespace>"', () => {
    const text = failureText(http(403, 'Forbidden', 'User "ada" cannot create resource "postgresclusters" in API group "g" in the namespace "team-payments"'))
    expect(text.title).toBe('You can’t create postgresclusters in team-payments')
    expect(text.retry).toBe(false)
    expect(text.detailsLabel).toBe('Server response · 403 Forbidden')
  })
  it.each([
    [404, 'NotFound', 'That resource can’t be found'],
    [409, 'AlreadyExists', 'This conflicts with what’s already there'],
    [500, 'InternalError', 'The cluster had a problem'],
    [503, 'ServiceUnavailable', 'The cluster had a problem'],
    [400, 'BadRequest', 'The cluster didn’t accept this'],
  ])('%s: a title by status, and trying again is the advice', (status, reason, title) => {
    const text = failureText(http(status, reason, 'raw text'))
    expect(text.title).toBe(title)
    expect(text.retry).toBe(true)
    expect(text.raw).toBe('raw text')
  })
  it('the action’s own words replace the advice, not the title', () => {
    const text = failureText(http(500, 'InternalError', 'raw', 'Ask the platform team.'))
    expect(text.advice).toBe('Ask the platform team.')
    expect(text.title).toBe('The cluster had a problem')
  })
  it('a lost connection and a timeout are told apart', () => {
    expect(failureText({ kind: 'network', message: 'Failed to fetch', reason: 'TypeError', timeout: false }).title).toBe('Couldn’t reach the server')
    expect(failureText({ kind: 'network', message: 'timed out', reason: 'TimeoutError', timeout: true }).title).toBe('The request took too long')
  })
})

describe('failureText — a write refused before anything was sent', () => {
  const unsent: ActionFailure = { kind: 'unsent', message: 'The action value "spec" reads the whole form, which includes the secret field "title".', reason: 'SecretExpressionError' }
  it('says so in the form: the title is the refusal, no "try again", the fields named behind the details, no value', () => {
    const text = failureText(unsent)
    expect(text.title).toBe('Not submitted — a secret field would have left the browser')
    expect(text.retry).toBe(false)
    expect(text.advice).toBe('')
    expect(text.raw).toContain('"title"')
    expect(text.detailsLabel).toBe('Details · SecretExpressionError')
  })
})
