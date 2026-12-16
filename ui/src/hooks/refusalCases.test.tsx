// @vitest-environment jsdom
/* eslint-disable no-template-curly-in-string -- the cases carry ${…} jq expressions as text */
/**
 * `errorMessageCases`: what a refused write says is chosen when the refusal arrives, by HTTP status or
 * by a jq test of the response, with params the response can fill. No case, no change.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement, Fragment, type ReactNode } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { i18n } from '../i18n/i18n'

import { restAction } from './__fixtures__/restAction'
import { refusalCaseMessage, type RefusalCase } from './refusalCases'
import { type ActionContext, dispatchAction } from './useHandleActions'

beforeAll(() => {
  i18n.addResourceBundle('en', 'translation', {
    'test.refusal.conflict': 'A blueprint named {name} is already registered.',
    'test.refusal.gone': 'That no longer exists.',
    'test.refusal.server': 'The platform is struggling. Try again later.',
  }, true, true)
})

describe('refusalCaseMessage', () => {
  const never = () => Promise.resolve(undefined)

  it('a status case matches that code, or its class', async () => {
    const cases: RefusalCase[] = [{ key: 'test.refusal.gone', status: '404' }, { key: 'test.refusal.server', status: '5xx' }]
    expect(await refusalCaseMessage(cases, 404, never, 't')).toBe('That no longer exists.')
    expect(await refusalCaseMessage(cases, 503, never, 't')).toBe('The platform is struggling. Try again later.')
    expect(await refusalCaseMessage(cases, 409, never, 't')).toBeUndefined()
  })

  it('a when case matches only when its expression is true; both status and when must hold', async () => {
    const evaluate = vi.fn((expression: string) => Promise.resolve(expression.includes('AlreadyExists')))
    const cases: RefusalCase[] = [
      { key: 'test.refusal.gone', status: '409', when: '${.response.reason == "Other"}' },
      { key: 'test.refusal.conflict', params: { name: 'x' }, status: '409', when: '${.response.reason == "AlreadyExists"}' },
    ]
    expect(await refusalCaseMessage(cases, 409, evaluate, 't')).toBe('A blueprint named x is already registered.')
    expect(await refusalCaseMessage(cases, 400, evaluate, 't')).toBeUndefined()
  })

  it('a param written as ${…} is filled from the refusal', async () => {
    const evaluate = (expression: string) => Promise.resolve(expression === '${.response.details.name}' ? 'acme-site' : false)
    const cases: RefusalCase[] = [{ key: 'test.refusal.conflict', params: { name: '${.response.details.name}' } }]
    expect(await refusalCaseMessage(cases, 409, evaluate, 't')).toBe('A blueprint named acme-site is already registered.')
  })

  it('the first match wins, and a case with neither status nor when is the default', async () => {
    const cases: RefusalCase[] = [{ key: 'test.refusal.gone', status: '404' }, { key: 'test.refusal.server' }]
    expect(await refusalCaseMessage(cases, 404, never, 't')).toBe('That no longer exists.')
    expect(await refusalCaseMessage(cases, 418, never, 't')).toBe('The platform is struggling. Try again later.')
  })

  it('a key with no catalog entry shows its fallback, and with none shows nothing (never the raw key)', async () => {
    expect(await refusalCaseMessage([{ fallback: 'Written out.', key: 'test.refusal.missing' }], 400, never, 't')).toBe('Written out.')
    expect(await refusalCaseMessage([{ key: 'test.refusal.missing' }], 400, never, 't')).toBeUndefined()
  })

  it('a message missing a param it needs falls to its fallback', async () => {
    const cases: RefusalCase[] = [{ fallback: 'Already registered.', key: 'test.refusal.conflict', params: { name: '${.response.nothing}' } }]
    expect(await refusalCaseMessage(cases, 409, () => Promise.resolve(null), 't')).toBe('Already registered.')
  })

  it('an expression that throws is a case that did not match', async () => {
    const cases: RefusalCase[] = [{ key: 'test.refusal.gone', when: '${bad' }, { key: 'test.refusal.server' }]
    expect(await refusalCaseMessage(cases, 400, () => Promise.reject(new Error('jq')), 't')).toBe('The platform is struggling. Try again later.')
  })
})

const makeCtx = (resolveJq: ActionContext['resolveJq']): ActionContext => ({
  apiBaseUrl: 'http://sp',
  closeDrawer: vi.fn(),
  confirm: vi.fn(() => Promise.resolve(true)),
  eventsBaseUrl: 'http://ev',
  getAccessToken: vi.fn(() => 'tok'),
  invalidateQueries: vi.fn(() => Promise.resolve()),
  message: { destroy: vi.fn(), loading: vi.fn() } as unknown as ActionContext['message'],
  navigate: vi.fn(),
  notification: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } as unknown as ActionContext['notification'],
  openDrawer: vi.fn(),
  openModal: vi.fn(),
  provenanceEnabled: false,
  registerCleanup: vi.fn(),
  reloadRoutes: vi.fn(),
  resolveJq,
  setLoading: vi.fn(),
  subscribeSse: vi.fn(() => () => undefined),
  supportsCallProvenance: () => Promise.resolve(false),
})

const postRef = { allowed: true, id: 'ref', path: '/api/x', payload: {}, verb: 'POST' as const }

const refuse = async (over: Parameters<typeof restAction>[0], status: number, body: object) => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status, text: () => Promise.resolve(JSON.stringify(body)) } as unknown as Response)))
  const ctx = makeCtx(vi.fn((expression: string) => Promise.resolve(expression.includes('AlreadyExists') ? true : 'acme-site')))
  await dispatchAction(restAction(over), { resourcesRefs: { items: [postRef] } }, ctx)
  expect(ctx.notification.error).toHaveBeenCalledTimes(1)

  const toast = (ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls[0][0] as { description: ReactNode }
  render(createElement(Fragment, null, toast.description))

  return screen.getByTestId('plain-refusal')
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('errorMessageCases in a refused write', () => {
  const cases = [
    { key: 'test.refusal.conflict', params: { name: '${.response.details.name}' }, status: '409', when: '${.response.reason == "AlreadyExists"}' },
    { key: 'test.refusal.gone', status: '404' },
  ]
  const body = { code: 409, details: { name: 'acme-site' }, kind: 'Status', message: 'already exists', reason: 'AlreadyExists', status: 'Failure' }

  it('the matching case is the toast sentence, and the server text stays behind Details', async () => {
    const note = await refuse({ errorMessageCases: cases }, 409, body)
    expect(note.querySelector('p')?.textContent).toBe('A blueprint named acme-site is already registered.')
    fireEvent.click(screen.getByRole('button', { name: /Details/ }))
    expect(note.textContent).toContain('409 - AlreadyExists')
  })

  it('a second refusal of another kind picks another case', async () => {
    const note = await refuse({ errorMessageCases: cases }, 404, { code: 404, kind: 'Status', message: 'not found', reason: 'NotFound', status: 'Failure' })
    expect(note.querySelector('p')?.textContent).toBe('That no longer exists.')
  })

  it('no case matching, the sentence is errorMessage, else the standard one', async () => {
    const own = await refuse({ errorMessage: 'Mine.', errorMessageCases: cases }, 500, { code: 500, message: 'boom', status: 'Failure' })
    expect(own.querySelector('p')?.textContent).toBe('Mine.')
    cleanup()
    const plain = await refuse({ errorMessageCases: cases }, 500, { code: 500, message: 'boom', status: 'Failure' })
    expect(plain.querySelector('p')?.textContent).toBe(i18n.t('app.common.actions.refused.generic'))
  })

  it('an action without cases is as before', async () => {
    const note = await refuse({}, 403, { code: 403, message: 'forbidden', reason: 'Forbidden', status: 'Failure' })
    expect(note.querySelector('p')?.textContent).toBe(i18n.t('app.common.actions.refused.forbidden'))
  })
})
